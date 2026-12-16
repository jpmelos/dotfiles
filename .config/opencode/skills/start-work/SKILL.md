---
name: Start work
description: Start the work requested by the user in the current directory, or in a new worktree when the user explicitly asks for one.
---

Use this skill to start the work requested by the user.

Creating a new worktree requires an explicit request from the user. Do not
create a worktree without one.

## 1. Read the arguments

If no work is specified, stop. Ask the user what work to start.

The requested work can be any of these items:

- A reference that describes work, like an item in an issue tracker, or a path
  to a file with a plan.
- A description of the work written directly in the arguments.
- A command or a skill invocation at the start, followed by its arguments.

When the requested work starts with `/` or `@`, the first token names a command
or a skill. Pass the rest of the requested work to that command or skill as its
arguments. Your first action is a call to that command or skill.

Read the requested work at its source. Do not guess its content. When the
requested work is a description written directly in the arguments, the
arguments are the source.

## 2. Choose where to start

If the user explicitly asks for a new worktree, follow the new worktree flow in
section 3.

Otherwise, follow the current directory flow in section 4.

## 3. New worktree flow

Start a new agent in a new worktree. The new agent carries out the requested
work.

Do not carry out the requested work yourself. Do not study the requested work.
The new agent does the work.

Instructions from the user about the requested work can give more information,
such as how to get more details or in which repository to start it. Do not
share these instructions with the new agent.

### 3.1. Decide what the new agent needs

Pass as little information as possible. The new agent reads the tracker and the
code by itself.

When the requested work starts with `/` or `@`, the prompt starts with that
token, and the new agent invokes that command or skill first. Keep the rest of
the requested work as the arguments of the command or skill. You're allowed to
rephrase those arguments if that would improve how they read. Do not put
`Implement` before the token. For example, the requested work
`/plan Plan the migration of the settings table.` starts the new agent with the
`/plan` command, and the command receives
`Plan the migration of the settings table.` or a rephrasing of that.

Otherwise, the prompt is one line: `Implement <task>.` Name the requested work
by its canonical reference. Example prompts:

- `Implement ORG-2718.`
- `Implement https://github.com/org/repo/issues/123.`

When the user writes the description of the requested work directly instead of
providing a reference, pass it on to the new agent. You're allowed to rephrase
it if that would improve how it is described.

If the requested work is incomplete, let the new agent do all the research, ask
the questions, etc. Do not put steps of the requested work in the prompt. The
new agent plans the work.

### 3.2. Choose a branch name

Choose one branch name for the worktree. Follow the branch naming rule in the
global instructions.

### 3.3. Start the new agent

Run `ai_worktree_task` to start the new agent. The command uses the current
directory, so change to the repository that must hold the new worktree for the
requested work, which can differ from the current repository. It creates the
worktree, opens the tmux window, and starts the new agent.

The usage of `ai_worktree_task` is:

```
ai_worktree_task [--base <ref>] <branch> <<'EOF'
<prompt>
EOF
```

Follow these rules:

- Pass the prompt through a quoted heredoc on standard input. A prompt with
  quotes, `$`, or backticks then needs no escaping.
- Use `--base <ref>` only when the user asked for a specific base branch.

### 3.4. Report

Report the worktree path, the tmux window name, and the branch name. Report the
base ref when you used one. Report the prompt that you passed to the new agent.

## 4. Current directory flow

When the user did not ask for a new worktree, start the requested work in the
current working directory. Here the current agent carries out the requested
work itself.

Read the requested work at its source. Do not guess its content. When the
requested work starts with `/` or `@`, call that command or skill first. Follow
any instructions from the user.

Carry out the requested work in the current working directory. Report the
result in the chat.
