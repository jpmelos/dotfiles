import { Plugin } from "@opencode/plugin/tui"

type FastPermission = {
  name: string
  action: string
  resource: string
}

type SessionRule = {
  action: string
  resource: string
  effect: "allow" | "deny" | "ask"
}

// One saved project permission, as the server stores it.
type SavedRule = {
  id: string
  action: string
  resource: string
}

// One entry of the toggle list.
function isFastPermission(value: unknown): value is FastPermission {
  if (typeof value !== "object" || value === null) return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.name === "string" &&
    entry.name.length > 0 &&
    typeof entry.action === "string" &&
    entry.action.length > 0 &&
    typeof entry.resource === "string" &&
    entry.resource.length > 0
  )
}

// The toggle list is the JSON list in `AGENT_FAST_PERMISSIONS`. Without the
// variable, the list is empty. Invalid JSON throws.
function loadFastPermissions(): FastPermission[] {
  const raw = process.env.AGENT_FAST_PERMISSIONS
  if (raw === undefined || raw === "") return []
  const parsed: unknown = JSON.parse(raw)
  if (Array.isArray(parsed) === false) return []
  return (parsed as unknown[]).filter(isFastPermission)
}

// Identity is the exact `action` plus the exact `resource`.
function findRuleIndex(rules: readonly SessionRule[], entry: FastPermission): number {
  return rules.findIndex((rule) => rule.action === entry.action && rule.resource === entry.resource)
}

// Matches `input` against a permission pattern, with `*` for any text and `?`
// for one character.
function matchesPattern(input: string, pattern: string): boolean {
  const normalized = input.replaceAll("\\", "/")
  let escaped = pattern
    .replaceAll("\\", "/")
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".")
  if (escaped.endsWith(" .*")) escaped = escaped.slice(0, -3) + "( .*)?"
  return new RegExp("^" + escaped + "$", "s").test(normalized)
}

// A saved permission covers an entry when its action and resource patterns
// match the text of the entry's action and resource.
function savedCoversEntry(saved: SavedRule, entry: FastPermission): boolean {
  return matchesPattern(entry.action, saved.action) && matchesPattern(entry.resource, saved.resource)
}

// Saved project permissions, which OpenCode writes when the user chooses
// `Always allow` in a permission prompt.
async function loadSavedRules(context: Plugin.Context, projectID: string): Promise<SavedRule[]> {
  try {
    const rows = await context.client.permission.saved.list({ projectID })
    return rows.map((row) => ({ id: row.id, action: row.action, resource: row.resource }))
  } catch {
    return []
  }
}

// Removes the saved permissions that cover one entry. A removal that fails
// leaves the entry allowed, so the caller reports it.
async function removeSavedRules(context: Plugin.Context, savedRules: readonly SavedRule[]): Promise<boolean> {
  let removed = true
  for (const saved of savedRules) {
    try {
      await context.client.permission.saved.remove({ id: saved.id })
    } catch {
      removed = false
    }
  }
  return removed
}

// Allows armed before any session exists. They apply to the next session.
type PendingAllows = {
  list: () => FastPermission[]
  add: (entry: FastPermission) => void
  remove: (entry: FastPermission) => void
  clear: () => void
}

// Adds one allow rule per entry, unless one already allows it. Returns whether
// the rules changed.
function mergeAllows(currentRules: SessionRule[], entries: readonly FastPermission[]): boolean {
  let changed = false
  for (const entry of entries) {
    const ruleIndex = findRuleIndex(currentRules, entry)
    if (ruleIndex === -1) {
      currentRules.push({ action: entry.action, resource: entry.resource, effect: "allow" })
      changed = true
    } else if (currentRules[ruleIndex]?.effect !== "allow") {
      currentRules[ruleIndex] = { action: entry.action, resource: entry.resource, effect: "allow" }
      changed = true
    }
  }
  return changed
}

