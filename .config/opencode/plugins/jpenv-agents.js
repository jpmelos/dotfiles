// Tell the agent which files `jpenv-agents.json` names.
//
// Each load prints a directive and a manifest header as a chat
// message. The manifest shows each path relative to the project
// root. The model reads the message and fetches the files with the
// file tool. Each prompt combines the `all` and `root` lists and
// announces only the files that the session has not received yet.
// Sibling loads run when a file tool runs and expand the `all` list
// from the directory of that file and every parent up to the project
// root. A compaction announces the whole list again.

import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const CONFIG_NAME = "jpenv-agents.json";
const MANIFEST_TAG = "jpenv-agents manifest";
// Tell the model to read the listed files with the file tool.
const DIRECTIVE = "Read the listed files with the file tool when they apply to the task. Skip a file whose complete contents are already in context.";
// Tell the model to append the new files to the manifest it holds.
const APPEND_DIRECTIVE = "These files are new since the jpenv-agents manifest that you already received. Append them to that manifest. Read them with the file tool when they apply to the task. Skip a file whose complete contents are already in context.";

// Post one file list as a chat message.
async function announce(ctx, sessionID, root, directive, files) {
  const text = directive + "\n" + manifestBlock(root, files);
  try {
    await ctx.session.synthetic({ sessionID, text, description: text, resume: false });
  } catch {
    // The manifest is best-effort. A failure never stops the session.
  }
}

// Build the manifest header for one file list.
function manifestBlock(root, files) {
  const lines = [MANIFEST_TAG + " (" + files.length + " files):"];
  for (const file of files) {
    lines.push("- " + path.relative(root, file));
  }
  return lines.join("\n");
}

// Read the `all` and `root` pattern lists at the project root.
async function readContexts(root) {
  const empty = { all: [], root: [] };
  let parsed;
  try {
    parsed = JSON.parse(await readFile(path.join(root, CONFIG_NAME), "utf8"));
  } catch {
    return empty;
  }
  if (parsed === null || typeof parsed !== "object") {
    return empty;
  }
  const context = parsed.context;
  if (Array.isArray(context)) {
    return { all: cleanList(context), root: [] };
  }
  if (context === null || typeof context !== "object") {
    return empty;
  }
  return { all: cleanList(context.all), root: cleanList(context.root) };
}

// Keep the non-empty string entries of one list.
function cleanList(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry) => typeof entry === "string" && entry.length > 0);
}

// Expand patterns from one base directory into sorted file paths.
async function expandPatterns(patterns, base) {
  const found = new Set();
  const meta = /[*?{}[\]]/;
  const noBun = typeof Bun === "undefined" || Bun === null;
  const hasGlob = !noBun && typeof Bun.Glob === "function";
  for (const pattern of patterns) {
    const target = path.isAbsolute(pattern) ? pattern : path.join(base, pattern);
    if (!meta.test(target)) {
      try {
        if ((await stat(target)).isFile()) {
          found.add(target);
        }
      } catch {
        // Absent paths stay silent.
      }
      continue;
    }
    if (!hasGlob) {
      continue;
    }
    try {
      const glob = new Bun.Glob(target);
      for await (const match of glob.scan({ absolute: true })) {
        try {
          if ((await stat(match)).isFile()) {
            found.add(match);
          }
        } catch {
          // Absent matches stay silent.
        }
      }
    } catch {
      // Bad patterns stay silent.
    }
  }
  return [...found].sort();
}

// List the directories from the project root to one directory.
function ancestorDirs(root, start) {
  const top = path.resolve(root);
  const leaf = path.resolve(start);
  if (leaf === top) {
    return [top];
  }
  const prefix = top.endsWith(path.sep) ? top : top + path.sep;
  if (!leaf.startsWith(prefix)) {
    return [leaf];
  }
  const rest = leaf.slice(prefix.length).split(path.sep);
  const dirs = [top];
  let current = top;
  for (const part of rest) {
    current = path.join(current, part);
    dirs.push(current);
  }
  return dirs;
}

// Expand patterns from each directory in one chain into sorted paths.
async function expandPatternsChain(patterns, dirs) {
  const found = new Set();
  for (const dir of dirs) {
    const matches = await expandPatterns(patterns, dir);
    for (const match of matches) {
      found.add(match);
    }
  }
  return [...found].sort();
}

// Extract plain text from one history message.
function messageText(message) {
  if (!message || typeof message !== "object") {
    return "";
  }
  if (typeof message.text === "string") {
    return message.text;
  }
  const content = message.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }
        if (part && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .join("\n");
  }
  return "";
}

