import { Plugin } from "@opencode/plugin/tui"
import { createMemo, onCleanup, onMount } from "solid-js"
import type { BoxRenderable, Renderable } from "@opentui/core"

// A sent user message paints its left border on the raised background, so the
// border cell shows a light band. The prompt input paints its left border on
// the app background. Clear the raised background of the message box, so both
// border cells match while each body keeps its own background.
export default Plugin.define({
  id: "jpenv.user-message-line",
  setup: (context) => {
    context.ui.slot({ append: "app", render: () => <ClearMessageLine context={context} /> })
  },
})

function ClearMessageLine(props: { context: Plugin.Context }) {
  // The row of a user message has the message id.
  const ids = createMemo(() => {
    const route = props.context.ui.router.current()
    if (route.type !== "session") {
      return new Set<string>()
    }
    return new Set(
      props.context.data.session.message
        .list(route.sessionID)
        .filter((message) => message.type === "user")
        .map((message) => message.id),
    )
  })
  let scroll: Renderable | undefined
  const scrollbox = () => {
    if (scroll && !scroll.isDestroyed) {
      return scroll
    }
    scroll = findScrollbox(props.context.renderer.root)
    return scroll
  }
  // Rows mount and unmount while the transcript scrolls, so run after each
  // frame. A failure here must not stop the frame.
  const clear = () => {
    try {
      const known = ids()
      if (known.size === 0) {
        return
      }
      const box = scrollbox()
      if (!box) {
        return
      }
      for (const row of box.getChildren()) {
        if (!known.has(row.id)) {
          continue
        }
        const message = row.getChildren()[0] as unknown as BoxRenderable | undefined
        if (!message || message.backgroundColor.a === 0) {
          continue
        }
        message.backgroundColor = "transparent"
      }
    } catch {
      // Leave the transcript untouched when its tree or the data is not ready.
    }
  }
  onMount(() => {
    props.context.renderer.on("frame", clear)
    clear()
  })
  onCleanup(() => props.context.renderer.off("frame", clear))
  return null
}

// A scrollbox is the only renderable with these scroll methods.
function findScrollbox(node: Renderable): Renderable | undefined {
  if ("scrollChildIntoView" in node && "scrollBy" in node) {
    return node
  }
  for (const child of node.getChildren()) {
    const found = findScrollbox(child)
    if (found) {
      return found
    }
  }
  return undefined
}