// Adds one ask rule per entry with no rule of its own, and turns a deny rule
// into ask. Returns whether the rules changed.
function mergeAsks(currentRules: SessionRule[], entries: readonly FastPermission[]): boolean {
  let changed = false
  for (const entry of entries) {
    const ruleIndex = findRuleIndex(currentRules, entry)
    if (ruleIndex === -1) {
      currentRules.push({ action: entry.action, resource: entry.resource, effect: "ask" })
      changed = true
    } else if (currentRules[ruleIndex]?.effect === "deny") {
      currentRules[ruleIndex] = { action: entry.action, resource: entry.resource, effect: "ask" }
      changed = true
    }
  }
  return changed
}

// Target the open session, else the active tab, else the latest session.
function currentSessionID(context: Plugin.Context): string | undefined {
  const route = context.ui.router.current()
  if (route.type === "session") return route.sessionID
  const active = context.ui.tabs.list().find((tab) => tab.active)
  if (active !== undefined) return active.sessionID
  return context.data.session.list()[0]?.id
}

// Post one notice as a chat message, like `jpenv-agents` does.
async function announce(context: Plugin.Context, sessionID: string, text: string): Promise<void> {
  try {
    await context.client.session.synthetic({ sessionID, text, description: text, resume: false })
  } catch {
    // The notice is best-effort. A failure never stops the run.
  }
}

// An entry counts as enabled when a session rule allows it, or when no session
// rule denies it and a saved permission covers it. A session `ask` rule lets a
// saved permission settle the request.
function isEntryEnabled(
  rules: readonly SessionRule[],
  savedRules: readonly SavedRule[],
  entry: FastPermission,
): boolean {
  const ruleIndex = findRuleIndex(rules, entry)
  const effect = ruleIndex === -1 ? undefined : rules[ruleIndex]?.effect
  if (effect === "allow") return true
  if (effect === "deny") return false
  return savedRules.some((saved) => savedCoversEntry(saved, entry))
}

// Toggles one entry for the current session.
async function toggleFastPermission(context: Plugin.Context, pending: PendingAllows): Promise<void> {
  const sessionID = currentSessionID(context)
  let entries: FastPermission[]
  try {
    entries = await loadFastPermissions()
  } catch {
    if (sessionID !== undefined) await announce(context, sessionID, "Fast permissions config is unreadable.")
    return
  }
  if (entries.length === 0) {
    if (sessionID !== undefined) await announce(context, sessionID, "No fast permissions in config.")
    return
  }
  if (sessionID === undefined) {
    await togglePending(context, pending, entries)
    return
  }
  let info
  try {
    info = await context.client.session.get({ sessionID })
  } catch {
    await announce(context, sessionID, "Session is unreadable.")
    return
  }
  const currentRules: SessionRule[] = [...(info.permissions ?? [])]
  const armed = pending.list()
  if (armed.length > 0) {
    mergeAllows(currentRules, armed)
    pending.clear()
  }
  mergeAsks(currentRules, entries)
  const savedRules = await loadSavedRules(context, info.projectID)
  const selected = await context.ui.dialog.select({
    title: "Fast permissions",
    options: entries.map((entry, index) => {
      const enabled = isEntryEnabled(currentRules, savedRules, entry)
      return {
        title: `${enabled ? "🟢" : "🔴"} ${entry.name} (${entry.action}: ${entry.resource})`,
        value: index,
      }
    }),
  })
  if (selected === undefined) return
  const chosen = entries[selected]
  if (chosen === undefined) return
  const enabled = isEntryEnabled(currentRules, savedRules, chosen)
  const nextEffect: "allow" | "ask" = enabled ? "ask" : "allow"
  const ruleIndex = findRuleIndex(currentRules, chosen)
  if (ruleIndex === -1) {
    currentRules.push({ action: chosen.action, resource: chosen.resource, effect: nextEffect })
  } else {
    currentRules[ruleIndex] = { action: chosen.action, resource: chosen.resource, effect: nextEffect }
  }
  try {
    await context.client.session.update({ sessionID, permissions: currentRules })
  } catch {
    await announce(context, sessionID, "Session update failed.")
    return
  }
  const removed =
    nextEffect === "ask"
      ? await removeSavedRules(
          context,
          savedRules.filter((saved) => savedCoversEntry(saved, chosen)),
        )
      : true
  const savedNotice = removed ? "" : " The saved allow could not be removed, so the tool stays allowed."
  const state = nextEffect === "allow" ? "enabled" : "disabled, so it asks"
  await announce(
    context,
    sessionID,
    `${nextEffect === "allow" ? "🟢" : "🔴"} ${rowLabel(chosen)} is now ${state}.${savedNotice}`,
  )
}

