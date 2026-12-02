# Invoice Builder

A Next.js + Supabase invoice app: a dashboard with search and date filters, an invoice editor modeled on freeinvoicebuilder.com, PDF download, and import from any other invoicing system.

## Features

- **Dashboard:** every invoice with search (number, client name, client email, your company), date filter (This month, Last month, Last 30 days, This quarter, This year, or a custom range) and status (Draft, Sent, Overdue, Paid). Totals for billed, outstanding and paid, kept separate for each currency. Row actions: download PDF, duplicate, delete.
- **Editor:** logo upload, number, dates and status. Company and client popups, plus a saved-client picker. Line items with tax and a description, each removable. Custom fields with a display location (below sender, below recipient, below items, below summary). Description with a location. Payment details. Currency and summary.
- **PDF:** a text-based A4 PDF laid out like the sample Invoice 026 (`/api/invoices/:id/pdf`).
- **Import:** upload a PDF (or a PNG/JPG with Claude). The app reads the sender, client, items, dates and payment details. You review them, choose whether to keep the original number and dates, then save a copy or open it in the editor. The original file and the extracted data are stored in `invoice_imports`.
- **Guests:** **Continue as guest** gives full access straight away. Guests can save their account from the Account page and keep every invoice.
- **Data:** every user sees only their own rows (row level security). Saving runs in one database transaction (`save_invoice`), which also keeps your company profile and client list up to date.

## Setup

1. **Database:** in your Supabase "Invoices" project, open **SQL Editor** and run these two files in order:
   - `supabase/migrations/0001_schema.sql`: tables, security rules and the private `invoice-files` storage bucket
   - `supabase/migrations/0002_functions.sql`: the `save_invoice`, `duplicate_invoice` and `next_invoice_number` functions
   - `supabase/migrations/0003_fk_indexes.sql`: extra indexes

   With the Supabase CLI, `supabase link` then `supabase db push` does the same.
2. **Auth:** go to Supabase → Authentication → Providers and check that Email is enabled. For **Continue as guest**, also turn on **Allow anonymous sign-ins** (Authentication → Sign In / Providers). Guests get a real account with every feature and can add an email on the Account page to keep it. Supabase recommends turning on CAPTCHA if you allow guests on a public site. Under URL Configuration, add your site URL and `https://YOUR-SITE/auth/callback` to the redirect URLs.
3. **Environment:** copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the publishable key), from Supabase → Project Settings → API
   - The shorter names `SUPABASE_URL` and `SUPABASE_ANON_KEY` also work (for example in Vercel).
   - `SUPABASE_SECRET_KEY`, which is server-only and never sent to the browser. It lets **Continue as guest** create a private guest account when anonymous sign-ins are off, and lets guests save their account with an email and password.
   - `ANTHROPIC_API_KEY` (optional). With it, Claude reads imported invoices in any layout, including scans and images. Without it, PDFs with a text layer are read by the built-in parser.
4. **Run:**
   ```bash
   npm install
   npm run dev        # http://localhost:3000
   npm test           # parser + totals tests (tests/*.test.mts)
   npm run typecheck
   ```
5. **Deploy:** push to GitHub and import the project into Vercel. Add the same environment variables there.

## Project layout

```
supabase/migrations/      schema + functions
src/middleware.ts         keeps the session fresh and sends signed-out users to /login
src/app/login             sign in / create account
src/app/(app)/page.tsx    dashboard (search, date + status filters, stats, table)
src/app/(app)/invoices/   new, [id] editor, import, server actions (save/delete/duplicate)
src/app/api/import        file upload → Claude or the PDF text parser → invoice_imports
src/app/api/invoices/[id]/pdf   PDF download
src/components/editor     editor + popups (company, client, payment, custom field)
src/components/pdf        PDF layout (@react-pdf/renderer)
src/lib/import            PDF text reader, built-in parser, Claude reader
src/lib/invoice.ts        totals, formatting, defaults, import → draft mapping
```

## Notes

- Import uploads are limited to 4 MB to stay under serverless request limits.
- The PDF uses the built-in Helvetica font, which covers $, €, £ and Latin text. For ₹, ₨, Arabic or other scripts, register a font with `Font.register` in `src/components/pdf/InvoicePdf.tsx`.
- Logos are stored as PNGs in `invoice-files/<user-id>/logos/`. Imported originals go in `invoice-files/<user-id>/imports/`.
