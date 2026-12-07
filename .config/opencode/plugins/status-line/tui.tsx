import { Plugin } from "@opencode/plugin/tui"
import { createSignal, For, Show } from "solid-js"
import { onAnimationTick } from "@opentui/solid"

const SCANNER_WIDTH = 8
const SCANNER_TRAIL = 6
const SCANNER_HOLD_START = 30
const SCANNER_HOLD_END = 9

const SCANNER_FRAMES = createScannerFrames()

// Show the container and profile names, the current directory, the Git branch,
// and the turn state in the footer. The launcher sets the container and profile
// names.
export default Plugin.define({
  id: "jpenv.status-line",
  setup: (context) => {
    const containerName = (process.env.AGENT_CONTAINER_NAME ?? "").trim()
    const profileName = (process.env.AGENT_PROFILE ?? "").trim()
    const parts: string[] = []
    if (containerName) {
      parts.push(`📦 ${containerName}`)
    }
    if (profileName) {
      parts.push(`👤 ${profileName}`)
    }
    // Without a container or profile there is nothing to show, such as
    // outside a container.
    if (parts.length === 0) {
      return
    }
    // The chat footer sits at the bottom right edge of the prompt box. The
    // home screen has no session, so the prompt sits in the middle and the
    // label goes in a footer of its own at the same right edge. Replacing the
    // whole footer also removes the MCP count, plugin failure count, and
    // version.
    const removePrompt = context.ui.slot({
      append: "prompt.footer",
      render: (props) => (
        <Show when={props.sessionID}>
          {(sessionID) => <StatusLine context={context} parts={parts} sessionID={sessionID()} />}
        </Show>
      ),
    })
    // Put the turn marker at the left edge. The spacer keeps the live work
    // counts and the status label at the right edge.
    const removePromptStatus = context.ui.slot({
      replace: "prompt.footer.status",
      render: (props) => (
        <Show when={props.sessionID}>
          <TurnMarker context={context} sessionID={props.sessionID} />
          <box flexGrow={1} flexShrink={1} minWidth={0} />
        </Show>
      ),
    })
    const removeHome = context.ui.slot({
      replace: "home.footer",
      render: () => (
        <box
          width="100%"
          flexDirection="row"
          justifyContent="space-between"
          paddingLeft={2}
          paddingRight={2}
          paddingBottom={1}
          flexShrink={0}
        >
          <TurnMarker context={context} />
          <StatusLine context={context} parts={parts} />
        </box>
      ),
    })
    return () => {
      removePrompt()
      removePromptStatus()
      removeHome()
    }
  },
})

function StatusLine(props: { context: Plugin.Context; parts: string[]; sessionID?: string }) {
  const location = () => {
    if (props.sessionID) {
      return props.context.data.session.get(props.sessionID)?.location
    }
    return props.context.data.location.default()
  }
  const labelParts = () => {
    const parts = [...props.parts]
    const current = location()
    if (current) {
      parts.push(`📌 ${props.context.ui.format.path(current.directory)}`)
      const branch = props.context.data.location.vcs.info(current)?.branch.current
      if (branch) {
        parts.push(`🌿 ${branch}`)
      }
    }
    return parts
  }
  // Put whole items on the next line when the row is too narrow for all of
  // them. Each line stays aligned to the right edge.
  return (
    <box flexDirection="row" flexWrap="wrap" justifyContent="flex-end" columnGap={1} flexShrink={1} minWidth={0}>
      <For each={labelParts()}>
        {(part) => (
          <text fg={props.context.theme.text.muted} wrapMode="none" flexShrink={1} minWidth={0} truncate>
            {part}
          </text>
        )}
      </For>
    </box>
  )
}

function TurnMarker(props: { context: Plugin.Context; sessionID?: string }) {
  const active = () => {
    const sessionID = props.sessionID
    if (!sessionID) return false
    const root = props.context.data.session.root(sessionID)
    const members = props.context.data.session.family(root)
    const waitingForPermission = members.some(
      (id) => (props.context.data.session.permission.list(id)?.length ?? 0) > 0,
    )
    if (waitingForPermission) return false
    const waitingForForm = members.some((id) => (props.context.data.session.form.list(id)?.length ?? 0) > 0)
    if (waitingForForm) return false
    return members.some((id) => props.context.data.session.status(id) === "running")
  }
  return (
    <Show
      when={active()}
      fallback={
        <text fg={props.context.theme.text.muted} flexShrink={0}>
          ⏸
        </text>
      }
    >
      <BlockSpinner context={props.context} />
    </Show>
  )
}

function BlockSpinner(props: { context: Plugin.Context }) {
  const [frame, setFrame] = createSignal(0)
  onAnimationTick(
    () => 40,
    (_deltaTime, ticks) => setFrame((value) => (value + ticks) % SCANNER_FRAMES.length),
  )
  return (
    <text fg={props.context.theme.hue.interactive[200]} wrapMode="none" flexShrink={0}>
      {SCANNER_FRAMES[frame()]}
    </text>
  )
}

// Build the same block scanner frames as the chat working spinner.
function createScannerFrames(): string[] {
  const totalFrames = SCANNER_WIDTH + SCANNER_HOLD_END + (SCANNER_WIDTH - 1) + SCANNER_HOLD_START
  return Array.from({ length: totalFrames }, (_, frameIndex) =>
    Array.from({ length: SCANNER_WIDTH }, (_, charIndex) => {
      const colorIndex = scannerColorIndex(frameIndex, charIndex)
      return colorIndex >= 0 && colorIndex < SCANNER_TRAIL ? "■" : "⬝"
    }).join(""),
  )
}

function scannerColorIndex(frameIndex: number, charIndex: number): number {
  const forwardFrames = SCANNER_WIDTH
  const backwardFrames = SCANNER_WIDTH - 1
  let activePosition: number
  let holding = false
  let holdProgress = 0
  let movingForward = true
  if (frameIndex < forwardFrames) {
    activePosition = frameIndex
  } else if (frameIndex < forwardFrames + SCANNER_HOLD_END) {
    activePosition = SCANNER_WIDTH - 1
    holding = true
    holdProgress = frameIndex - forwardFrames
  } else if (frameIndex < forwardFrames + SCANNER_HOLD_END + backwardFrames) {
    activePosition = SCANNER_WIDTH - 2 - (frameIndex - forwardFrames - SCANNER_HOLD_END)
    movingForward = false
  } else {
    activePosition = 0
    holding = true
    holdProgress = frameIndex - forwardFrames - SCANNER_HOLD_END - backwardFrames
    movingForward = false
  }
  const distance = movingForward ? activePosition - charIndex : charIndex - activePosition
  if (holding) return distance + holdProgress
  if (distance > 0 && distance < SCANNER_TRAIL) return distance
  if (distance === 0) return 0
  return -1
}
