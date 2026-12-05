import { Plugin } from "@opencode/plugin/tui"
import { createEffect, Show } from "solid-js"

// Show the container and profile names, the current directory, and the Git
// branch in the footer. The launcher sets the container and profile names.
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
    const prefix = parts.join(" ")
    // Without a container or profile there is nothing to show, such as
    // outside a container.
    if (!prefix) {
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
          {(sessionID) => <StatusLine context={context} prefix={prefix} sessionID={sessionID()} />}
        </Show>
      ),
    })
    // The built-in left slot shows the working directory and branch. The
    // status label already holds both at the right edge, so hide the built-in
    // label and keep the rest of the slot.
    const removePromptLocation = context.ui.slot({
      append: "prompt.footer.status",
      render: (props) => <HidePromptLocation context={context} sessionID={props.sessionID} />,
    })
    const removeHome = context.ui.slot({
      replace: "home.footer",
      render: () => (
        <box
          width="100%"
          flexDirection="row"
          justifyContent="flex-end"
          paddingLeft={2}
          paddingRight={2}
          paddingBottom={1}
          flexShrink={0}
        >
          <StatusLine context={context} prefix={prefix} />
        </box>
      ),
    })
    return () => {
      removePrompt()
      removePromptLocation()
      removeHome()
    }
  },
})

function HidePromptLocation(props: { context: Plugin.Context; sessionID?: string }) {
  createEffect(() => {
    // Track the values that build the label, so the hide runs again when the
    // label remounts or another session opens.
    const sessionID = props.sessionID
    const location = sessionID
      ? props.context.data.session.get(sessionID)?.location
      : props.context.data.location.default()
    props.context.data.location.vcs.info(location)?.branch.current
    if (sessionID) {
      props.context.data.session.status(sessionID)
    }
    const label = props.context.renderer.root.findDescendantById("prompt.footer.location")
    if (label) {
      label.visible = false
    }
  })
  return null
}

function StatusLine(props: { context: Plugin.Context; prefix: string; sessionID?: string }) {
  const location = () => {
    if (props.sessionID) {
      return props.context.data.session.get(props.sessionID)?.location
    }
    return props.context.data.location.default()
  }
  const label = () => {
    const parts = [props.prefix]
    const current = location()
    if (current) {
      parts.push(`📌 ${props.context.ui.format.path(current.directory)}`)
      const branch = props.context.data.location.vcs.info(current)?.branch.current
      if (branch) {
        parts.push(`🌿 ${branch}`)
      }
    }
    return parts.join(" ")
  }
  return (
    <text fg={props.context.theme.text.muted} wrapMode="none" flexShrink={0}>
      {label()}
    </text>
  )
}
