// Update the tmux pane state from OpenCode lifecycle events.
//
// The `tmux_pane_running`, `tmux_pane_ready`, and `tmux_pane_default` binaries
// are mounted at `/usr/local/bin` by `bin/oc`. Without `TMUX_PANE` they exit
// with success and do nothing. Subagent child sessions stay silent, so only the
// main session changes the pane.
import { execFile } from "node:child_process"

function run(command, args) {
  return new Promise((resolve) => {
    execFile(command, args, { stdio: "ignore" }, () => resolve());
  });
}

function pane(args) {
  return run(args[0], args.slice(1));
}

export default {
  id: "tmux_pane_state",
  setup: async (ctx) => {
    const subagentSessionIDs = new Set();
    const mainSessionIDs = new Set();
    // The main sessions that still have background work after their last turn,
    // such as running subagents. Their task is not done.
    const backgroundSessionIDs = new Set();

    // The server started, like `SessionStart`.
    await pane(["tmux_pane_ready", "--no-chime"]);

    async function isSubagentSession(sessionID) {
      if (subagentSessionIDs.has(sessionID)) {
        return true;
      }
      if (mainSessionIDs.has(sessionID)) {
        return false;
      }
      try {
        const info = await ctx.session.get({ sessionID });
        if (info && info.parentID) {
          subagentSessionIDs.add(sessionID);
          return true;
        }
      } catch {
        // The session is gone or unreadable. Treat it as main, so the pane still updates.
        return false;
      }
      mainSessionIDs.add(sessionID);
      return false;
    }

    function forgetSession(sessionID) {
      subagentSessionIDs.delete(sessionID);
      mainSessionIDs.delete(sessionID);
      backgroundSessionIDs.delete(sessionID);
    }

    // A submitted prompt starts work, like `UserPromptSubmit`.
    await ctx.session.hook("prompt", async (event) => {
      if (await isSubagentSession(event.sessionID)) {
        return;
      }
      await pane(["tmux_pane_running"]);
    });

    // A tool about to run means work, like `PreToolUse`.
    await ctx.tool.hook("execute.before", async (event) => {
      if (await isSubagentSession(event.sessionID)) {
        return;
      }
      await pane(["tmux_pane_running"]);
    });

    // Record the background work that survives this turn, such as a subagent.
    // A later turn reports its result, so only the last turn has none.
    await ctx.session.hook("experimental.idle", async (event) => {
      if (await isSubagentSession(event.sessionID)) {
        return;
      }
      if (event.background?.length > 0) {
        backgroundSessionIDs.add(event.sessionID);
        return;
      }
      backgroundSessionIDs.delete(event.sessionID);
    });

    const controller = new AbortController();
    void (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
          if (event.type === "session.created") {
            // A child session names its parent, so subagents stay silent.
            if (event.data.parentID) {
              subagentSessionIDs.add(event.data.sessionID);
              continue;
            }
            mainSessionIDs.add(event.data.sessionID);
            // A new session is ready for input, like `SessionStart`.
            await pane(["tmux_pane_ready", "--no-chime"]);
          } else if (event.type === "session.execution.started") {
            if (await isSubagentSession(event.data.sessionID)) {
              continue;
            }
            // A turn started, like `UserPromptSubmit`.
            await pane(["tmux_pane_running"]);
          } else if (event.type === "session.execution.succeeded") {
            if (await isSubagentSession(event.data.sessionID)) {
              continue;
            }
            // Background work still runs, so the session waits for its result
            // before the task is done.
            if (backgroundSessionIDs.has(event.data.sessionID)) {
              await pane(["tmux_pane_running"]);
              continue;
            }
            // The turn ended, like `Stop`.
            await pane(["tmux_pane_ready"]);
          } else if (
            event.type === "session.execution.failed" ||
            event.type === "session.execution.interrupted"
          ) {
            if (await isSubagentSession(event.data.sessionID)) {
              continue;
            }
            // A failure or an interruption ends the turn, so the session waits
            // for the next prompt again.
            backgroundSessionIDs.delete(event.data.sessionID);
            // The turn ended, like `Stop`.
            await pane(["tmux_pane_ready"]);
          } else if (event.type === "session.deleted") {
            if (subagentSessionIDs.has(event.data.sessionID)) {
              forgetSession(event.data.sessionID);
              continue;
            }
            // The session ended, like `SessionEnd`.
            await pane(["tmux_pane_default"]);
            forgetSession(event.data.sessionID);
          }
        }
      } catch {
        // The subscription ends on unload. Nothing to report.
      }
    })();

    return async () => {
      controller.abort();
      // The process exits, like `SessionEnd`.
      await pane(["tmux_pane_default"]);
    };
  },
};
