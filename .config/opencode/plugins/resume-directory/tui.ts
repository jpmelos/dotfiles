import { Plugin } from "@opencode/plugin/tui"

// OpenCode opens a resumed session in the directory where that session was
// created. A TUI that starts with `--session` keeps the directory from which
// the user starts it instead, so move that session there before the first
// turn.
export default Plugin.define({
  id: "jpenv.resume-directory",
  setup: (context) => {
    const [state, setState] = context.storage.memory<{ checked: boolean }>("resumed", {
      initial: { checked: false },
    })
    // A hot reload runs setup again while the same session stays open.
    if (state.checked) {
      return
    }
    setState((draft) => {
      draft.checked = true
    })
    const route = context.ui.router.current()
    if (route.type !== "session") {
      return
    }
    // `--continue` starts on a placeholder route until the latest session
    // loads, and that session is already in the launch directory.
    if (!route.sessionID.startsWith("ses_")) {
      return
    }
    const directory = context.data.location.default().directory
    void context.client.session
      .get({ sessionID: route.sessionID })
      .then((session) => {
        if (session.location.directory === directory) {
          return
        }
        return context.client.session.move({ sessionID: route.sessionID, directory })
      })
      .catch((error) => {
        context.ui.toast.show({
          variant: "error",
          title: "Could not keep the launch directory",
          message: error instanceof Error ? error.message : String(error),
        })
      })
  },
})
