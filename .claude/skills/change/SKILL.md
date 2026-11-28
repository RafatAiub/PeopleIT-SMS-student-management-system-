---
name: change
description: Make a small change or bug fix fast and cheaply. Covers text, labels, Bangla, colours, layout, one field, one button, or a small bug. Use when the owner asks for a quick tweak or a fix that touches one or two layers.
argument-hint: "<page or feature> — <what to change>"
---

# Quick change

Request: $ARGUMENTS

Aim to finish in a few minutes with few tokens. Use no agents, no worktree and no workflow.

1. **Find it without scanning.**
   - Open `docs/CODEMAP.md` and read only the relevant feature block, or the "Common changes" table at the end.
   - If that doesn't settle it, Grep one specific folder (`frontend/src/pages/<area>` or `backend/src/modules/<module>`). Never Grep or Glob the whole repo, because `node_modules` makes it time out.
2. **Read only the lines you need** (use offset and limit on big files).
3. **Edit the code.** Follow these rules:
   - English text goes inline, Bangla in `frontend/src/i18n/bn*.ts`, and both must be added.
   - Use theme tokens from `frontend/src/styles/theme.css`, not hard-coded colours. Brand orange `#f57722` never carries white text; buttons use `#c2550a`.
   - Every backend query stays scoped by `institutionId`.
4. **Check it.** Run `npx tsc --noEmit` only in the workspace you touched. If the change touches backend logic that has a test file, run just that file. See the "One test" command in CLAUDE.md, which uses a local test database, never `backend/.env`.
5. **Stop and switch to the `feature` skill** if the change needs a schema change, a new permission, a new module switch, or money logic.
6. **Finish:**
   1. Add one plain-English line under `## Unreleased` in `CHANGELOG.md`.
   2. Commit locally with a `fix:` or `feat:` message. Never push.
   3. Reply in 2–4 lines: what changed, where to see it (the URL), and anything the owner should check.