// Arms one allow for the next session, while none exists yet.
async function togglePending(context: Plugin.Context, pending: PendingAllows, entries: FastPermission[]): Promise<void> {
  const armed = pending.list()
  const selected = await context.ui.dialog.select({
    title: "Fast permissions",
    options: entries.map((entry, index) => {
      const on = armed.some((item) => item.action === entry.action && item.resource === entry.resource)
      return {
        title: `${on ? "🟢" : "🔴"} ${entry.name} (${entry.action}: ${entry.resource})`,
        value: index,
      }
    }),
  })
  if (selected === undefined) return
  const chosen = entries[selected]
  if (chosen === undefined) return
  const on = pending.list().some((item) => item.action === chosen.action && item.resource === chosen.resource)
  if (on) {
    pending.remove(chosen)
    return
  }
  pending.add(chosen)
}

// Moves every enabled entry for the current session back to `ask`.
async function disableAllFastPermissions(context: Plugin.Context, pending: PendingAllows): Promise<void> {
  const sessionID = currentSessionID(context)
  let entries: FastPermission[]
  try {
    entries = await loadFastPermissions()
  } catch {
    if (sessionID !== undefined) await announce(context, sessionID, "Fast permissions config is unreadable.")
    return
  }
  if (entries.length === 0) {
    if (sessionID !== undefined) await announce(context, sessionID, "No fast permissions in config.")
    return
  }
  const armed = pending.list()
  if (sessionID === undefined) {
    if (armed.length === 0) return
    pending.clear()
    return
  }
  let info
  try {
    info = await context.client.session.get({ sessionID })
  } catch {
    await announce(context, sessionID, "Session is unreadable.")
    return
  }
  const currentRules: SessionRule[] = [...(info.permissions ?? [])]
  pending.clear()
  mergeAsks(currentRules, entries)
  const savedRules = await loadSavedRules(context, info.projectID)
  const enabled = entries.filter((entry) => isEntryEnabled(currentRules, savedRules, entry))
  const disabled: FastPermission[] = [...enabled]
  for (const entry of armed) {
    const known = disabled.some((item) => item.action === entry.action && item.resource === entry.resource)
    if (known === false) disabled.push(entry)
  }
  if (disabled.length === 0) {
    await announce(context, sessionID, "No fast permissions enabled.")
    return
  }
  for (const entry of enabled) {
    const ruleIndex = findRuleIndex(currentRules, entry)
    if (ruleIndex !== -1) {
      currentRules[ruleIndex] = { action: entry.action, resource: entry.resource, effect: "ask" }
    }
  }
  try {
    await context.client.session.update({ sessionID, permissions: currentRules })
  } catch {
    await announce(context, sessionID, "Session update failed.")
    return
  }
  const removed = await removeSavedRules(
    context,
    savedRules.filter((saved) => enabled.some((entry) => savedCoversEntry(saved, entry))),
  )
  const list = disabled.map((entry) => `🔴 ${rowLabel(entry)}`).join(", ")
  const savedNotice = removed ? "" : " Some saved allows could not be removed."
  await announce(context, sessionID, `Fast permissions now ask: ${list}.${savedNotice}`)
}

// One row as `<name> (<action>: <resource>)`.
function rowLabel(entry: FastPermission): string {
  return `${entry.name} (${entry.action}: ${entry.resource})`
}

// Text of the reminder for the enabled entries.
function reminderText(enabled: readonly FastPermission[]): string {
  const list = enabled.map(rowLabel).join(", ")
  return `Fast permissions still on for next turn: ${list}. Run /fpd to turn off.`
}

