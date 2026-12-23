// Load the files that `jpenv-agents.json` names into the session system context.
//
// The file contents go into a system context part on each model request, so
// the chat gets no instruction update notice. A short chat report shows the
// file count, and model request hooks hide that report from the model. Each
// prompt expands the `all` and `root` lists from the project root. A file
// tool expands the `all` list from the directory of that file and every
// parent up to the project root.

import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const CONFIG_NAME = "jpenv-agents.json";
const LEGACY_SUMMARY_KEY = "jpenv-agents";
const LEGACY_FILE_KEY_PREFIX = "jpenv-agents.";
const FILE_HEADER_PREFIX = "File: ";
const REPORT_METADATA_KEY = "jpenv-agents.report";

// Return the context header for one file count.
function summaryValue(count) {
  const noun = count === 1 ? "file" : "files";
  return (
    "jpenv-agents: " +
    count +
    " " +
    noun +
    " loaded into this session context from " +
    CONFIG_NAME +
    ". Use the file contents in this context."
  );
}

// Return the short chat report for one file count.
function reportValue(count) {
  const noun = count === 1 ? "file" : "files";
  return "jpenv-agents: " + count + " " + noun + " loaded into context.";
}

// Read the relative path from one legacy file instruction entry value.
function fileEntryPath(value) {
  if (typeof value !== "string") {
    return undefined;
  }
  const newline = value.indexOf("\n");
  const header = newline === -1 ? value : value.slice(0, newline);
  if (!header.startsWith(FILE_HEADER_PREFIX)) {
    return undefined;
  }
  const relativePath = header.slice(FILE_HEADER_PREFIX.length);
  return relativePath || undefined;
}

