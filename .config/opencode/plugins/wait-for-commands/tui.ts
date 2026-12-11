import { Plugin } from "@opencode/plugin/tui"
import type { TextareaRenderable } from "@opentui/core"
import { onCleanup, onMount } from "solid-js"

const COMMAND_WAIT_MILLISECONDS = 15000
const COMMAND_POLL_MILLISECONDS = 250

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

// The model catalog gates the first prompt, so hold it until the location
// lists its commands. A configured command then runs instead of reaching the
// model as plain text.
async function waitForCommands(context: Plugin.Context, location: Plugin.Context["location"]) {
  const commands = context.data.location.command
  const deadline = Date.now() + COMMAND_WAIT_MILLISECONDS
  while (commands.list(location) === undefined && Date.now() < deadline) {
    await commands.sync(location).catch(() => undefined)
    if (commands.list(location) !== undefined) {
      return
    }
    await sleep(COMMAND_POLL_MILLISECONDS)
  }
}

// The startup text opens the command picker. Close it at once, and again after
// the content change settles, so the prompt can submit.
function closePicker(context: Plugin.Context) {
  context.keymap.dispatch("prompt.autocomplete.hide")
  queueMicrotask(() => context.keymap.dispatch("prompt.autocomplete.hide"))
}

// Return the prompt editor when it holds text for the model.
function commandEditor(context: Plugin.Context) {
  const editor = context.renderer.currentFocusedEditor as TextareaRenderable | null | undefined
  if (!editor || editor.isDestroyed || !editor.plainText.startsWith("/")) {
    return undefined
  }
  return editor
}

export default Plugin.define({
  id: "jpenv.wait-for-commands",
  setup: (context) => {
    const models = context.data.location.model
    const sync = models.sync
    let startupSync = true

    // A programmatic set is the startup prompt or a restored draft. It is not
    // typing, so the picker it opens must not stay in the way.
    const wrapped = new Map<TextareaRenderable, TextareaRenderable["setText"]>()
    const wrap = () => {
      const editor = context.renderer.currentFocusedEditor as TextareaRenderable | null | undefined
      if (!editor || editor.isDestroyed || wrapped.has(editor)) {
        return
      }
      const setText = editor.setText
      wrapped.set(editor, setText)
      editor.setText = (text: string) => {
        setText.call(editor, text)
        closePicker(context)
      }
    }

    onMount(() => {
      context.renderer.on("frame", wrap)
      wrap()
    })
    onCleanup(() => {
      context.renderer.off("frame", wrap)
      for (const [editor, setText] of wrapped) {
        if (!editor.isDestroyed) {
          editor.setText = setText
        }
      }
      wrapped.clear()
    })

    models.sync = async (location) => {
      await waitForCommands(context, location)
      // The first catalog load gates the startup prompt. A later load belongs
      // to normal use, so it must not close a picker the user opened.
      if (startupSync) {
        startupSync = false
        if (commandEditor(context) !== undefined) {
          closePicker(context)
        }
      }
      return sync(location)
    }

    return () => {
      models.sync = sync
    }
  },
})
