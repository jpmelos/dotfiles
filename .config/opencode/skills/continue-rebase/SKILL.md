---
name: Continue rebase
description: Resolve rebase conflicts and continue a rebase.
---

When a rebase is in progress and stops for a conflict, resolve each conflict in
turn. The rebase can stop more than once.

Complete the loop below. Repeat until the rebase ends.

1. Inspect and resolve the conflict.
2. Stage all the changes.
3. Continue the rebase.
4. Repeat or report.
   - If the command reports a new conflict, return to step 1.
   - If the command completes the rebase, report the result in the chat.
   - If the command fails for another reason, stop. Report the state in the
     chat.
