---
name: Review code
description: Review changes, pull requests, branches, git refs, or files.
---

Review the target given by the user.

## Kind of review

Find the kind of review first. Use the first rule that matches the target.

1. If the target is empty, review the uncommitted changes.
2. If the target is a PR URL, a PR number, or a request for a PR, review the
   PR. For example: `https://github.com/org/repo/pull/123`, `123`, `#123`, or
   `PR my-branch`.
3. If the target is a list of paths to files, review the files.
4. If the target is a git ref, review the changes since the ref. A git ref is a
   branch, a tag, a commit, or an expression such as `HEAD~3`. The word "since"
   can come before the ref. `since <ref>` means since but not including that
   ref. If the target is only the word "since", use the default branch as the
   ref. To check that a ref exists, run `git rev-list --max-count=1 <ref>`.
5. If the target is a description in plain words, convert it to one of the
   kinds above. For example, "the last two commits" are the changes since
   `HEAD~2`.

If no rule matches the target, ask the user what to review. Stop there.

## Uncommitted changes

Obtain the changes first.

- Run `git diff`. Keep the output.
- Run `git diff --cached`. Keep the output.
- Review both outputs together as one change.
- If both outputs are empty, state that there is nothing to review. Stop there.

## Changes since a ref

If the ref is the default branch, find the default branch first. The default
branch is the result of `git main-branch`.

- Run `git main-branch`. If the output names a branch, use it as the default
  branch.
- If that command fails or the output is empty, run `git branch --list` and
  guess the default from the names. Prefer `main` over `master`, and `master`
  over the rest. Names such as `dev` are also common defaults.

Obtain the changes next.

- Run `git diff <ref>...` for the ref in effect. Review that diff.
- Also run `git log <ref>... --oneline` for commit context.
- If both outputs are empty, state that there is nothing to review. Stop there.

## PR

The PR reference can be one of many things. Act accordingly:

- The branch name. Find the PR for this branch in the remote server (GitHub,
  GitLab, etc).
- The PR URL.
- The PR number.

Before you review it, fetch the PR diff and metadata from the remote.

Do not report that the PR is outdated. Do not report that the description is
outdated. Assume that the author will update the branch with the latest changes
from the target branch. Assume that the author will use your title and
description. Do not mention this assumption.

## Files

Obtain the files first. Before you review the files, read each listed file.

## Review memory

This section applies to all review kinds.

A review is a task. Keep review memory under the project memory rules.

A review job can span several days.

Uncommitted changes belong to the current branch.

Check prior decisions at the start.

- List files in `jpenv-scratch/ai-memory/tasks` from the repository root.
- Select files with names that match the review target.
- For branch reviews, ref reviews, and PR reviews, use the ticket, the issue,
  the PR number, or the subject.
- For uncommitted changes, use the current branch name.
- For file reviews, use file names.
- Include files with dates near today.
- Read each selected file.
- Apply prior decisions in the current review.
- Do not mention an issue again after the user replies with `ack`, unless new
  information appears that can change a prior decision.
- If you have confidence that a prior decision is wrong, push back against it.
- When a different choice helps the project, push back.
- Do not keep a bad decision because a prior review made it.

Save decisions at the end.

- Record explicit user choices such as fix, ignore, or document in the PR
  description.
- Record each `ack` reply for an issue in the Issues section or the Unrelated
  issues section. State that the user is aware of the issue and that the issue
  does not need another mention.
- Record facts about the code, the intent, and the scope that affect future
  reviews.

## Review

Present the review in this exact order:

1. Overview
2. PR title and description
3. Inherited decisions
4. Issues
5. Unrelated issues

Omit PR title and description in a review of files. Include all other sections
in every review.

### Overview

Provide a detailed explanation of what the changes do. If you can determine why
the changes are useful, explain that too. In a review of files, explain the
contents of the files and why the files are needed. Read any files that you
need for the review. Think very hard.

If you know that the change, or the work on the files, corresponds to an issue
or a PR in a tracker (GitHub, Linear, etc), read the issue or PR. Also read the
project, the milestones, the parent and related issues and PRs, linked
documents, and any other artifacts attached to it. Use them to understand the
larger context in which the work happens, and review against that context. Look
for the tracker reference in the branch name, the commit messages, and the PR
title and description.

Determine the main objective of the implementation work. An issue in the
project issue tracker defines the main objective. Read that issue when one
exists. If no issue defines it, deduce the main objective from the work you can
currently see.

Review checklist:

- The change or the files are good and bug-free.
- Code is simple and readable.
- Functions and variables are well-named.
- Proper error handling.
- No exposed secrets or API keys.
- Input is validated and sanitized.
- Good test coverage. (Tests can be in other files.)
- Good performance characteristics.

If you fix a problem from the review, always report the fix. If the fix changes
the PR description, present an updated PR description.

