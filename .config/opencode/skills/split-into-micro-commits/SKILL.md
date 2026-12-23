---
name: Split into micro-commits
description: Split a large body of work into smaller pieces, including micro-commits and pull requests.
---

Use this skill to split a large body of work into small modular self-contained
pieces. The pieces can be micro-commits, pull request groups, tickets, or other
units. Identify logical units, dependencies, and a chronological order. Each
piece must hold one idea, build on prior pieces, and leave its result coherent.

When the user asks to split the current uncommitted changes into commits,
complete the steps below. Do not edit files in the work tree. Create commits
from work that already exists in the work tree.

You can build intermediate file versions only in the staging area. These
versions can hold content that never existed in the work tree. Keep the work
tree files untouched. The last commit must match the work tree exactly.

If there is no uncommitted work, do nothing.

## 1. Study the change

Read affected files and related context. Think very hard.

Identify logical units in the change. Note how units depend on each other.

## 2. Plan micro-commits

Group the change into small modular self-contained units. Apply these rules:

- Each micro-commit holds one idea.
- Each micro-commit builds on prior micro-commits.
- Each micro-commit leaves the tree in a coherent state.
- The full sequence tells the story of the change in chronological order.
- Early micro-commits lay the foundation.
- Later micro-commits add behavior and polish.
- Tests and docs form later micro-commits when they exist.

Write one commit message per micro-commit. Apply these rules:

- Use imperative mood for the title.
- Describe what the micro-commit does and why it matters.

When the user asks only for a commit subject line, apply the commit message
rules to one subject line and return it.

Group micro-commits into PRs. Apply these rules:

- Put micro-commits that must deploy together in one PR group.
- Micro-commits that can deploy alone do not need separate PR groups. If they
  serve the same larger goal, put them in one PR group.
- Use separate PR groups for unrelated goals, or when separate deployment is
  objectively better. Also use them when one part must reach production before
  another part.
- List each PR group with its micro-commits in plan order.
- When the plan holds more than one PR group, list one new branch name for each
  PR group.

Write one PR title and one PR description for each PR group.

All micro-commits in one PR deploy together. The micro-commits in separate PRs
deploy at different times. The separate PRs reach production with days of
difference. No time guarantee exists across separate PRs.

Order micro-commits from foundation to finish:

- Include the PR groups in the plan.
- Include PR titles and PR descriptions in the plan.
- Present the plan in the chat with the title, the scope, and the explanation
  for each micro-commit.
- Present each PR title and each PR description with micro-commits for
  approval.
- Ask the user for approval before you continue to section 3.
- If the user requests changes, revise the plan.
- Present the revised plan in the chat.
- Continue only after the user approves the plan.
- Do not start section 3 without approval.

## 3. Create micro-commits and branches

Create the micro-commits.

After the micro-commits, create branches. Apply these rules:

- If the plan holds one PR group, create no branch.
- If the plan holds more than one PR group, create one branch at the tip of
  each PR group.

If the staging area is empty or a commit fails, stop. Report the state in the
chat. Do not continue with later micro-commits. If a branch creation fails,
stop. Report the state in the chat.

## 4. Verify and report

Confirm that no planned change remains uncommitted.

Review the Git history for the new commits to confirm the story order.

Present the ordered list of new micro-commits with titles and new branches.
Describe what the user can now do with the new history. For each PR group,
present one PR title and one PR description.
