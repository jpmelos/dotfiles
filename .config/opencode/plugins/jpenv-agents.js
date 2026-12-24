// Load the files that `jpenv-agents.json` names into the session system context.
//
// The file contents go into a system context part on each model request, so
// the chat gets no instruction update notice. A short chat report shows the
// file count, and model request hooks hide that report from the model. Each
// prompt expands the `all` and `root` lists from the project root. A file
// tool expands the `all` list from the directory of that file and every
// parent up to the project root.
//
// The plugin also links the `skills` and `commands` entries into the per-run
// configuration copy at `~/.config/opencode`. OpenCode loads them with its
// normal scanners. The links stay in the container copy and die with the run.

import {
  lstat,
  mkdir,
  readFile,
  readdir,
  readlink,
  stat,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const CONFIG_NAME = "jpenv-agents.json";
const LEGACY_SUMMARY_KEY = "jpenv-agents";
const LEGACY_FILE_KEY_PREFIX = "jpenv-agents.";
const FILE_HEADER_PREFIX = "File: ";
const REPORT_METADATA_KEY = "jpenv-agents.report";
const LINK_MANIFEST_NAME = ".jpenv-agents-links.json";
const SKILLS_DIR_NAME = "skills";
const COMMANDS_DIR_NAME = "commands";
const SKILL_SCAN_DEPTH = 6;
const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".venv",
  "venv",
  "__pycache__",
]);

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

// Read the `instructions` lists at the project root.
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
  const instructions = parsed.instructions;
  if (Array.isArray(instructions)) {
    return { all: cleanList(instructions), root: [] };
  }
  if (instructions === null || typeof instructions !== "object") {
    return empty;
  }
  return {
    all: cleanList(instructions.all),
    root: cleanList(instructions.root),
  };
}

// Keep the non-empty string entries of one list.
function cleanList(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry) => typeof entry === "string" && entry.length > 0);
}

// Read the `skills` and `commands` pattern lists at the project root.
async function readTargetPatterns(root) {
  const empty = { skills: [], commands: [] };
  let parsed;
  try {
    parsed = JSON.parse(await readFile(path.join(root, CONFIG_NAME), "utf8"));
  } catch {
    return empty;
  }
  if (parsed === null || typeof parsed !== "object") {
    return empty;
  }
  return {
    skills: cleanList(parsed.skills),
    commands: cleanList(parsed.commands),
  };
}