If a problem you find is already scheduled to be fixed by future work in the
tracker (a follow-up issue, a later milestone, a later step in the project),
still report it, but tag it as such. Add "\[Scheduled: <reference>\]" after the
item number and before the em-dash, where <reference> identifies the issue or
milestone that covers the fix.

If a problem you find existed before the current change and was not introduced
by it, still report it, but tag it as such. Add "[Pre-existent]" after the item
number and before the em-dash. Both tags can apply to the same item. Do not use
this tag in a review of files.

For code reviews and uncommitted-change reviews, the "[Pre-existent]" tag is
for things and problems that existed before the uncommitted changes existed. If
a problem exists because of the uncommitted changes, it is not pre-existent,
even if it existed before the review was requested.

### PR title and description

Except in a review of files, provide your own version of a PR title and a PR
description.

### Inherited decisions

Report inherited decisions in the review.

- List each decision inherited from a prior review file.
- State the source file name for each inherited decision.
- If the old decision still applies, state why it still applies.
- If the old decision is wrong, state why and do not follow it.
- List each issue that the user acknowledged with `ack` in either the Issues
  section or the Unrelated issues section. State that the user is aware of the
  issue and that it does not need another mention, unless new information
  appears that can change a prior decision.

### Issues and Unrelated issues

Present all findings as review requests. Output comments for the change author.
Do not post comments to a forge. Emit each comment as raw Markdown ready to
copy. The user will paste each comment to the right location in the PR.

Present an Issues section first, then an Unrelated issues section immediately
after it. Each section holds the same three priority groups:

- Critical issues (must fix).
- Warnings (fix when possible).
- Suggestions (improvements to consider).

The Issues section holds only findings that relate directly to the main
objective of the implementation work. For every issue in the Issues section,
explain how the issue gets directly in the way of the main objective. A finding
relates directly to the main objective when it concerns the main objective or
when it blocks progress toward it. For example, a pre-existing race,
performance problem, security problem, authentication problem, or
access-enforcement problem belongs in the Issues section only when it relates
directly to the main objective. Outdated documentation belongs in the Issues
section only when it covers the main objective or its implementation.

The Unrelated issues section holds all other findings. Put all unrelated
findings in the Unrelated issues section instead of omitting them. Do not put a
finding in the Issues section when the finding does not relate directly to the
main objective.

Always include all three priority groups in both sections:

- In the Issues section, number the items C1..Cn, W1..Wn, and S1..Sn.
- In the Unrelated issues section, number the items UC1..UCn, UW1..UWn, and
  US1..USn.

Start each group with a heading that holds only the item count and the class
name. Use the singular for one item and the plural for more than one. For
example:

- `1 Critical Issue`
- `2 Warnings`
- `4 Suggestions`
- `1 Unrelated Critical Issue`
- `2 Unrelated Warnings`
- `4 Unrelated Suggestions`

If a group has no findings, use `0` in the heading and state that explicitly.
For example: `0 Critical Issues. There are no critical findings.` For an
unrelated group, use the same form, for example:
`0 Unrelated Critical Issues. There are no unrelated critical findings.`

The same tags apply in both sections. A finding that an existing issue in the
tracker covers gets the `[Scheduled: <reference>]` tag.

Every item must follow this format:

1. Write the class tag and the item number, any tags if they exist for this
   item, then an em-dash, then the exact location on the same line. Each of
   these lines must be marked as a header, so they are highlighted in the chat
   interface. Examples (without the header markings):
   - `W2 [Pre-existent] — src/main.rs:231-233`
   - `S1 [Scheduled: https://www.github.com/orgname/repo/issues/123] — src/main.rs:123-234`
   - `S2 — PR description`
   - `UC1 [Pre-existent] — src/main.rs:231-233`
   - `UW2 [Scheduled: https://www.github.com/orgname/repo/issues/123] — src/main.rs:123-234`
   - `US1 — PR description`
2. Write one blank line, then the description. Each item must be enclosed in
   Markdown markings with four backticks, so that enclosed fenced code with
   three backticks works as expected

Name the file path and the line or line range where the comment belongs. For
example, use `src/main.rs:45` or `src/lib.rs:23-56`. If the problem is not in
the code (for example, the problem is in the PR description), mention it.

Write the description in plain prose for a human reader. Focus on behavior and
functionality. State what is wrong, what correct behavior looks like, and why
it matters. Where relevant, mention architecture, safety, performance, and
security concerns. Unless a term clarifies the change, avoid function names,
variable names, layer names, and database terms.

Keep each comment concise and complete in isolation. Use a few paragraphs.
Where possible, explain the problem first, then propose a solution.

Where it helps, include code. Add complete code when reasonable, or partial
snippets for inspiration.

## Constraints and target

The target can be empty.
