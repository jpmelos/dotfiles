import { Plugin } from "@opencode/plugin/tui"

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
    // The footer slot places the label after the live work counts. The right
    // edge stays fixed while those counts come and go.
    const removePrompt = context.ui.slot({
      append: "prompt.footer",
      render: (props) => <StatusLine context={context} prefix={prefix} sessionID={props.sessionID} />,
    })
    const removeHome = context.ui.slot({
      append: "home.footer.status",
      render: () => <StatusLine context={context} prefix={prefix} />,
    })
    return () => {
      removePrompt()
      removeHome()
    }
  },
})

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
