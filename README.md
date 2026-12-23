# Verified Anakapalli Jaggery — Customer Web

React + TypeScript + Vite storefront. Talks to the Django API (`jagagery-backend`).

## Run it
```bash
npm install
npm run dev          # http://localhost:5173  (proxies /api -> http://localhost:8000)
```
The backend must be running (`python manage.py runserver`) with published products for
the catalog to appear.

## Settings
Read when the site is built, and public: everything in a `VITE_*` setting ships to the browser.

| Setting | What it does |
|---|---|
| `VITE_FSSAI_LICENCE` | The shop's 14-digit FSSAI licence number, shown in the top bar and the footer. Not set: no page mentions a licence. |

Set it in the environment of the build, for example in PowerShell:
```powershell
$env:VITE_FSSAI_LICENCE = '<your licence number>'; npm run build
```

## What's built (foundation)
- Design tokens (`src/styles/tokens.css`) — provenance-led aesthetic.
- Typed API client (`src/api/client.ts`) mirroring the OpenAPI contract.
- **Home** (`/`) — provenance hero + live "this batch" product row from the API.
- **Listing** (`/shop`) — filter-by-form chips wired to `?form=` on the API.

## Remaining (per design system)
Product detail (tabs + traceability), Bag, 3-step Checkout, OTP sign-in + DPDP consent,
order confirmation (Certificate of Origin), order tracking, cart state, and payments.
