import { Plugin } from "@opencode/plugin/tui"

// Mark the sessions that the start_session tool creates. The TUI part
// reads this key. The tab opens without a focus change.
const OPEN_TAB_METADATA_KEY = "jpenv.session-tabs"

export default Plugin.define({
  id: "jpenv.session-tabs",
  setup(context) {
    return context.data.on("session.created", (event) => {
      // Child sessions inherit the metadata of their parent, so they must not
      // open a tab. The tool creates root sessions only.
      if (event.data.parentID !== undefined) return
      if (event.data.metadata?.[OPEN_TAB_METADATA_KEY] !== true) return
      // The tab opens in the background. The current tab keeps focus.
      context.ui.tabs.open(event.data.sessionID)
    })
  },
})