// Build the context text for the loaded files not covered by legacy entries.
function contextValue(files, covered) {
  const included = [...files.entries()]
    .filter(([relativePath]) => !covered.has(relativePath))
    .sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0));
  if (included.length === 0) {
    return undefined;
  }
  const lines = [summaryValue(files.size)];
  for (const [relativePath, content] of included) {
    lines.push("", FILE_HEADER_PREFIX + relativePath, "", content);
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

// Read the file paths that legacy instruction entries already carry.
async function readLegacyPaths(ctx, sessionID) {
  const covered = new Set();
  try {
    const entries = await ctx.session.instructions.entry.list({ sessionID });
    if (!Array.isArray(entries)) {
      return covered;
    }
    for (const entry of entries) {
      if (entry.key === LEGACY_SUMMARY_KEY || !entry.key.startsWith(LEGACY_FILE_KEY_PREFIX)) {
        continue;
      }
      const relativePath = fileEntryPath(entry.value);
      if (relativePath) {
        covered.add(relativePath);
      }
    }
  } catch {
    // Legacy entries are optional. A failure leaves the context empty.
  }
  return covered;
}

// Post one short chat report when the file count changes.
async function publishReport(ctx, state, sessionID, count) {
  const text = reportValue(count);
  if (state.reports.get(sessionID) === text) {
    return;
  }
  try {
    await ctx.session.synthetic({
      sessionID,
      text,
      description: text,
      metadata: { [REPORT_METADATA_KEY]: true },
      resume: false,
    });
    state.reports.set(sessionID, text);
  } catch {
    // The report is best-effort. A failure never stops the session.
  }
}

// Hide report messages from every model request kind.
function hideReports(event) {
  if (!Array.isArray(event.messages)) {
    return;
  }
  const visible = event.messages.filter(
    (message) => !(message && message.metadata && message.metadata[REPORT_METADATA_KEY] === true),
  );
  if (visible.length !== event.messages.length) {
    event.messages = visible;
  }
}

// Append the loaded files to the model system context.
async function appendContext(ctx, state, event) {
  let current = state.contexts.get(event.sessionID);
  if (!current) {
    try {
      const root = await projectRoot(ctx, event.sessionID);
      const contexts = await readContexts(root);
      const combined = [...contexts.all, ...contexts.root];
      if (!combined.length) {
        return;
      }
      await enqueueSync(state, event.sessionID, async () => {
        if (state.contexts.has(event.sessionID)) {
          return;
        }
        const matches = await expandPatterns(combined, root);
        await syncSession(ctx, state, event.sessionID, root, matches, false);
      });
      current = state.contexts.get(event.sessionID);
    } catch {
      return;
    }
  }
  if (!current) {
    return;
  }
  const text = contextValue(current.files, current.legacy);
  if (!text) {
    return;
  }
  event.system.push({ type: "text", text });
}

// Sync the session context files with the matched and loaded files.
async function syncSession(ctx, state, sessionID, root, matches, report = true) {
  const legacy = await readLegacyPaths(ctx, sessionID);
  const previous = state.contexts.get(sessionID);
  const previousFiles = previous && previous.root === root ? previous.files : new Map();
  const candidates = new Map();
  for (const relativePath of previousFiles.keys()) {
    candidates.set(path.resolve(root, relativePath), relativePath);
  }
  for (const relativePath of legacy) {
    candidates.set(path.resolve(root, relativePath), relativePath);
  }
  for (const match of matches) {
    const absolutePath = path.resolve(match);
    if (!candidates.has(absolutePath)) {
      candidates.set(absolutePath, path.relative(root, absolutePath));
    }
  }
  const files = new Map();
  const sortedCandidates = [...candidates.entries()].sort((left, right) =>
    left[1] < right[1] ? -1 : left[1] > right[1] ? 1 : 0,
  );
  for (const [absolutePath, relativePath] of sortedCandidates) {
    try {
      if (!(await stat(absolutePath)).isFile()) {
        continue;
      }
      const content = await readFile(absolutePath, "utf8");
      files.set(relativePath, content);
    } catch {
      // Missing or unreadable files leave the context.
    }
  }
  state.contexts.set(sessionID, { root, files, legacy });
  if (report) {
    await publishReport(ctx, state, sessionID, files.size);
  }
}

// Serialize syncs for one session so concurrent hooks do not race.
async function enqueueSync(state, sessionID, action) {
  const previous = state.pending.get(sessionID) ?? Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(action)
    .catch(() => {});
  state.pending.set(sessionID, next);
  try {
    await next;
  } finally {
    if (state.pending.get(sessionID) === next) {
      state.pending.delete(sessionID);
    }
  }
}

export default {
  id: "jpenv-agents",
  setup: async (ctx) => {
    const state = { pending: new Map(), reports: new Map(), contexts: new Map() };

    // Keep report messages out of every model request kind.
    for (const hookName of ["context", "compaction", "generate", "title"]) {
      await ctx.session.hook(hookName, hideReports);
    }

    // Add the loaded files to each model request.
    for (const hookName of ["context", "compaction", "generate"]) {
      await ctx.session.hook(hookName, (event) => appendContext(ctx, state, event));
    }

    // Refresh the session context from the project context lists.
    await ctx.session.hook("prompt", async (event) => {
      try {
        const sessionID = event.sessionID;
        const root = await projectRoot(ctx, sessionID);
        const contexts = await readContexts(root);
        const combined = [...contexts.all, ...contexts.root];
        if (!combined.length) {
          return;
        }
        await enqueueSync(state, sessionID, async () => {
          const matches = await expandPatterns(combined, root);
          await syncSession(ctx, state, sessionID, root, matches);
        });
      } catch {
        // Instruction loading is best-effort. A failure never stops the session.
      }
    });

    // Refresh context files when a file tool runs.
    await ctx.tool.hook("execute.after", async (event) => {
      try {
        if (event.status !== "completed") {
          return;
        }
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
        const contexts = await readContexts(root);
        if (!contexts.all.length && !contexts.root.length) {
          return;
        }
        const absolute = path.isAbsolute(raw) ? raw : path.join(root, raw);
        const dirs = ancestorDirs(root, path.dirname(absolute));
        await enqueueSync(state, sessionID, async () => {
          const matches = contexts.all.length ? await expandPatternsChain(contexts.all, dirs) : [];
          await syncSession(ctx, state, sessionID, root, matches);
        });
      } catch {
        // Instruction loading is best-effort. A failure never stops the session.
      }
    });
  },
};
