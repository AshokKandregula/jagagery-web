# jagagery-web — agent context

**Role:** Customer storefront. **Consumes** the API contract. **Builds against** the design system.
**Stack:** React 18 + Vite 5 + TypeScript 5, React Router 6. Tests: Vitest 2 + Testing Library (jsdom).

> Project-wide rules, the API contract (`../jagagery/contract/openapi.yaml`) and
> the design system (`../jagagery/docs/design/`) live in the **hub**
> (`../jagagery/CLAUDE.md` → `docs/project-context.md`). Read that first.

## Operating mode: Class 2

You are handed **one independent feature or fix** and work on your own from
brief to finished pull request. A human does not watch the steps — they review
the PR. So the PR must stand on its own: tested, green, scoped, and honest about
what was assumed.

- You **may**: create a branch, edit code and tests, commit, push the branch,
  open and update the PR.
- You **may not**: push to `main`, merge or approve your own PR, enable
  auto-merge, bypass or change branch protection, edit CI to make a check pass,
  skip/delete/weaken a failing test, or use `--no-verify` / force-push to `main`.
- Human review is the gate. GitHub enforces green CI; a human reads the PR and
  merges it. You never merge, even when every check is green.

## Golden rules

1. **Never touch checkout or payment code** unless the task explicitly says so:
   `src/pages/Checkout.tsx`, `src/pages/CheckoutRevamp.tsx`,
   `src/pages/Confirmation*.tsx`, and the totals maths in `src/cart/cartMath.ts`.
2. **No secrets in the repo.** No keys, tokens or real credentials in source,
   tests or fixtures. Anything in a `VITE_*` variable ships to the browser —
   it is public by definition.
3. **The contract is the source of truth.** `src/api/client.ts` mirrors
   `../jagagery/contract/openapi.yaml`. Never guess an endpoint or a field, and
   never change a type here to "make it fit" — the backend owns the shape.
4. **Money is display-only here.** Prices and totals come from the API as
   decimal strings (₹, 2 dp). Show them; never treat a client-computed total as
   the truth — the server recomputes every amount at checkout. Totals worked out
   on the client are a preview only and are never sent to the API as amounts.
5. **UI comes from the design system.** Use the tokens in
   `src/styles/tokens.css`; no hard-coded colours, spacing or fonts.

## Workflow for every task

1. **Read first.** Hub context (`../jagagery/docs/project-context.md`), the
   contract (`../jagagery/contract/openapi.yaml`), this file, and the code +
   tests of the area you will change.
2. **Branch** from up-to-date `main`: `feat/<slug>`, `fix/<slug>` or
   `chore/<slug>`. One task = one branch = one PR.
3. **Test first.** Write or extend the failing test next to the code (`*.test.ts` / `*.test.tsx`), then
   implement until it passes (red → green → refactor). Tests must not depend on
   today's date, the network, or a running backend — mock the API client.
4. **Thin vertical slice.** One small user-visible behaviour end to end. No
   drive-by refactors or unrelated clean-ups.
5. **Backend first.** If the API does not offer what you need, do not invent
   it here — the change starts in `jagagery-backend` (see "Stop and ask").
6. **Verify locally** — everything in "Definition of done".
7. **Open the PR** using the template below, then check CI. If the check fails,
   fix the cause and push again; never leave a red PR as "done".

## Stop and ask (do not guess)

Stop, and put the question in the PR description or ask the human, when:

- the task needs a change in protected code (checkout, confirmation, cart totals);
- the task needs an endpoint, field or behaviour that is **not in the contract**
  — that is a backend change first;
- it needs a new dependency, a new env variable/secret, or a build/CI change;
- it changes how sign-in, tokens or personal data are stored or sent (DPDP);
- the design system has no token/component for what the task needs;
- the brief is ambiguous enough that two reasonable readings give different code;
- an existing test fails for a reason unrelated to your change.

## Layout

```
index.html · vite.config.ts · tsconfig.json · package.json
src/
  main.tsx · App.tsx · AppShell.tsx     entry, routes, shell
  api/client.ts                         typed API client (mirrors the contract)
  cart/CartContext.tsx                  cart state
  cart/cartMath.ts                      pure cart maths            ← protected
  components/                           shared components
  pages/                                one file per screen (+ `*Revamp.tsx` variants)
  pages/Checkout*.tsx · Confirmation*   checkout flow              ← protected
  styles/tokens.css                     design-system tokens
  test-setup.ts                         Vitest setup
```

- Tests sit beside the code they cover (`client.test.ts`, `cartMath.test.ts`,
  `pages/*.test.tsx`).
- Keep logic out of components: pure functions are unit-tested separately from
  UI. `CartContext` holds state; components render.
- React/TS conventions; small components; clear names; comments explain *why*.

## Build & test

```bash
npm install
npm test          # vitest run — must pass
npm run build     # tsc -b && vite build — must be clean (this is the type check)
npm run dev       # local dev server; Vite proxies /api → :8000
```

## Definition of done

1. `npm test` passes.
2. `npm run build` is clean (no TypeScript errors).
3. New behaviour has a test; a bug fix has a test that failed before the fix.
4. Only contract endpoints/fields are used; only design tokens for styling.
5. No secrets, no `console.log`, no commented-out code, no unrelated files
   (`dist/` and `*.tsbuildinfo` are build output — do not commit changes to them).
6. Work is on a branch and opened as a **pull request with assumptions noted**.
   Never push to `main`.
7. The `test` CI check is green on the PR.

## Pull request template

```
## What
<the behaviour that changed, in 1–3 bullets>

## Why
<the task / issue this delivers>

## How verified
- npm test              → <result>
- npm run build         → <result>

## Assumptions
<every decision you made that the brief did not spell out>

## Contract
<"uses existing endpoints only" | which endpoints/fields, and the backend PR they depend on>

## Screens touched
<pages/screens changed; screenshots if the UI changed>

## Not done / follow-ups
<anything left out, or "none">
```

## CI and branch protection

`.github/workflows/ci.yml` runs on every PR and on push to `main`:

| Check | What it runs |
|-------|--------------|
| `test` | `npm ci` → `npm test` → `npm run build` (Node 20) |

`main` is protected: PR required, `test` required with the branch up to date,
conversations resolved, no bypass (admins included), no force pushes. GitHub
does not enforce an approval (one account cannot approve its own PRs), so the
human review is the merge itself. Details and the readiness checklist are in
the hub: `../jagagery/docs/CLASS2-SETUP.md`.
