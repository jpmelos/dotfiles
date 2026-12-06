---
description: Implement a task in a new worktree. Usage: task or task description [-- additional instructions]
---

Start a new agent in a new worktree. The new agent implements the task at the
end of this message.

Do not implement the task yourself. Do not study the task. The new agent does
the work.

## 1. Read the arguments

This message ends with the arguments of the command. The arguments hold the
task. A `--` separator can come after the task. If the separator is there, the
text before it is the task, and the text after it holds additional instructions
from the user.

If the task is empty, stop. Ask the user which task to implement. Ask directly
in the chat. Do not use a tool to ask.

The task can be any of these items:

- An item in an issue tracker.
- A path to a file that describes a task.
- Any other reference that describes a task.
- A description of a task written directly in the arguments.

Read the task at its source. Do not guess its content. When the task is a
description written directly in the arguments, the arguments are the source.

## 2. Decide what the new agent needs

Pass as little information as possible. The new agent reads the tracker and the
code by itself.

Ideally, the prompt is one line: `Implement <task>.` Name the task by its
canonical reference. Example prompts:

- `Implement COMMS-2718.`
- `Implement https://github.com/org/repo/issues/123.`

When the user writes the task description directly in the arguments, put the
description in the prompt. Keep the words of the user. Example prompt:

- `Implement this task: <description text>.`

If the task is incomplete, let the new agent do all the research, ask the
questions, etc. Do not put the steps of the work in the prompt. The new agent
plans the work.

You only pass additional information to the new agent if the user asked for it
in the additional instructions.

## 3. Resolve the additional instructions

Additional instructions can be for you or for the new agent.

- An instruction about the base branch is for you. Use it in section 5.
- Pass every other instruction to the new agent unchanged. Drop an instruction
  that contradicts the task.

## 4. Choose a branch name

Choose one branch name for the worktree. Follow the branch naming rule in the
global instructions.

## 5. Start the new agent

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

## 6. Report

Report the worktree path, the tmux window name, and the branch name. Report the
base ref when you used one. Report the prompt that you passed to the new agent.

This message ends with the task or the task description. A `--` separator can
come after it. If the separator is there, the text after it gives additional
instructions from the user.

Task or task description (additional instructions after `--`):

$ARGUMENTS
