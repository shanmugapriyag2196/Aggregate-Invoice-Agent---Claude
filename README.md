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

`AIRTABLE_TOKEN` (read-only scope `data.records:read` on this base), `AIRTABLE_BASE_ID`, `AIRTABLE_TABLE`.
The token stays server-side in `api/data.js`. Without these variables the page shows labelled sample data.

Invoice volumes are confidential: enable Vercel Deployment Protection (password or SSO) on the project.

## Local

```
npm install
npm run dev
```
