---
name: status
description: Answer "where are we / what's next / what's left / what's pending" cheaply from the tracking docs, without scanning the code. Use whenever the owner asks about progress, the plan, or pending decisions.
---

# Project status (cheap)

1. Read `docs/STATUS.md`, plus the top of `CHANGELOG.md` (first ~30 lines).
2. Run `git log --oneline -8` and `git status --short | Select-Object -First 10`.
3. If anything there disagrees with STATUS.md (a merge it doesn't mention, a stale "In progress"), fix STATUS.md first and commit it as `docs: refresh status`.
4. Reply in at most 10 lines, in plain English:
   - **Done recently:** 2–3 items.
   - **Building now:** list it, or say none.
   - **Next up:** the top 3.
   - **Waiting on you:** the owner decisions, each one line.
   - **Not pushed:** whether Habib is ahead of GitHub (`git rev-list --count origin/Habib..Habib`).

Don't open source files for this.
