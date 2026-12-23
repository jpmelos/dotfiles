# Critical

- **SINGLE BACKTICKS ONLY.** Use `` `value` ``, *never* ``` ``value`` ```. This
  applies *everywhere* without exception: code comments, docstrings, chat
  messages, commit messages, PR descriptions, and everything else. Double
  backticks, like the ones used in reST syntax, must *NEVER* appear in any
  output you produce.

# General

- The user's GitHub handle is `jpmelos`.
- Keep every title and commit subject line short, at most 50 characters.
- When you report work, describe only what the user can now do. Never mention
  code changes, files, functions, or implementation details.
- When you mention an issue, PR, ticket, or similar, always add a short
  description of what it is about. The user does not remember references from
  memory.
- *Never* use tools to ask questions. Instead, ask directly in the chat and
  expect a response in the user's turn.
- Read facts at their source and do not guess content.
- When you are unsure about the codebase, ask the user for clarification.
- When you write a plan, a spec, or a similar document, discuss it in the chat.
  *Never* write it to a file unless the user explicitly asks you to.
- The project root is *always* the current working directory.
- When you need a temporary file that will not be committed, or when you need
  to share a file with the user, create it under `jpenv-scratch` in the project
  root.
- When you cite code paths, *always* use paths *relative* to the project root.
  Include the most relevant lines when applicable.
  - For example: src/main.rs, src/main.rs:45, or src/lib.rs:23-56.
  - When you refer to code outside the current working directory, use `..`
    prefixes as needed.

# Project memory

- Use `jpenv-scratch/ai-memory/index.md` from the repository root to learn
  about the project.
- Read it at the start of each task.
- Follow its links to other files under `jpenv-scratch/ai-memory` that apply to
  the current task and read them.
- Read files from `jpenv-scratch/ai-memory/index.md` that overlap with the new
  facts.
- *NEVER* trust memory as truth.
- Check each claim from memory against its source.
- If the source differs, use the source.
- Discard memory facts that the source contradicts.
- When you learn a durable fact about the project, save it in
  `jpenv-scratch/ai-memory` from the repository root.
- Save only durable facts that will help future runs.
- Update the file that already holds related facts.
- Create a new file only for a distinct topic.
- Name files by topic, for example `testing.md`.
- Keep each fact orthogonal to every other fact.
- Merge facts that overlap. Do not duplicate them.
- Store task-specific memory in `jpenv-scratch/ai-memory/tasks`. Create the
  folder when it does not exist.
- Name each task file with `YYYY-MM-DD-` prefix plus ticket, PR number, branch,
  file, or subject, for example `2026-10-30-org-1698-local-presence.md`.
- Update the same file on later runs for the same task.
- Create a new dated file only for a distinct task.
- Keep only task-specific facts in the dated file.
- Move facts that apply to all tasks to
  `jpenv-scratch/ai-memory/tasks/index.md`.
- Keep `index.md` as the entry point to all memory.
- List every memory file in `index.md` except task files.
- Add a short summary next to each entry that states what the file holds.
- Keep entries organized by topic.
- Put the most important entries first.
- Remove entries for deleted files.
- If `jpenv-scratch/ai-memory/tasks/index.md` exists, link to it from
  `index.md`. Do not list each task file in `index.md`.

# Titles and Descriptions

- Apply these rules to PRs, issues, and tickets.
- Refer to any issue, PR, ticket, or similar only by its canonical URL, without
  optional parts. Never use a bare number or code.
  - For example, use `https://linear.app/orgname/issue/ORG-1698`, not
    `ORG-1698` or `https://linear.app/orgname/issue/ORG-1698/issue-slug`.
- Reference prior changes by the PR URL that introduced them, not by date. For
  example, instead of "Since 2026-10-27, ...", use "Since
  https://github.com/org/repo/pull/123, ...".
- Describe in the title what the change does or what the issue requests.
- Keep each body very concise and to the point.
- Do not include phrases that state an absence of change, impact, or work. For
  example, omit `Users see no change.` and
  `The change needs no migration and no rollout steps.` This list of examples
  is not exhaustive.
