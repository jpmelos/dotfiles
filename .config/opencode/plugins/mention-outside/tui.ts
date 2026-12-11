import { Plugin } from "@opencode/plugin/tui"
import type { TextareaRenderable } from "@opentui/core"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { onCleanup, onMount } from "solid-js"

type FileClient = Plugin.Context["client"]["file"]
type FindInput = Parameters<FileClient["find"]>[0]
type FindOptions = Parameters<FileClient["find"]>[1]
type FindOutput = Awaited<ReturnType<FileClient["find"]>>
type FileClientWithOriginal = FileClient & { __jpenvMentionOutsideOriginal?: FileClient["find"] }

type OutsideSearch = {
  directory: string
  fragment: string
}

// A path inside the location can reach outside it through a symbolic link. The
// server index does not follow symbolic links, so compare the resolved targets
// to decide whether the query names an outside directory.
async function escapesLocation(directory: string, location: string): Promise<boolean> {
  try {
    const [target, root] = await Promise.all([fs.realpath(directory), fs.realpath(location)])
    const relative = path.relative(root, target)
    if (relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative)) {
      return false
    }
    return (await fs.stat(directory)).isDirectory()
  } catch {
    return false
  }
}

// The `@` picker calls `file.find` with a query that never leaves the current
// location. A query that starts with `~`, an absolute path, a `..` segment, or
// a symbolic link that points outside the location names a directory outside
// the location, so list that directory instead.
async function outsideSearch(query: string, location: string): Promise<OutsideSearch | undefined> {
  const normalized = query.replaceAll("\\", "/")
  const outside =
    query === "~" ||
    normalized.startsWith("~/") ||
    path.isAbsolute(query) ||
    normalized.split("/").includes("..")

  const home = os.homedir()
  const fromHome = normalized === "~" || normalized.startsWith("~/")
  const absolute = path.isAbsolute(query)
  const base = fromHome ? home : absolute ? path.parse(normalized).root : location
  const rest =
    normalized === "~"
      ? ""
      : fromHome
        ? normalized.slice(2)
        : absolute
          ? normalized.slice(path.parse(normalized).root.length)
          : normalized
  const slash = rest.lastIndexOf("/")
  const head = slash === -1 ? "" : rest.slice(0, slash + 1)
  const tail = rest.slice(slash + 1)
  const directory = tail === "" || tail === ".." ? path.resolve(base, rest) : path.resolve(base, head)
  if (!outside && (slash === -1 || !(await escapesLocation(directory, location)))) {
    return
  }
  return { directory, fragment: tail === "" || tail === ".." ? "" : tail }
}

// Matches a fragment against an entry name. A match must contain the fragment
// characters in order. The score rewards a match at the start, a match at a
// word boundary, and adjacent characters.
function fuzzyScore(name: string, fragment: string): number {
  if (fragment === "") {
    return 0
  }
  const target = name.toLowerCase()
  const query = fragment.toLowerCase()
  let at = 0
  let last = -2
  let first = -1
  let score = 0
  for (const character of query) {
    const index = target.indexOf(character, at)
    if (index === -1) {
      return Number.NEGATIVE_INFINITY
    }
    if (first === -1) {
      first = index
    }
    const boundary = index === 0 || !/[a-z0-9]/.test(target[index - 1]!)
    score += 1
    if (index === last + 1) {
      score += 2
    }
    if (boundary) {
      score += 3
    }
    score -= Math.min(index - at, 5) * 0.1
    last = index
    at = index + 1
  }
  score += Math.max(0, 4 - first) * 0.5
  score += Math.max(0, 8 - target.length) * 0.05
  return score
}

// The location itself is listed as `.`, so the name of an entry comes from its
// absolute path. Hidden entries stay hidden until the fragment starts with a
// dot. Directories lead so descent stays predictable.
function rank(entries: FindOutput["data"], location: string, fragment: string, limit: number) {
  return entries
    .map((entry) => {
      const absolute = path.resolve(location, entry.path)
      const name = path.basename(absolute)
      return {
        entry,
        name,
        directory: entry.type === "directory",
        score: fuzzyScore(name, fragment),
      }
    })
    .filter((item) => fragment.startsWith(".") || !item.name.startsWith("."))
    .filter((item) => item.score > Number.NEGATIVE_INFINITY)
    .sort((left, right) => {
      if (left.directory !== right.directory) {
        return left.directory ? -1 : 1
      }
      if (left.score !== right.score) {
        return right.score - left.score
      }
      return left.name.localeCompare(right.name)
    })
    .slice(0, limit)
    .map((item) => item.entry)
}

export default Plugin.define({
  id: "jpenv.mention-outside",
  setup: (context) => {
    const file = context.client.file as FileClientWithOriginal
    const original = file.__jpenvMentionOutsideOriginal ?? file.find
    const find = async (input: FindInput, options?: FindOptions): Promise<FindOutput> => {
      const location = input.location?.directory
      if (location === undefined) {
        return original(input, options)
      }
      const search = await outsideSearch(input.query, location)
      if (search === undefined) {
        return original(input, options)
      }
      const limit = input.limit ?? 50
      const listed = await file.list({ location: input.location, path: search.directory }, options)
      const directLimit = search.fragment === "" ? limit : Math.ceil(limit / 2)
      const direct = rank(
        input.type === undefined ? listed.data : listed.data.filter((entry) => entry.type === input.type),
        location,
        search.fragment,
        directLimit,
      )
      if (search.fragment === "") {
        return { location: listed.location, data: direct }
      }
      // A fragment also searches every descendant, so a query can span path
      // segments. The direct matches keep half of the result slots.
      const found = await original(
        {
          query: search.fragment,
          type: input.type,
          limit,
          location: { directory: search.directory },
        },
        options,
      )
      const seen = new Set(direct.map((entry) => entry.path))
      const data = [...direct]
      for (const entry of found.data) {
        const absolute = path.resolve(search.directory, entry.path)
        const relative = path.relative(location, absolute) || "."
        const pathValue = (entry.type === "directory" ? relative + path.sep : relative) as FindOutput["data"][number]["path"]
        if (seen.has(pathValue)) {
          continue
        }
        seen.add(pathValue)
        data.push({ path: pathValue, type: entry.type })
      }
      return { location: listed.location, data: data.slice(0, limit) }
    }
    file.__jpenvMentionOutsideOriginal = original
    file.find = find
    // The picker appends a slash to a directory path that already ends with a
    // slash. Collapse the doubled slash on insertion, because the prompt text
    // is what the user sees.
    const wrapped = new Map<TextareaRenderable, TextareaRenderable["insertText"]>()
    const wrap = () => {
      const editor = context.renderer.currentFocusedEditor as TextareaRenderable | null | undefined
      if (!editor || wrapped.has(editor)) {
        return
      }
      const insert = editor.insertText
      wrapped.set(editor, insert)
      editor.insertText = (text: string) => {
        if (text.startsWith("@") && /[/\\]{2}$/.test(text)) {
          insert.call(editor, text.slice(0, -1))
          return
        }
        insert.call(editor, text)
      }
    }
    onMount(() => {
      context.renderer.on("frame", wrap)
      wrap()
    })
    onCleanup(() => {
      context.renderer.off("frame", wrap)
      for (const [editor, insert] of wrapped) {
        if (!editor.isDestroyed) {
          editor.insertText = insert
        }
      }
      wrapped.clear()
    })
    return () => {
      file.find = original
      delete file.__jpenvMentionOutsideOriginal
    }
  },
})
