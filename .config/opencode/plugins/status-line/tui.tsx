import { Plugin } from "@opencode/plugin/tui"

// Show the container and profile names in the footer.
// The launcher sets both for the container.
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
    const label = parts.join(" ")
    // Without a container or profile there is nothing to show, such as
    // outside a container.
    if (!label) {
      return
    }
    // The footer slot places the label after the live work counts. The right
    // edge stays fixed while those counts come and go.
    const removePrompt = context.ui.slot({
      append: "prompt.footer",
      render: () => (
        <text fg={context.theme.text.muted} wrapMode="none" flexShrink={0}>
          {label}
        </text>
      ),
    })
    const removeHome = context.ui.slot({
      append: "home.footer.status",
      render: () => <text fg={context.theme.text.muted}>{label}</text>,
    })
    return () => {
      removePrompt()
      removeHome()
    }
  },
})
