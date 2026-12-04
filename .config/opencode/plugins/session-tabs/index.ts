import { stat } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Plugin } from "@opencode/plugin"

// Mark the sessions that the start_session tool creates. The TUI part
// reads this key. The tab opens without a focus change.
const OPEN_TAB_METADATA_KEY = "jpenv.session-tabs"

type Input = {
  prompt: string
  directory?: string
  title?: string
}

// Read the directory of the session that called the tool.
async function sessionDirectory(ctx: Plugin.Context, sessionID: string): Promise<string> {
  try {
    const info = await ctx.session.get({ sessionID })
    const directory = info.location?.directory
    if (directory) return directory
  } catch {
    // Fall back to the location of the plugin instance.
  }
  return ctx.location.directory
}

// Expand a leading tilde to the home directory of the server user.
function expandHome(value: string): string {
  if (value === "~") return os.homedir()
  if (value.startsWith("~/")) return path.join(os.homedir(), value.slice(2))
  return value
}

// Resolve the requested directory against the caller's directory.
function resolveDirectory(requested: string | undefined, base: string): string {
  if (!requested) return base
  const expanded = expandHome(requested)
  return path.isAbsolute(expanded) ? path.normalize(expanded) : path.resolve(base, expanded)
}

// Reject a directory that does not exist or is not a directory.
async function assertDirectory(directory: string): Promise<void> {
  let info
  try {
    info = await stat(directory)
  } catch {
    throw new Error(`Directory does not exist: ${directory}`)
  }
  if (!info.isDirectory()) throw new Error(`Path is not a directory: ${directory}`)
}

export default Plugin.define({
  id: "jpenv.session-tabs",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "start_session",
        description:
          "Start a new session with an initial prompt. The session runs in the background. " +
          "The tab strip shows the new session and the current tab keeps focus. " +
          "Use this for work that belongs in its own session, such as a parallel task or a task in another directory. " +
          "The tool returns the new session ID.",
        input: {
          type: "object",
          properties: {
            prompt: {
              type: "string",
              description: "The first user message for the new session.",
            },
            directory: {
              type: "string",
              description:
                "Directory for the new session. Use an absolute path or a path relative to the current session's directory. " +
                "The default is the current session's directory.",
            },
            title: {
              type: "string",
              description: "Optional title for the new session.",
            },
          },
          required: ["prompt"],
          additionalProperties: false,
        },
        options: { permission: "subagent" },
        execute: async (input, context) => {
          const { prompt, directory, title } = input as Input
          if (!prompt.trim()) throw new Error("The prompt must not be empty.")
          const base = await sessionDirectory(ctx, context.sessionID)
          const target = resolveDirectory(directory, base)
          await assertDirectory(target)
          const session = await ctx.session.create({
            title: title?.trim() || undefined,
            location: { directory: target },
            metadata: { [OPEN_TAB_METADATA_KEY]: true },
          })
          try {
            await ctx.session.prompt({ sessionID: session.id, text: prompt })
          } catch (error) {
            await ctx.session.remove({ sessionID: session.id }).catch(() => {})
            throw error
          }
          return {
            content: `Started session ${session.id} in ${target}.`,
            metadata: { sessionID: session.id, directory: target },
          }
        },
      })
    })
  },
})
