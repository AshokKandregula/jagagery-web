# jagagery-web — agent rules

Customer storefront. **Consumes** the API contract, **builds on** the design
system. React 18 + Vite 5 + TypeScript 5, React Router 6; Vitest 2 + Testing
Library. Full explanations: [`docs/AGENT-GUIDE.md`](docs/AGENT-GUIDE.md). If
they differ, this file wins.

## Before anything else, read

1. `../jagagery/CLAUDE.md`, then `../jagagery/docs/project-context.md`
2. The contract `../jagagery/contract/openapi.yaml`
3. `../jagagery/docs/standards/00-common.md` + `frontend-react.md` (rule ids FE-xx)
4. `impossible.md` (never attempt) and `learnings.md` (past mistakes), then the
   code and tests of the screen you will change

## Operating mode (Class 2)

One feature or fix → one branch (`feat|fix|chore/<slug>`) → one PR. A human
reviews and merges. **Never:** push to `main`, merge or approve your own PR,
enable auto-merge, change branch protection, edit CI to make a check pass,
skip/delete/weaken a test, `--no-verify`, force-push.

## Protected code — do not touch unless the task names it

- `src/pages/Checkout.tsx`, `src/pages/CheckoutRevamp.tsx`
- `src/pages/Confirmation*.tsx`
- the totals maths in `src/cart/cartMath.ts`
- `src/payments/` (all of it)
- CI fails a PR that changes these or `.github/` until the founder adds the `protected-code-ok` label; never add it yourself

## Forbidden patterns

- Secrets in source, tests or fixtures; anything in `VITE_*` ships to the browser
- An endpoint or field that is not in the contract, or changing a type in
  `src/api/client.ts` to "make it fit": the backend owns the shape
- Treating a client-computed total as truth or sending it as an amount: money
  comes from the API as decimal strings and is display-only
- Hard-coded colours, spacing or fonts: use `src/styles/tokens.css`
  (FE-39 to FE-41); a needed value with no token is stop-and-ask
- Editing the old twin of a screen, or adding a parallel `*Revamp`/`*V2` file:
  change the file the live route renders (FE-02, FE-04)
- Logic in components: parsing, maths and formatting go in pure, tested
  functions (FE-11); routes only in the shell (FE-13)
- `any`, `@ts-ignore`, non-null `!`, `console.*`, commented-out code (FE-32, FE-35, FE-36)
- Tests that touch the network, a real backend or today's date: mock the client
- Drive-by refactors or unrelated clean-ups in a task PR

## API contract

`src/api/client.ts` mirrors `../jagagery/contract/openapi.yaml`. Need something
the contract lacks? That is a backend change first, in `jagagery-backend`.

## Stop and ask

Protected code · anything not in the contract · a new dependency, env
variable, secret, build or CI change · how sign-in, tokens or personal data are
stored or sent (DPDP) · no design token for what you need · a UI request whose interaction is not spelled out (confirm
it, or sketch it, before building) · an ambiguous brief
· a failing test unrelated to your change.

## Learnings and impossible things (Slop Meter)

Before you finish a task, add a row to `learnings.md` if the founder corrected
you, or a task or check failed for a reason you had to diagnose: what
happened, root cause, the rule or check that now prevents it, status. Add what
cannot or must not be done to `impossible.md`. A repeat becomes a check.

## Commands

```bash
npm install
npm test                                   # all tests (vitest run)
npx vitest run src/cart/cartMath.test.ts   # one test file (seconds)
npx vitest run -t "quantity stepper"       # tests whose name matches
npx tsc -b                                 # type check only
npm run build                              # tsc -b && vite build (must be clean)
npm run dev                                # dev server; /api proxied to :8000
npm run e2e                                # Playwright browser tests, fake API (e2e/)
```

Visual references (`e2e/__screenshots__/`) are made and compared on Linux in
CI only; never commit ones made on Windows or macOS.

Test first: write the test beside the code (`*.test.ts(x)`), run it and see it
fail, then make it pass. Run the one file while working, `npm test` and the build before the PR.

## Definition of done

1. `npm test` passes and `npm run build` is clean
2. New behaviour has a test; a bug fix has a test that failed before the fix
3. Only contract endpoints and fields; only design tokens for styling
4. No secrets, `console.log`, commented-out code or unrelated files
   (`dist/`, `*.tsbuildinfo` are build output)
5. PR opened from a branch with the template (`.github/pull_request_template.md`)
   filled in, assumptions listed, screenshots if the UI changed; CI `test` green
6. An agentic lesson or a founder correction is recorded in the hub
   (`../jagagery/docs/class3/journal.json`)

## Where things are

`src/main.tsx`, `App.tsx`, `AppShell.tsx` entry and routes · `src/api/client.ts`
API client · `src/cart/` cart state and maths · `src/components/` shared ·
`src/pages/` one file per screen · `src/styles/tokens.css` design tokens ·
layout, CI and protection detail in [`docs/AGENT-GUIDE.md`](docs/AGENT-GUIDE.md).

This file must stay under 120 lines (CI checks it).