// Resolve the project root for one session.
async function projectRoot(ctx, sessionID) {
  try {
    const info = await ctx.session.get({ sessionID });
    const directory = info && info.location && info.location.directory;
    if (typeof directory === "string" && directory) {
      return directory;
    }
  } catch {
    // Fall through to the process directory below.
  }
  return process.cwd();
}

// Collect the file paths from each manifest in one transcript.
function manifestPaths(messages, root) {
  const files = new Set();
  for (const message of messages) {
    let inManifest = false;
    for (const line of messageText(message).split("\n")) {
      if (line.startsWith(MANIFEST_TAG)) {
        inManifest = true;
        continue;
      }
      if (!inManifest) {
        continue;
      }
      if (!line.startsWith("- ")) {
        inManifest = false;
        continue;
      }
      const listed = line.slice(2).trim();
      if (listed) {
        files.add(path.isAbsolute(listed) ? listed : path.resolve(root, listed));
      }
    }
  }
  return files;
}

// Return the announced file set for one session.
function seenFor(state, sessionID) {
  let seen = state.injected.get(sessionID);
  if (!seen) {
    seen = new Set();
    state.injected.set(sessionID, seen);
  }
  return seen;
}

// Seed the announced file set from the transcript for one session.
async function ensureSeeded(ctx, state, sessionID, root) {
  if (state.seeded.has(sessionID)) {
    return;
  }
  state.seeded.add(sessionID);
  let messages;
  try {
    messages = await ctx.session.context({ sessionID });
  } catch {
    return;
  }
  if (!Array.isArray(messages)) {
    return;
  }
  const seen = seenFor(state, sessionID);
  for (const file of manifestPaths(messages, root)) {
    seen.add(file);
  }
}

// Announce the files that one session has not received yet.
async function announceNew(ctx, state, sessionID, root, matches) {
  const seen = seenFor(state, sessionID);
  const fresh = matches.filter((file) => !seen.has(file));
  if (!fresh.length) {
    return;
  }
  for (const file of fresh) {
    seen.add(file);
  }
  const directive = seen.size === fresh.length ? DIRECTIVE : APPEND_DIRECTIVE;
  await announce(ctx, sessionID, root, directive, fresh);
}

// Announce the whole list again, after a compaction dropped it.
async function announceAll(ctx, state, sessionID) {
  const root = await projectRoot(ctx, sessionID);
  const contexts = await readContexts(root);
  const matches = await expandPatterns([...contexts.all, ...contexts.root], root);
  if (!matches.length) {
    return;
  }
  const seen = seenFor(state, sessionID);
  for (const file of matches) {
    seen.add(file);
  }
  await announce(ctx, sessionID, root, DIRECTIVE, matches);
}

export default {
  id: "jpenv-agents",
  setup: async (ctx) => {
    const state = { seeded: new Set(), injected: new Map() };

    // Announce the files that the session has not received yet.
    await ctx.session.hook("prompt", async (event) => {
      const sessionID = event.sessionID;
      const root = await projectRoot(ctx, sessionID);
      await ensureSeeded(ctx, state, sessionID, root);
      const contexts = await readContexts(root);
      const combined = [...contexts.all, ...contexts.root];
      if (!combined.length) {
        return;
      }
      const matches = await expandPatterns(combined, root);
      await announceNew(ctx, state, sessionID, root, matches);
    });

    // Direct the model to sibling matches when a file tool runs.
    await ctx.tool.hook("execute.before", async (event) => {
      if (event.tool !== "read" && event.tool !== "edit" && event.tool !== "write") {
        return;
      }
      const input = event.input && typeof event.input === "object" ? event.input : undefined;
      const raw = input && (input.filePath ?? input.file_path ?? input.path ?? input.file);
      if (typeof raw !== "string" || !raw) {
        return;
      }
      const sessionID = event.sessionID;
      const root = await projectRoot(ctx, sessionID);
      await ensureSeeded(ctx, state, sessionID, root);
      const contexts = await readContexts(root);
      if (!contexts.all.length) {
        return;
      }
      const absolute = path.isAbsolute(raw) ? raw : path.join(root, raw);
      const dirs = ancestorDirs(root, path.dirname(absolute));
      const matches = await expandPatternsChain(contexts.all, dirs);
      await announceNew(ctx, state, sessionID, root, matches);
    });

    // A compaction drops the manifest, so announce the whole list again.
    const controller = new AbortController();
    void (async () => {
      try {
        const types = ["session.compaction.ended"];
        for await (const event of ctx.event.subscribe({ types, signal: controller.signal })) {
          if (event.type !== "session.compaction.ended") continue;
          void announceAll(ctx, state, event.data.sessionID);
        }
      } catch {
        // The subscription ends on unload. Nothing to report.
      }
    })();
    return () => {
      controller.abort();
    };
  },
};
