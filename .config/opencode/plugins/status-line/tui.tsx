import { Plugin } from "@opencode/plugin/tui"
import { For, onCleanup, onMount, Show } from "solid-js"
import type { Renderable } from "@opentui/core"

type StatusPart = {
  readonly text: string
  readonly failed?: boolean
}

// Show the container and profile names, the MCP count, the current directory,
// and the Git branch. The launcher sets the container, profile, and project
// root.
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
    // The chat footer already holds the live work counts, usage, and cost. The
    // status line takes the left side of that row. The stock left side holds
    // the turn spinner and location, so hide it for a session.
    const removePromptStatus = context.ui.slot({
      append: "prompt.footer.status",
      render: (props) => (
        <Show when={props.sessionID}>
          {(sessionID) => <SessionStatus context={context} parts={parts} sessionID={sessionID()} />}
        </Show>
      ),
    })
    // The home footer holds the status line, the version, and the plugin
    // failure count on one row. The MCP counter is part of the status line, so
    // hide the stock MCP widget.
    const removeHome = context.ui.slot({
      append: "home.footer.status",
      render: () => <HomeStatus context={context} parts={parts} />,
    })
    return () => {
      removePromptStatus()
      removeHome()
    }
  },
})

function SessionStatus(props: { context: Plugin.Context; parts: string[]; sessionID: string }) {
  let statusLine: Renderable | undefined
  // The stock status box is the first child of the prompt footer row. Hide it
  // so the status line takes its place and the progress marker disappears.
  const hideStockStatus = () => {
    const row = statusLine?.parent
    if (!row) {
      return
    }
    const [stock] = row.getChildren()
    if (stock && stock !== statusLine && !stock.isDestroyed) {
      stock.visible = false
    }
  }
  onMount(() => {
    props.context.renderer.on("frame", hideStockStatus)
    hideStockStatus()
  })
  onCleanup(() => props.context.renderer.off("frame", hideStockStatus))
  return (
    <box
      ref={(node) => (statusLine = node)}
      flexDirection="row"
      flexWrap="wrap"
      columnGap={1}
      flexGrow={1}
      flexShrink={1}
      minWidth={0}
    >
      <StatusParts context={props.context} parts={props.parts} sessionID={props.sessionID} />
    </box>
  )
}

function HomeStatus(props: { context: Plugin.Context; parts: string[] }) {
  let statusLine: Renderable | undefined
  // Hide the stock MCP widget that sits before the status line in the home
  // footer row. The status line has its own MCP counter.
  const hideStockMcp = () => {
    const row = statusLine?.parent
    if (!row) {
      return
    }
    const children = row.getChildren()
    const index = children.indexOf(statusLine)
    if (index === -1) {
      return
    }
    for (let childIndex = 0; childIndex < index; childIndex++) {
      const child = children[childIndex]
      if (!child.isDestroyed && containsText(child, "MCP")) {
        child.visible = false
      }
    }
  }
  onMount(() => {
    props.context.renderer.on("frame", hideStockMcp)
    hideStockMcp()
  })
  onCleanup(() => props.context.renderer.off("frame", hideStockMcp))
  return (
    <box
      ref={(node) => (statusLine = node)}
      flexDirection="row"
      flexWrap="wrap"
      columnGap={1}
      flexShrink={1}
      minWidth={0}
    >
      <StatusParts context={props.context} parts={props.parts} />
    </box>
  )
}

function containsText(node: Renderable, text: string) {
  const plainText = (node as Renderable & { plainText?: unknown }).plainText
  if (typeof plainText === "string" && plainText.includes(text)) {
    return true
  }
  for (const child of node.getChildren()) {
    if (containsText(child, text)) {
      return true
    }
  }
  return false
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
    const parts: StatusPart[] = props.parts.map((text) => ({ text }))
    const current = location()
    const servers = props.context.data.location.mcp.server.list(current) ?? []
    const failed = servers.filter((server) => server.status.status === "failed").length
    if (failed > 0) {
      parts.push({
        text: `🔌❌ ${failed} MCP${failed === 1 ? "" : "s"} failed`,
        failed: true,
      })
    } else {
      const connected = servers.filter((server) => server.status.status === "connected").length
      parts.push({ text: `🔌 ${connected} MCP${connected === 1 ? "" : "s"}` })
    }
    if (current) {
      parts.push({ text: `📌 ${props.context.ui.format.path(current.directory)}` })
      const insideProject =
        projectRoot !== "" &&
        (current.directory === projectRoot ||
          current.directory.startsWith(`${projectRoot}/`))
      const branch = insideProject
        ? props.context.data.location.vcs.info(current)?.branch.current
        : undefined
      if (branch) {
        parts.push({ text: `🌿 ${branch}` })
      }
    }
    return parts
  }
  // Put whole items on the next line when the row is too narrow for all of
  // them. An item that is wider than the row wraps inside its own width.
  return (
    <For each={labelParts()}>
      {(part) => (
        <text
          fg={part.failed ? props.context.theme.text.feedback.error.base : props.context.theme.text.muted}
          wrapMode="char"
          flexShrink={1}
          minWidth={0}
        >
          {part.text}
        </text>
      )}
    </For>
  )
}