// Expand patterns from one base directory into sorted file paths. Directories
// also match when `includeDirectories` is true.
async function expandPatterns(patterns, base, includeDirectories = false) {
  const found = new Set();
  const meta = /[*?{}[\]]/;
  const noBun = typeof Bun === "undefined" || Bun === null;
  const hasGlob = !noBun && typeof Bun.Glob === "function";
  for (const pattern of patterns) {
    const target = path.isAbsolute(pattern) ? pattern : path.join(base, pattern);
    if (!meta.test(target)) {
      try {
        const info = await stat(target);
        if (info.isFile() || (includeDirectories && info.isDirectory())) {
          found.add(path.resolve(target));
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
      const options = includeDirectories
        ? { absolute: true, onlyFiles: false }
        : { absolute: true };
      for await (const match of glob.scan(options)) {
        try {
          const info = await stat(match);
          if (info.isFile() || (includeDirectories && info.isDirectory())) {
            found.add(path.resolve(match));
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

// Report a link warning without stopping the session.
function warnAgent(message) {
  console.warn("jpenv-agents: " + message);
}

// Tell whether a value is a plain JSON object.
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Tell whether a manifest path stays below its destination root.
function isSafeRelativePath(value) {
  if (typeof value !== "string" || value.length === 0 || path.isAbsolute(value)) {
    return false;
  }
  return value
    .split("/")
    .every((part) => part.length > 0 && part !== "." && part !== "..");
}

// Add one relative link target unless another source already owns the path.
function addDesiredLink(links, relativePath, target) {
  if (!isSafeRelativePath(relativePath)) {
    return;
  }
  const previous = links[relativePath];
  if (previous === target) {
    return;
  }
  if (previous !== undefined) {
    warnAgent(
      `more than one source maps to ${relativePath}, keeping ${previous}`,
    );
    return;
  }
  links[relativePath] = target;
}

// Collect skill directories and flat `.md` skills below one directory.
async function collectSkillsUnder(directory, links) {
  const queue = [{ directory, depth: 0 }];
  for (const item of queue) {
    let entries;
    try {
      entries = await readdir(item.directory, { withFileTypes: true });
    } catch {
      continue;
    }
    entries.sort((left, right) => left.name.localeCompare(right.name));
    const children = [];
    for (const entry of entries) {
      if (entry.name.startsWith(".") || IGNORED_DIRECTORIES.has(entry.name)) {
        continue;
      }
      const childPath = path.join(item.directory, entry.name);
      try {
        children.push({
          name: entry.name,
          path: childPath,
          info: await stat(childPath),
        });
      } catch {
        // Missing or unreadable entries stay silent.
      }
    }
    const skillFile = children.find(
      (child) => child.name === "SKILL.md" && child.info.isFile(),
    );
    if (skillFile) {
      addDesiredLink(links, path.basename(item.directory), item.directory);
      continue;
    }
    if (item.depth === 0) {
      for (const child of children) {
        if (child.info.isFile() && child.name.endsWith(".md")) {
          addDesiredLink(links, child.name, child.path);
        }
      }
    }
    if (item.depth >= SKILL_SCAN_DEPTH) {
      continue;
    }
    for (const child of children) {
      if (child.info.isDirectory()) {
        queue.push({ directory: child.path, depth: item.depth + 1 });
      }
    }
  }
}

// Collect one relative link for each skill target.
async function collectSkillLinks(patterns, root, links) {
  const targets = await expandPatterns(patterns, root, true);
  for (const target of targets) {
    let info;
    try {
      info = await stat(target);
    } catch {
      continue;
    }
    if (info.isFile()) {
      const name = path.basename(target);
      if (name === "SKILL.md") {
        const directory = path.dirname(target);
        addDesiredLink(links, path.basename(directory), directory);
      } else if (name.endsWith(".md")) {
        addDesiredLink(links, name, target);
      }
      continue;
    }
    if (info.isDirectory()) {
      await collectSkillsUnder(target, links);
    }
  }
}

// Collect command files below one directory with their relative names.
async function collectCommandsUnder(directory, relativeDirectory, links) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of entries) {
    if (entry.name.startsWith(".") || IGNORED_DIRECTORIES.has(entry.name)) {
      continue;
    }
    const childPath = path.join(directory, entry.name);
    let info;
    try {
      info = await stat(childPath);
    } catch {
      continue;
    }
    const relativePath = relativeDirectory
      ? relativeDirectory + "/" + entry.name
      : entry.name;
    if (info.isDirectory()) {
      await collectCommandsUnder(childPath, relativePath, links);
    } else if (info.isFile() && entry.name.endsWith(".md")) {
      addDesiredLink(links, relativePath, childPath);
    }
  }
}

// Collect one relative link for each command target.
async function collectCommandLinks(patterns, root, links) {
  const targets = await expandPatterns(patterns, root, true);
  for (const target of targets) {
    let info;
    try {
      info = await stat(target);
    } catch {
      continue;
    }
    if (info.isFile()) {
      if (target.endsWith(".md")) {
        addDesiredLink(links, path.basename(target), target);
      }
      continue;
    }
    if (info.isDirectory()) {
      await collectCommandsUnder(target, "", links);
    }
  }
}

// Keep only valid link entries from one manifest section.
function cleanLinkMap(value) {
  const result = {};
  if (!isPlainObject(value)) {
    return result;
  }
  for (const [relativePath, target] of Object.entries(value)) {
    if (
      isSafeRelativePath(relativePath) &&
      typeof target === "string" &&
      target.length > 0
    ) {
      result[relativePath] = target;
    }
  }
  return result;
}

// Read the links that an earlier sync created in this container copy.
async function readLinkManifest(filepath) {
  let parsed;
  try {
    parsed = JSON.parse(await readFile(filepath, "utf8"));
  } catch {
    return { skills: {}, commands: {} };
  }
  if (!isPlainObject(parsed)) {
    return { skills: {}, commands: {} };
  }
  return {
    skills: cleanLinkMap(parsed.skills),
    commands: cleanLinkMap(parsed.commands),
  };
}

// Return the path of one manifest entry below a destination root.
function linkPath(root, relativePath) {
  return path.join(root, ...relativePath.split("/"));
}

// Remove one link only when it still points to the expected target.
async function removeOwnedLink(filepath, target) {
  try {
    const info = await lstat(filepath);
    if (!info.isSymbolicLink()) {
      return;
    }
    if ((await readlink(filepath)) !== target) {
      return;
    }
    await unlink(filepath);
  } catch {
    // Missing links need no removal.
  }
}

// Create or keep one link that the manifest owns.
async function ensureOwnedLink(root, relativePath, target, previousTarget) {
  const destination = linkPath(root, relativePath);
  if (path.resolve(destination) === path.resolve(target)) {
    warnAgent(`cannot link ${relativePath} to itself`);
    return false;
  }
  try {
    const info = await lstat(destination);
    if (info.isSymbolicLink()) {
      const current = await readlink(destination);
      if (current === target && previousTarget === target) {
        return true;
      }
      if (previousTarget === current) {
        await unlink(destination);
      } else {
        warnAgent(
          `skip ${relativePath}, because ${destination} is another link`,
        );
        return false;
      }
    } else {
      warnAgent(`skip ${relativePath}, because ${destination} exists`);
      return false;
    }
  } catch (error) {
    if (!error || error.code !== "ENOENT") {
      warnAgent(`skip ${relativePath}, cannot read ${destination}`);
      return false;
    }
  }
  try {
    await mkdir(path.dirname(destination), { recursive: true });
    await symlink(target, destination);
    return true;
  } catch {
    warnAgent(`cannot link ${relativePath} to ${target}`);
    return false;
  }
}

// Write the manifest only when its content changes.
async function saveLinkManifest(filepath, manifest) {
  const content = JSON.stringify(manifest, null, 2) + "\n";
  let current;
  try {
    current = await readFile(filepath, "utf8");
  } catch {
    current = undefined;
  }
  if (current === content) {
    return;
  }
  const empty =
    Object.keys(manifest.skills).length === 0 &&
    Object.keys(manifest.commands).length === 0;
  if (current === undefined && empty) {
    return;
  }
  try {
    await writeFile(filepath, content, "utf8");
  } catch {
    warnAgent(`cannot write link manifest ${filepath}`);
  }
}

// Link the selected skills and commands into the per-run config copy.
async function reconcileAgentTargets(root) {
  const configRoot = path.join(
    process.env.HOME || homedir(),
    ".config",
    "opencode",
  );
  const manifestPath = path.join(configRoot, LINK_MANIFEST_NAME);
  const previous = await readLinkManifest(manifestPath);
  const patterns = await readTargetPatterns(root);
  const desired = { skills: {}, commands: {} };
  await collectSkillLinks(patterns.skills, root, desired.skills);
  await collectCommandLinks(patterns.commands, root, desired.commands);
  const roots = {
    skills: path.join(configRoot, SKILLS_DIR_NAME),
    commands: path.join(configRoot, COMMANDS_DIR_NAME),
  };
  const actual = { skills: {}, commands: {} };
  for (const kind of ["skills", "commands"]) {
    const destinationRoot = roots[kind];
    for (const [relativePath, target] of Object.entries(previous[kind])) {
      if (desired[kind][relativePath] === target) {
        continue;
      }
      await removeOwnedLink(
        linkPath(destinationRoot, relativePath),
        target,
      );
    }
    const entries = Object.entries(desired[kind]).sort(([left], [right]) =>
      left.localeCompare(right),
    );
    for (const [relativePath, target] of entries) {
      const keep = await ensureOwnedLink(
        destinationRoot,
        relativePath,
        target,
        previous[kind][relativePath],
      );
      if (keep) {
        actual[kind][relativePath] = target;
      }
    }
  }
  await saveLinkManifest(manifestPath, actual);
}

// Serialize target link syncs for one plugin instance.
async function enqueueTargetSync(state, action) {
  const previous = state.targetPending ?? Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(action)
    .catch(() => {});
  state.targetPending = next;
  await next;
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
    const state = {
      pending: new Map(),
      reports: new Map(),
      contexts: new Map(),
      targetPending: Promise.resolve(),
    };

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
        await enqueueTargetSync(state, () => reconcileAgentTargets(root));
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

    try {
      const directory = ctx.location && ctx.location.directory;
      const root =
        typeof directory === "string" && directory
          ? directory
          : process.cwd();
      await enqueueTargetSync(state, () => reconcileAgentTargets(root));
    } catch {
      // Target link loading is best-effort. A failure never stops the session.
    }
  },
};