// Logs the enabled entries to the chat after a turn, unless none are on.
async function remindForSession(
  context: Plugin.Context,
  sessionID: string,
  active: Set<string>,
): Promise<void> {
  if (active.has(sessionID)) return
  active.add(sessionID)
  try {
    let info
    try {
      info = await context.client.session.get({ sessionID })
    } catch {
      return
    }
    // A child session names its parent, so subagents stay silent.
    if (info?.parentID) return
    let entries: FastPermission[]
    try {
      entries = await loadFastPermissions()
    } catch {
      return
    }
    if (entries.length === 0) return
    const currentRules: SessionRule[] = [...(info.permissions ?? [])]
    const savedRules = await loadSavedRules(context, info.projectID)
    const enabled = entries.filter((entry) => isEntryEnabled(currentRules, savedRules, entry))
    if (enabled.length === 0) return
    await announce(context, sessionID, reminderText(enabled))
  } finally {
    active.delete(sessionID)
  }
}

// Starts every entry at `ask`, then applies the armed allows to a new session
// and disarms them.
async function applyPending(context: Plugin.Context, pending: PendingAllows, sessionID: string): Promise<void> {
  let entries: FastPermission[]
  try {
    entries = await loadFastPermissions()
  } catch {
    return
  }
  const armed = pending.list()
  let info
  try {
    info = await context.client.session.get({ sessionID })
  } catch {
    return
  }
  const currentRules: SessionRule[] = [...(info.permissions ?? [])]
  const asksChanged = mergeAsks(currentRules, entries)
  const allowsChanged = mergeAllows(currentRules, armed)
  if (asksChanged === false && allowsChanged === false) return
  try {
    await context.client.session.update({ sessionID, permissions: currentRules })
  } catch {
    if (armed.length > 0) await announce(context, sessionID, "Pending permissions failed.")
    return
  }
  if (armed.length === 0) return
  pending.clear()
  const list = armed.map((entry) => `🟢 ${rowLabel(entry)}`).join(", ")
  await announce(context, sessionID, `Fast permissions applied: ${list}.`)
}

export default Plugin.define({
  id: "jpenv.fast-permissions",
  setup: async (context) => {
    const [pendingStore, setPendingStore] = context.storage.memory<{ entries: FastPermission[] }>("pending", {
      initial: { entries: [] },
    })
    const pending: PendingAllows = {
      list: () => [...pendingStore.entries],
      add: (entry) =>
        setPendingStore((draft) => {
          const known = draft.entries.some((item) => item.action === entry.action && item.resource === entry.resource)
          if (known === false) draft.entries.push({ ...entry })
        }),
      remove: (entry) =>
        setPendingStore((draft) => {
          draft.entries = draft.entries.filter((item) => item.action !== entry.action || item.resource !== entry.resource)
        }),
      clear: () =>
        setPendingStore((draft) => {
          draft.entries = []
        }),
    }
    const off = context.data.on("session.created", (event) => {
      void applyPending(context, pending, event.data.sessionID).catch(() => {})
    })
    const reminding = new Set<string>()
    const offSucceeded = context.data.on("session.execution.succeeded", (event) => {
      void remindForSession(context, event.data.sessionID, reminding).catch(() => {})
    })
    const offFailed = context.data.on("session.execution.failed", (event) => {
      void remindForSession(context, event.data.sessionID, reminding).catch(() => {})
    })
    const offInterrupted = context.data.on("session.execution.interrupted", (event) => {
      void remindForSession(context, event.data.sessionID, reminding).catch(() => {})
    })
    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "jpenv.fast-permissions",
          title: "Fast permissions",
          description: "Toggle one session permission from the config list.",
          slash: { name: "fp" },
          run: async () => {
            await toggleFastPermission(context, pending)
          },
        },
        {
          id: "jpenv.fast-permissions-disable-all",
          title: "Disable all fast permissions",
          description: "Move all enabled permissions from the config list back to ask.",
          slash: { name: "fpd" },
          run: async () => {
            await disableAllFastPermissions(context, pending)
          },
        },
      ],
    }))
    return () => {
      off()
      offSucceeded()
      offFailed()
      offInterrupted()
    }
  },
})
