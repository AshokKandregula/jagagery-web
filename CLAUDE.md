# jagagery-web — agent context

**Role:** Customer storefront. **Consumes** the API contract. **Builds against** the design system.
**Stack:** React 18 + Vite + TypeScript. Tests: Vitest + Testing Library.

> Project-wide rules, the API contract (`../jagagery/contract/openapi.yaml`) and
> the design system (`../jagagery/docs/design/`) live in the **hub**
> (`../jagagery/CLAUDE.md`). Read that first.

## Build & test

```bash
npm install
npm test          # vitest run — must pass
npm run build     # tsc -b && vite build — must be clean
npm run dev       # local dev server
```

- **Nothing is "done" without `npm test` green and `npm run build` clean.**

## Conventions

- Build the API client against `contract/openapi.yaml` — never guess endpoints or shapes.
- Keep logic out of components: pure functions (see `src/cart/cartMath.ts`) are unit-tested
  separately from UI. `CartContext` holds state; components render.
- UI is assembled from design-system tokens (`src/styles/tokens.css`) — not freehand.
- React/TS conventions; small components; clear names.

## Done = PR

Branch → implement + tests → `npm test` green + build clean → PR → green CI → review → merge.
Never push to `main`.
