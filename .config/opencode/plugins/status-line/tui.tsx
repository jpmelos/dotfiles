import { Plugin } from "@opencode/plugin/tui"
import { createEffect, For, Show } from "solid-js"
import type { Renderable } from "@opentui/core"

// Show the container and profile names, the current directory, and the Git
// branch on a row below the prompt. The launcher sets the container, profile,
// and project root.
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
    const sessionID = () => {
      const route = context.ui.router.current()
      return route.type === "session" ? route.sessionID : undefined
    }
    // The label row already holds the directory and the branch, so the footer
    // hides its own copy of them.
    const removeFooterLocation = context.ui.slot({
      append: "prompt.footer.status",
      render: (props) => <HideFooterLocation context={context} sessionID={props.sessionID} />,
    })
    // The app slot renders below the route, so the label takes the row below
    // the chat footer. The session route ends with one empty row below the
    // prompt, and the label takes that row. An empty row follows the label.
    const removeApp = context.ui.slot({
      append: "app",
      render: () => (
        <Show when={sessionID()}>
          {(id) => <SessionStatus context={context} parts={parts} sessionID={id()} />}
        </Show>
      ),
    })
    // The home footer keeps its stock content. The label takes the empty row
    // below that content, and an empty row follows the label.
    const removeHome = context.ui.slot({
      append: "home.footer",
      render: () => <HomeStatus context={context} parts={parts} />,
    })
    return () => {
      removeFooterLocation()
      removeApp()
      removeHome()
    }
  },
})

// The prompt footer shows the directory and the branch together while no turn
// runs. The label row already shows both, so hide the footer text. The spinner
// also sits inside a one-column left margin, which goes away so it lines up
// with the label row.
function HideFooterLocation(props: { context: Plugin.Context; sessionID?: string }) {
  let footer: Renderable | undefined
  createEffect(() => {
    const sessionID = props.sessionID
    if (!sessionID) {
      return
    }
    // The prompt swaps the location label for the spinner while a turn runs,
    // so read the turn state to run again after the swap.
    props.context.data.session.status(sessionID)
    queueMicrotask(() => {
      const row = footer?.parent
      if (!row) {
        return
      }
      const [status] = row.getChildren()
      if (status) {
        clearSpinnerMargin(status)
      }
      const label = row.findDescendantById("prompt.footer.location")
      if (label && !label.isDestroyed) {
        label.visible = false
      }
    })
  })
  return <box ref={(node) => (footer = node)} width={0} height={0} flexShrink={0} />
}

// A spinner renderable is the only one that carries frames. The prompt wraps
// it in a box with a one-column left margin.
function clearSpinnerMargin(node: Renderable) {
  if ("frames" in node) {
    if (node.parent) {
      node.parent.marginLeft = 0
    }
    return
  }
  for (const child of node.getChildren()) {
    clearSpinnerMargin(child)
  }
}

// The label row starts at the prompt left edge plus the session padding.
const LABEL_INDENT = 2

// The label row takes the empty row that the session route leaves below the
// prompt. An empty row follows the label.
function SessionStatus(props: { context: Plugin.Context; parts: string[]; sessionID: string }) {
  return (
    <box
      width="100%"
      flexDirection="column"
      flexShrink={0}
      marginTop={-1}
      paddingLeft={LABEL_INDENT}
      paddingRight={1}
    >
      <box width="100%" flexDirection="row" flexWrap="wrap" columnGap={1} flexShrink={0}>
        <StatusParts context={props.context} parts={props.parts} sessionID={props.sessionID} />
      </box>
      <box height={1} flexShrink={0} />
    </box>
  )
}

// The home footer keeps the stock MCP count, hints, and version. The label
// takes the empty row below them, and an empty row follows the label. The
// label starts at the same left edge as the MCP count.
function HomeStatus(props: { context: Plugin.Context; parts: string[] }) {
  return (
    <box width="100%" flexDirection="column" flexShrink={0} marginTop={-1} paddingLeft={2} paddingRight={2}>
      <box width="100%" flexDirection="row" flexWrap="wrap" columnGap={1} flexShrink={0}>
        <StatusParts context={props.context} parts={props.parts} />
      </box>
      <box height={1} flexShrink={0} />
    </box>
  )
}

function StatusParts(props: { context: Plugin.Context; parts: string[]; sessionID?: string }) {
  const projectRoot = (process.env.AGENT_PROJECT_ROOT ?? "").trim()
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
      const insideProject =
        projectRoot !== "" &&
        (current.directory === projectRoot ||
          current.directory.startsWith(`${projectRoot}/`))
      const branch = insideProject
        ? props.context.data.location.vcs.info(current)?.branch.current
        : undefined
      if (branch) {
        parts.push(`🌿 ${branch}`)
      }
    }
    return parts
  }
  // Put whole items on the next line when the row is too narrow for all of
  // them. An item that is wider than the row wraps inside its own width.
  return (
    <For each={labelParts()}>
      {(part) => (
        <text fg={props.context.theme.text.muted} wrapMode="char" flexShrink={1} minWidth={0}>
          {part}
        </text>
      )}
    </For>
  )
}
