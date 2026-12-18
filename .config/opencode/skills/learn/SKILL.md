---
name: Learn
description: Learn new skills, commands, and directives and keep the OpenCode configuration orthogonal.
---

Use this skill to learn a new skill, command, or directive and add it to the
OpenCode configuration.

## 1. Read the current configuration

Read the new behavior from the conversation or from the source that the user
names. Do not guess its content.

Then read the current configuration in full:

- `.config/opencode/AGENTS.md`.
- Every skill file under `.config/opencode/skills/`
  (`.config/opencode/skills/<id>/SKILL.md`).
- Every command file under `.config/opencode/commands/`.

## 2. Choose the correct location

Use the first matching kind below.

- A rule, preference, or constraint that applies to every task belongs in
  `.config/opencode/AGENTS.md`.
- A workflow that the agent invokes by name belongs in a skill file at
  `.config/opencode/skills/<id>/SKILL.md`.
- A slash command or prompt shortcut belongs in
  `.config/opencode/commands/<name>.md`.
- When a command invokes a skill, keep the command as a thin entry point. Put
  the procedure in the skill.

## 3. Keep the configuration orthogonal

Merge the new behavior into the files from section 2. Apply each rule below.

- Keep each rule in one place. Do not repeat a rule in two files.
- Move a rule to a better location when one exists. Do not copy it.
- Put general rules in `.config/opencode/AGENTS.md`.
- Put workflow rules in the skill for that workflow.
- Put only the trigger in a command.
- Allow a small amount of repetition only when it keeps the file structure
  clear. Never duplicate a complete procedure.
- Change an existing rule in place. Do not append a rule that contradicts it.
- If two rules conflict and the new behavior does not resolve the conflict, ask
  the user in the chat which behavior to keep.

## 4. Update and report

Edit the correct files. Match the surrounding headings, lists, frontmatter, and
tone.

Report in the chat what the user can now do.
