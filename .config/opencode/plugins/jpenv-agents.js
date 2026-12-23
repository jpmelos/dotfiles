// Load the files that `jpenv-agents.json` names into session instructions.
//
// The file contents go into keyed session instruction entries, so the
// model sees them as context. A summary entry carries the file count.
// The chat gets a short report of the count, and model request hooks
// keep that report out of the model context. Each prompt expands the
// `all` and `root` lists from the project root. A file tool expands the
// `all` list from the directory of that file and every parent up to the
// project root. Session instruction entries survive compaction and
// reverts.

import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const CONFIG_NAME = "jpenv-agents.json";
const SUMMARY_KEY = "jpenv-agents";
const FILE_KEY_PREFIX = "jpenv-agents.";
const FILE_HEADER_PREFIX = "File: ";
const REPORT_METADATA_KEY = "jpenv-agents.report";
const MAX_ENTRY_BYTES = 256 * 1024;
const textEncoder = new TextEncoder();

// Return the context count header for one file list.
function summaryValue(count) {
  const noun = count === 1 ? "file" : "files";
  return (
    "jpenv-agents: " +
    count +
    " " +
    noun +
    " loaded into this session context from " +
    CONFIG_NAME +
    ". Use the file contents in the following File entries as context."
  );
}

// Return the short chat report for one file count.
function reportValue(count) {
  const noun = count === 1 ? "file" : "files";
  return "jpenv-agents: " + count + " " + noun + " loaded into context.";
}

// Check whether one instruction entry value fits the API limit.
function fitsEntry(value) {
  return textEncoder.encode(JSON.stringify(value)).length <= MAX_ENTRY_BYTES;
}

// Build the instruction entry value for one file part.
function fileEntryValue(relativePath, content) {
  return FILE_HEADER_PREFIX + relativePath + "\n\n" + content;
}

// Read the relative path from one file instruction entry.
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

// Split one file into instruction entry values that fit the API limit.
function splitFileContent(relativePath, content) {
  if (content.length === 0) {
    return [fileEntryValue(relativePath, "")];
  }
  const parts = [];
  let offset = 0;
  while (offset < content.length) {
    let low = offset + 1;
    let high = Math.min(content.length, offset + MAX_ENTRY_BYTES);
    let best = offset;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const candidate = fileEntryValue(relativePath, content.slice(offset, middle));
      if (fitsEntry(candidate)) {
        best = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    if (best <= offset) {
      best = offset + 1;
    }
    if (best < content.length) {
      const newline = content.lastIndexOf("\n", best - 1);
      if (newline >= offset + Math.max(1, Math.floor((best - offset) / 2))) {
        best = newline + 1;
      }
    }
    if (best < content.length && best > offset + 1) {
      const code = content.charCodeAt(best - 1);
      if (code >= 0xd800 && code <= 0xdbff) {
        best -= 1;
      }
    }
    parts.push(fileEntryValue(relativePath, content.slice(offset, best)));
    offset = best;
  }
  return parts;
}

// Build a file entry key for one numeric index.
function fileKey(number) {
  return FILE_KEY_PREFIX + String(number).padStart(4, "0");
}

// Read the numeric index from one file entry key.
function fileKeyNumber(key) {
  const match = /^jpenv-agents\.(\d+)$/u.exec(key);
  return match ? Number(match[1]) : undefined;
}

// Find a file entry key at or after one numeric index that no session entry uses.
function nextFileKey(usedKeys, minimum) {
  let number = minimum;
  while (usedKeys.has(fileKey(number))) {
    number += 1;
  }
  const key = fileKey(number);
  usedKeys.add(key);
  return key;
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

// Sync the session instruction entries with the matched and loaded files.
async function syncSession(ctx, state, sessionID, root, matches) {
  let entries;
  try {
    entries = await ctx.session.instructions.entry.list({ sessionID });
  } catch {
    return;
  }
  if (!Array.isArray(entries)) {
    entries = [];
  }
  const existingValues = new Map();
  const usedKeys = new Set();
  const existingFiles = new Map();
  const managedKeys = new Set();
  for (const entry of entries) {
    existingValues.set(entry.key, entry.value);
    usedKeys.add(entry.key);
    if (entry.key === SUMMARY_KEY) {
      managedKeys.add(entry.key);
      continue;
    }
    if (!entry.key.startsWith(FILE_KEY_PREFIX)) {
      continue;
    }
    managedKeys.add(entry.key);
    const relativePath = fileEntryPath(entry.value);
    if (!relativePath) {
      continue;
    }
    let keys = existingFiles.get(relativePath);
    if (!keys) {
      keys = [];
      existingFiles.set(relativePath, keys);
    }
    keys.push(entry.key);
  }
  const candidates = new Map();
  for (const relativePath of existingFiles.keys()) {
    candidates.set(path.resolve(root, relativePath), relativePath);
  }
  for (const match of matches) {
    const absolutePath = path.resolve(match);
    if (!candidates.has(absolutePath)) {
      candidates.set(absolutePath, path.relative(root, absolutePath));
    }
  }
  const readable = [];
  const sortedCandidates = [...candidates.entries()].sort((left, right) =>
    left[1] < right[1] ? -1 : left[1] > right[1] ? 1 : 0,
  );
  for (const [absolutePath, relativePath] of sortedCandidates) {
    try {
      if (!(await stat(absolutePath)).isFile()) {
        continue;
      }
      const content = await readFile(absolutePath, "utf8");
      readable.push({ absolutePath, relativePath, content });
    } catch {
      // Missing or unreadable files leave the context.
    }
  }
  const keepKeys = new Set();
  for (const file of readable) {
    const values = splitFileContent(file.relativePath, file.content);
    const existingKeys = [...(existingFiles.get(file.relativePath) ?? [])].sort();
    const highestExistingNumber = existingKeys.reduce((highest, key) => {
      const number = fileKeyNumber(key);
      return number === undefined ? highest : Math.max(highest, number);
    }, 0);
    for (let index = 0; index < values.length; index += 1) {
      const key =
        index < existingKeys.length ? existingKeys[index] : nextFileKey(usedKeys, highestExistingNumber + 1);
      keepKeys.add(key);
      if (existingValues.get(key) === values[index]) {
        continue;
      }
      try {
        await ctx.session.instructions.entry.put({
          sessionID,
          key,
          value: values[index],
        });
      } catch {
        // The context entry is best-effort. A failure never stops the session.
      }
    }
  }
  if (readable.length > 0) {
    keepKeys.add(SUMMARY_KEY);
    const value = summaryValue(readable.length);
    if (existingValues.get(SUMMARY_KEY) !== value) {
      try {
        await ctx.session.instructions.entry.put({
          sessionID,
          key: SUMMARY_KEY,
          value,
        });
      } catch {
        // The context entry is best-effort. A failure never stops the session.
      }
    }
  }
  for (const key of managedKeys) {
    if (keepKeys.has(key)) {
      continue;
    }
    try {
      await ctx.session.instructions.entry.remove({ sessionID, key });
    } catch {
      // The context entry is best-effort. A failure never stops the session.
    }
  }
  await publishReport(ctx, state, sessionID, readable.length);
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
    const state = { pending: new Map(), reports: new Map() };

    // Keep report messages out of every model request kind.
    for (const hookName of ["context", "compaction", "generate", "title"]) {
      await ctx.session.hook(hookName, hideReports);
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
