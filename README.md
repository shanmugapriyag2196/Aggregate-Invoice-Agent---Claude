# Aggregate Invoice Agent Dashboard

Value Global dashboard showing monthly and daily counts of:

- **Emails from Outlook** (invoice emails received)
- **Invoices loaded to QB** (QuickBooks)
- **Remain** (emails minus loaded, unless a `Remain` value is stored)

Stack: React (Vite) · Vercel (hosting + `/api/data` function) · Airtable (database) · GitHub.

## Airtable table

Table name `Invoice Daily Counts` (override with `AIRTABLE_TABLE`), one row per date:

| Field | Type |
|---|---|
| Date | Date |
| Emails | Number |
| LoadedToQB | Number |
| Remain | Number (optional; computed as Emails − LoadedToQB if empty) |

## Vercel environment variables

| Variable | Purpose |
|---|---|
| `AIRTABLE_TOKEN` | Personal access token with `data.records:read` and `data.records:write` on this base only |
| `AIRTABLE_BASE_ID` | Base ID (starts with `app`) |
| `AIRTABLE_TABLE` | Table name (default `Invoice Daily Counts`) |
| `ENTRY_PASSWORD` | Password required to add or edit counts |

The token stays server-side in `api/data.js`. Counts are entered in the dashboard form; saving an existing date replaces its three counts. There is no dummy data: with no entries the dashboard is empty.

Invoice volumes are confidential: enable Vercel Deployment Protection (password or SSO) on the project.

## Local

```
npm install
npm run dev   # UI only; the data API needs `vercel dev` with the variables above
```