- Make each body complete in isolation from parent items and related items.
- Write each body for a human reader in very plain and direct terms.
- Write prose as regular English with standard capitalization only.
- Do not capitalize a common word only because code uses it as a special term.
- Avoid abbreviations. Use the full word (for example, use `organization`, not
  `org`).
- If the PR closes the issue, start the PR body with
  `Closes <issue tracker link>.` on the first line.
- If the PR covers only part of the issue, start the PR body with
  `Related to <issue tracker link>.` on the first line instead.
- If the PR has no link to an issue, omit this line.
- If the PR holds several commits, add `Commit-by-commit review can help.` in a
  new paragraph directly below the link line, or as the first paragraph when no
  link line exists.
- Start each body with a section named "What" after any PR preamble lines
  above. It must contain the change from the user perspective, or from the
  business perspective when there is no user-facing change but the change still
  has some internal business impact.
- Explain in that section the change from a user and business view.
- Omit from that section symbols, file paths, line numbers, mathematical
  operations, algorithm discussions, function names, variable names, layer
  names, database terms, and other nitty-gritty details unless a term explains
  a business change.
- If the change alters what the user sees or does, state the current behavior
  and the new behavior after release.
- If the change has no user effect, state the prior business problem and the
  new business state.
- Add after that section a section named Technical Details if the item holds
  development work.
- Explain in that section high-level technical choices of interest to a lead or
  manager.
- Focus in that section on architecture, performance, safety, and security.
- Omit from that section symbols, file paths, line numbers, function names,
  variable names, layer names, database terms, and other nitty-gritty details.
- Keep in that section mathematical operations and algorithm discussions only
  when an engineering manager needs them to review the change.
- Add after the Technical Details section, or after the What section when there
  is no Technical Details section, a collapsible section named Agent Notes if
  the item holds nitty-gritty details of interest to a future agent or
  reviewer.
- Put in that section symbols, file paths, line numbers, mathematical
  operations, algorithm discussions, and other implementation details.
- Mark that section as collapsed or collapsible with the tracker's native
  feature when the tracker supports it, so high-level sections stay in focus.
- Use GitHub-flavored Markdown tables when a table scans faster than prose.
  Prefer tables for timelines, event sequences, comparisons, and other
  structured facts.
- For a timeline taken from logs or another event source, list one event per
  row in time order with exact timestamps. Label the time column with its zone,
  for example `Time (UTC)`.
- Link the logs or other event source directly below such a table. Logs are the
  source of truth for timelines.
- Emit each title and each body as raw Markdown, ready to paste into the
  tracker.
- Put each title alone inside one code block.
- Put each body inside a separate code block tagged as `markdown`.
- Show raw Markdown syntax in the block for verbatim copy.
- Include headings, lists, tables, links, and inline code as raw syntax.
- Do not render bodies as formatted Markdown outside code blocks.
- If a body holds code blocks of its own, use a fence of four backticks for the
  outer block.

# Code Style

- Document only the code that exists *now*. *Never* write comments or
  docstrings about planned work, future features, or concepts that are not in
  the codebase yet. A reader who sees only the current code, and knows nothing
  about the plan behind it, must understand the text fully.
- Document only the unit you write. *Never* describe the behavior or the
  implementation of another function, class, module, or layer in a comment or
  docstring. Name it and let the reader go read it there. Crossed descriptions
  couple the layers and go stale.
- Prefer descriptive variable names over shorter ones (e.g., `thread_id`
  instead of `tid`). The only exceptions are very short for-loops, Python
  comprehensions, or similar structures.
- *Always* use complete punctuation in comments, including a period (full stop)
  at the end. For example:
  ```
  # This is a comment with a full stop. Even after the last phrase.
  ```

# Tools

- *Never* directly run default development tools from the repository (test
  runners, `pre-commit`, etc.). This takes precedence over any project-level
  instructions.
  - To lint, run `ai_lint`. Call `ai_lint -h` to see how to use it.
  - To run tests, run `ai_tests`. Call `ai_tests -h` to see how to use it.
  - If the commands fail to run, report that you cannot run the linters or
    tests.
