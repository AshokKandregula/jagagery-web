# learnings.md — jagagery-web (Slop Meter)

Every time **the founder corrects an agent**, or **a task or check fails for a
reason that had to be diagnosed**, add one row below before finishing the task.
The goal is that each row ends as an automatic check, so it never happens again.

- **Type:** `correction` (the founder had to correct, redo or reject work) or
  `failure` (a task, check or run failed and needed a diagnosis).
- **Status:** `check` = an automatic check now catches it · `rule` = written in
  `CLAUDE.md` or `impossible.md`, not checked automatically yet · `open` =
  nothing prevents it yet.
- Newest last. Never delete a row; update its status when a check lands.
- Something that cannot or must not be done goes in [`impossible.md`](impossible.md).

## Slop Meter

| Week (from Monday) | Corrections | Failures | Now `check` |
|--------------------|-------------|----------|-------------|
| 2026-12-07 | 1 | 1 | 0 |
| 2026-12-14 | 0 | 1 | 0 |
| 2026-12-21 | 0 | 2 | 0 |

## Log

| Date | Type | What happened | Root cause | Prevention | Status | Ref |
|------|------|---------------|------------|------------|--------|-----|
| 2026-12-09 | correction | Founder: "not like that — quantity + and − buttons": the first fix changed the Add-to-bag label to "N in bag" | A UI request was built from one reading without confirming the interaction | Stop-and-ask in `CLAUDE.md`: a UI request whose interaction is not spelled out is confirmed first; visual targets planned (C3-12) | rule | [web#6](https://github.com/AshokKandregula/jagagery-web/pull/6) |
| 2026-12-09 | failure | First fix's tests were written with the code and never seen failing; one expected ₹180 instead of ₹360 | The red step of test-first was skipped | `CLAUDE.md`: run the new test and see it fail before writing the fix | rule | [web#6](https://github.com/AshokKandregula/jagagery-web/pull/6) |
| 2026-12-14 | failure | `npx vitest run -t "quantity stepper"` failed in Git Bash with "'C:\Program' is not recognized" | `npx.cmd` mangles quoted arguments when called from Git Bash on Windows | `impossible.md`: run quoted npx commands from PowerShell | rule | — |
| 2026-12-21 | failure | First Playwright run: the confirmation row `Classic Jaggery Block × 2` was "not found" | `getByText(…, { exact: true })` compares the whole element text, and that span also holds a `<small>` sub-line (`500g · lot`) | `summaryRow` in `e2e/journey.ts` takes a RegExp for rows with a sub-line; read `error-context.md` (the page snapshot) first when a locator finds nothing | open | — |
| 2026-12-22 | failure | All 14 tests in `e2e/visual.spec.ts` failed in a cloud session, on a change that touches no styling | Not caused by the change: probably another Chromium build or fonts than the CI image [TO CONFIRM]; `origin/main` fails there with the same pixel counts | In the cloud, compare a visual failure with a run of `origin/main` before blaming the change; GitHub's `e2e` check is the judge | open | web#15 |
