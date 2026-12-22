# impossible.md — jagagery-web

Things an agent **cannot do** here, or **must never attempt**. Read this before
starting a task. When you hit a new one, add it here and log the event in
[`learnings.md`](learnings.md).

## Tests

- Tests never call the network or a running backend: mock `src/api/client.ts`;
  browser tests answer every `/api/` call from `e2e/fakeApi.ts`.
- Visual references are never made on Windows or macOS; only in the Linux CI image.
- Never skip or loosen a test to get green.

## Code

- Checkout, confirmation and cart totals are protected unless the task names them.
- No new dependency without the founder's decision (`@playwright/test` is approved, for `e2e/` only).

## Windows shell traps

- In Git Bash call `npm.cmd` / `npx.cmd`; plain `npm` is not found.
- `npx` with a quoted argument (`-t "two words"`) breaks in Git Bash: run it from PowerShell.
- `grep -P` is not supported here; use `grep -E` or the search tool.

## Protected code

- Never add the `protected-code-ok` label to a pull request, and never take a path out of `.github/protected-paths`: only the founder approves protected code. CI (`.github/protected_paths.py`) fails a PR that changes protected code or anything in `.github/` until the founder adds that label.
