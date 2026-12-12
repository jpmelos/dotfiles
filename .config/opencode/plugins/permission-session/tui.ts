import { Plugin } from "@opencode/plugin/tui"
import type { PermissionRequest } from "@opencode/client"
import { TextRenderable } from "@opentui/core"
import type { Renderable } from "@opentui/core"
import { onCleanup } from "solid-js"

// The permission prompt offers "Always allow", which saves the rule for the
// whole project. Show a session-only choice instead, and save the rule on the
// session so that later requests in the same session do not ask again.
const ALWAYS_LABEL = "Always allow"
const SESSION_LABEL = "Allow for this session"
const ALWAYS_BODY = "This will always allow"

type PermissionReplyInput = {
  readonly sessionID: string
  readonly requestID: string
  readonly decision: "once" | "always" | "reject"
  readonly message?: string
}

type PermissionClient = {
  list(sessionID: string): PermissionRequest[] | undefined
  reply(input: PermissionReplyInput): Promise<void>
  __jpenvSessionReply?: PermissionClient["reply"]
}

export default Plugin.define({
  id: "jpenv.permission-session",
  setup: (context) => {
    const permission = context.data.session.permission as unknown as PermissionClient
    const original = permission.__jpenvSessionReply ?? permission.reply.bind(permission)
    let updates: Promise<void> = Promise.resolve()
    const reply = async (input: PermissionReplyInput) => {
      if (input.decision !== "always") {
        await original(input)
        return
      }
      const request = permission.list(input.sessionID)?.find((item) => item.id === input.requestID)
      const save = request?.save
      if (!request || !save?.length) {
        await original(input)
        return
      }
      // Serialize the reads and writes so two quick answers cannot overwrite
      // each other's session rule.
      const update = updates.then(async () => {
        try {
          const session = await context.client.session.get({ sessionID: input.sessionID })
          const rules = save.map((resource) => ({
            action: request.action,
            resource,
            effect: "allow" as const,
          }))
          await context.client.session.update({
            sessionID: input.sessionID,
            permissions: [...(session.permissions ?? []), ...rules],
          })
        } catch (error) {
          context.ui.toast.show({
            variant: "error",
            title: "Could not allow for this session",
            message: error instanceof Error ? error.message : String(error),
          })
          return
        }
        await original({ ...input, decision: "once" })
      })
      updates = update.catch(() => undefined)
      await update
    }
    permission.__jpenvSessionReply = original
    permission.reply = reply

    // The prompt takes its labels and its "Always allow" explanation from code
    // that a plugin cannot replace, so rewrite the rendered text on each frame.
    // Only a changed value requests a new frame.
    const patch = () => {
      try {
        const route = context.ui.router.current()
        if (route.type !== "session") {
          return
        }
        if (!context.data.session.permission.list(route.sessionID)?.length) {
          return
        }
        patchNode(context.renderer.root)
      } catch {
        // Leave the tree untouched when it is not ready.
      }
    }
    context.renderer.on("frame", patch)
    patch()
    onCleanup(() => context.renderer.off("frame", patch))
    return () => {
      if (permission.reply === reply) {
        permission.reply = original
        delete permission.__jpenvSessionReply
      }
    }
  },
})

function patchNode(node: Renderable) {
  if (node.id === "session.permission.action.always") {
    relabel(node)
  }
  if (isText(node)) {
    const text = node.plainText
    if (text.startsWith(ALWAYS_BODY)) {
      const next = text.replace("This will always allow", "This will allow").replace("for this project", "for this session")
      if (next !== text) {
        node.content = next
      }
    }
  }
  for (const child of node.getChildren()) {
    patchNode(child)
  }
}

function relabel(node: Renderable) {
  if (isText(node)) {
    if (node.plainText === ALWAYS_LABEL) {
      node.content = SESSION_LABEL
    }
    return
  }
  for (const child of node.getChildren()) {
    relabel(child)
  }
}

function isText(node: Renderable): node is TextRenderable {
  return "plainText" in node && typeof (node as TextRenderable).plainText === "string"
}
