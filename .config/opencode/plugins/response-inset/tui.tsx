import { Plugin } from "@opencode/plugin/tui"
import { onCleanup, onMount } from "solid-js"
import { Yoga, type Renderable } from "@opentui/core"

// A sent user message draws a left border, then a raised box that reaches the
// right edge of the transcript. The message text starts two cells inside the
// box and its content area ends two cells before the box edge. Response text
// starts at the same left cell but reaches the box edge, so its right side
// looks wider. Keep the response two cells short of the box edge, mirroring the
// message text.
const RESPONSE_INSET = 2

// The response rows hold their content in a box with this left inset.
const CONTENT_INSET = 3

export default Plugin.define({
  id: "jpenv.response-inset",
  setup: (context) => {
    // The row of a user message has the message id.
    const userIds = () => {
      const route = context.ui.router.current()
      if (route.type !== "session") {
        return new Set<string>()
      }
      return new Set(
        context.data.session.message
          .list(route.sessionID)
          .filter((message) => message.type === "user")
          .map((message) => message.id),
      )
    }
    // Yoga has no getter for a padding, so remember the boxes that already
    // have the inset.
    const insetBoxes = new WeakSet<Renderable>()
    let scroll: Renderable | undefined
    const scrollbox = () => {
      if (scroll && !scroll.isDestroyed) {
        return scroll
      }
      scroll = findScrollbox(context.renderer.root)
      return scroll
    }
    // Rows mount and unmount while the transcript scrolls, so run after each
    // frame. A failure here must not stop the frame.
    const inset = () => {
      try {
        const known = userIds()
        if (known.size === 0) {
          return
        }
        const box = scrollbox()
        if (!box) {
          return
        }
        for (const row of box.getChildren()) {
          if (!known.has(row.id)) {
            insetContent(row, insetBoxes)
          }
        }
      } catch {
        // Leave the transcript untouched when its tree or the data is not ready.
      }
    }
    onMount(() => {
      context.renderer.on("frame", inset)
      inset()
    })
    onCleanup(() => context.renderer.off("frame", inset))
  },
})

// A content box carries the right inset itself, so the width left for wrapping
// shrinks and boxes with their own right inset, such as media strips, stay
// unchanged.
function insetContent(node: Renderable, insetBoxes: WeakSet<Renderable>) {
  for (const child of node.getChildren()) {
    if (hasContentInset(child)) {
      if (insetBoxes.has(child)) {
        continue
      }
      insetBoxes.add(child)
      child.paddingRight = RESPONSE_INSET
      continue
    }
    insetContent(child, insetBoxes)
  }
}

function hasContentInset(node: Renderable) {
  const left = node.getPadding(Yoga.Edge.Left)
  return left.unit === Yoga.Unit.Point && left.value === CONTENT_INSET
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
