-- Indexes on foreign keys (Supabase performance advisor) — also speed up per-user RLS checks.
create index if not exists companies_owner_idx on public.companies (owner_id);
create index if not exists invoice_custom_fields_owner_idx on public.invoice_custom_fields (owner_id);
create index if not exists invoice_imports_owner_idx on public.invoice_imports (owner_id);
create index if not exists invoice_imports_invoice_idx on public.invoice_imports (invoice_id);
create index if not exists invoice_items_owner_idx on public.invoice_items (owner_id);
create index if not exists invoices_client_idx on public.invoices (client_id);
create index if not exists invoices_cloned_from_idx on public.invoices (cloned_from);
create index if not exists invoices_company_idx on public.invoices (company_id);
