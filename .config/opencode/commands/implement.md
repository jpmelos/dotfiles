---
description: Implement a task in a new worktree. Usage: task [-- additional instructions]
---

Start a new agent in a new worktree. The new agent implements the task at the
end of this message.

Do not implement the task yourself. Do not study the task. The new agent does
the work.

## 1. Read the arguments

This message ends with the task to be executed. A `--` separator can come after
the task. If the separator is there, the text before it is the task, and the
text after it holds additional instructions from the user.

If the task is empty, stop. Ask the user which task to implement.

The task can be any of these items:

- A reference that describes a task, like an item in an issue tracker, or a
  path to a file with a plan.
- A description of a task written directly in the arguments.
- A command or a skill invocation at the start, followed by its arguments.

When the task starts with `/` or `@`, the first token names a command or a
skill. The rest of the task holds the arguments for that command or skill. The
new agent must start with a call to that command or skill.

Read the task at its source. Do not guess its content. When the task is a
description written directly in the arguments, the arguments are the source.
The additional instructions can tell you information about the task, like how
to get more details or in which repository the task should be executed. They
are not to be shared with the new agent.

## 2. Decide what the new agent needs

Pass as little information as possible. The new agent reads the tracker and the
code by itself.

When the task starts with `/` or `@`, the prompt starts with that token, and
the new agent invokes that command or skill first. Keep the rest of the task as
the arguments of the command or skill. You're allowed to rephrase those
arguments if that would improve how they read. Do not put `Implement` before
the token. For example, the task
`/plan Plan the migration of the settings table.` starts the new agent with the
`/plan` command, and the command receives
`Plan the migration of the settings table.` or a rephrasing of that.

Otherwise, the prompt is one line: `Implement <task>.` Name the task by its
canonical reference. Example prompts:

- `Implement ORG-2718.`
- `Implement https://github.com/org/repo/issues/123.`

When the user writes the task description directly instead of providing a
reference, pass it on to the new agent. You're allowed to rephrase it if that
would improve how it is described.

If the task is incomplete, let the new agent do all the research, ask the
questions, etc. Do not put steps of the work in the prompt. The new agent plans
the work.

## 3. Choose a branch name

Choose one branch name for the worktree. Follow the branch naming rule in the
global instructions.

## 4. Start the new agent

Run `ai_worktree_task` to start the new agent. The command uses the current
directory, so change to the repository where the worktree needs to be in for
the task, which could be different from the current repository. It creates the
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
- Use `--base <ref>` only when the user asked for a specific base branch in the
  additional instructions.

## 5. Report

Report the worktree path, the tmux window name, and the branch name. Report the
base ref when you used one. Report the prompt that you passed to the new agent.

This message ends with the task or the task description. A `--` separator can
come after it. If the separator is there, the text after it gives additional
instructions from the user.

Task or task description (additional instructions after `--`):

$ARGUMENTS