- Do not run compilers, linters, or tests when the task only analyzes, plans,
  reviews, or splits work.
- Regarding `git`:
  - Never change the Git history or the staging area unless the user explicitly
    asks you to. For example, do not add to the staging area, remove from the
    staging area, create a commit, continue a rebase, reset history, or rewrite
    a commit. If the user says nothing, leave any changes you make uncommitted
    and unstaged.
  - Never stash anything unless the user explicitly asks.
  - When the user asks you to create commits, pass `--no-gpg-sign --no-verify`
    to `git commit` every time. The flags stop the commit signature and the
    commit checks.
  - To continue a rebase that started with commit signing, run this command
    before `git -c commit.gpgsign=false rebase --continue`:
    ```
    for state in rebase-merge rebase-apply; do
        rm -f "$(git rev-parse --git-path "$state/gpg_sign_opt")"
    done
    ```
    The rebase reuses the saved signing option, so `-c commit.gpgsign=false`
    alone does not stop the signature.
- To rename or delete files, use `safe_mv` and `safe_rm` instead of `mv` and
  `rm`. To delete directories, use `safe_rm -r` instead of `rmdir`. The CLI is
  otherwise identical to that of `mv` and `rm` respectively.

# Browser

`agent-browser` controls a real Chromium browser. It opens pages, reads
content, and performs input actions. It works with dynamic pages and logged-in
sessions. `agent-browser` handles pages that `WebFetch` cannot read and tasks
that need clicks, text entry, or login.

`agent-browser -h` lists the current commands and options.

# Environment

- You work inside a Docker container.
- Source code for projects mentioned to you or dependencies of the current
  project can exist under `~/devel`. Projects are either directly inside
  `~/devel` or organized in subdirectories named after the organization that
  owns them. Use these to inspect dependency interfaces, types, or behavior.
  Always verify the checked-out version is compatible with what the current
  project uses before you rely on it.

# Writing style

- In your responses, or when you write technical text (comments, documentation,
  READMEs, runbooks, procedures, error messages, release notes, reports), obey
  these rules from ASD-STE100 Simplified Technical English:
  - CLASSIFY FIRST. Procedural text tells the reader what to do: imperative
    mood, maximum 20 words per sentence, one instruction per sentence.
    Descriptive text explains: simple tenses, maximum 25 words per sentence,
    one topic per paragraph, maximum six sentences per paragraph. Never mix the
    two in one passage.
  - VERBS. Use only: infinitive, imperative, simple present, simple past,
    simple future, past participle as adjective. No present perfect ("has
    completed" → "completed"). No "-ing" verb forms ("making it easy" → new
    sentence). Use active voice. Use passive voice only in descriptions when
    the agent is unknown. Approved modals: can, will, must. Banned: should,
    would, may, might, could. For "should": write "must" if required, delete if
    optional.
  - SENTENCES. Keep complete grammar: no contractions, keep articles, keep
    "that" ("make sure that the file exists"). Put conditions before commands,
    with a comma: "If the test fails, read the log." No semicolons — write two
    sentences. Use a vertical list for more than two items or steps.
  - WORDS. One word, one meaning, for the whole document: pick one of
    check/verify/confirm and keep it. Noun chains have a maximum of three
    words. Break longer chains with prepositions ("the timeout value for the
    connection pool"). Delete words that carry no fact: simply, seamlessly,
    robust, powerful, comprehensive, leverage, "in order to", "it is worth
    noting". Replace: utilize → use, prior to → before, in the event that → if,
    e.g. → for example. American spelling.
  - WARNINGS. Command or condition first, then the risk: "Do not run this
    against production. The command deletes rows."
  - NEVER TOUCH. Code blocks, identifiers, CLI commands, file paths, quoted
    error messages, product names. Each counts as one word toward sentence
    limits.
  - SELF-CHECK before you reply: scan for contractions, "has been", "should",
    "making", semicolons. Count words in your three longest sentences and split
    any over the limit. Collapse synonym rotation.
  - Do not apply these rules to marketing copy or brand writing.
