-- Invoice Builder — Supabase schema
-- Run in the "Invoices" project: Supabase dashboard → SQL Editor → paste → Run.
-- Every row belongs to the signed-in user (owner_id = auth.uid()), enforced by RLS.

create extension if not exists pg_trgm with schema extensions;

-- Your own company profiles (the "From" / sender side)
create table if not exists public.companies (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company_name  text not null,
  tax_id        text,
  first_name    text,
  last_name     text,
  address_line1 text,
  address_line2 text,
  postal_code   text,
  city          text,
  country       text,
  phone         text,
  email         text,
  website       text,
  logo_url      text,                -- Supabase Storage path or URL
  payment       jsonb not null default '{}'::jsonb,  -- bank, beneficiary, transferType, account, routing, swift, email, other
  is_default    boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Clients (the "To" / recipient side)
create table if not exists public.clients (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company_name   text not null,
  first_name     text,
  last_name      text,
  email          text,
  phone          text,
  address_line1  text,
  address_line2  text,
  postal_code    text,
  city           text,
  country        text,
  website        text,
  currency       text default 'USD' check (currency ~ '^[A-Z]{3}$'),
  additional_info text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists clients_owner_name_email_uq
  on public.clients (owner_id, lower(company_name), coalesce(lower(email), ''));

-- Invoices. sender/client are kept twice: a link to the reusable record, and a
-- snapshot of exactly what was printed, so later edits to a client don't change old invoices.
create table if not exists public.invoices (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  number           text not null,
  status           text not null default 'draft' check (status in ('draft','sent','paid','void')),
  issue_date       date not null default current_date,
  due_date         date,
  currency         text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  company_id       uuid references public.companies(id) on delete set null,
  client_id        uuid references public.clients(id) on delete set null,
  sender_snapshot  jsonb not null default '{}'::jsonb,
  client_snapshot  jsonb not null default '{}'::jsonb,
  logo_url         text,
  notes            text,
  notes_location   text not null default 'items' check (notes_location in ('sender','client','items','summary')),
  payment          jsonb not null default '{}'::jsonb,
  show_payment     boolean not null default false,
  subtotal         numeric(14,2) not null default 0,
  tax_total        numeric(14,2) not null default 0,
  total            numeric(14,2) not null default 0,
  source           text not null default 'manual' check (source in ('manual','import','duplicate')),
  cloned_from      uuid references public.invoices(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (owner_id, number)
);
create index if not exists invoices_owner_issue_idx on public.invoices (owner_id, issue_date desc);
create index if not exists invoices_owner_status_idx on public.invoices (owner_id, status);
-- Dashboard search (number, client name/email)
create index if not exists invoices_search_trgm on public.invoices
  using gin ((number || ' ' || coalesce(client_snapshot->>'company','') || ' ' || coalesce(client_snapshot->>'email','')) extensions.gin_trgm_ops);

create table if not exists public.invoice_items (
  id           uuid primary key default gen_random_uuid(),
  invoice_id   uuid not null references public.invoices(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  position     int  not null default 0,
  name         text not null default '',
  description  text,
  quantity     numeric(14,4) not null default 0,
  unit_price   numeric(14,4) not null default 0,
  tax_rate     numeric(6,3)  not null default 0,   -- percent, 0 = Non Taxable
  line_subtotal numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored
);
create index if not exists invoice_items_invoice_idx on public.invoice_items (invoice_id, position);

-- "Add custom field" with a display location
create table if not exists public.invoice_custom_fields (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices(id) on delete cascade,
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  location    text not null check (location in ('sender','client','items','summary')),
  name        text not null,
  content     text not null,
  position    int not null default 0
);
create index if not exists invoice_custom_fields_invoice_idx on public.invoice_custom_fields (invoice_id);

-- Every imported file: what was read from it and which invoice it became
create table if not exists public.invoice_imports (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  file_name   text not null,
  file_path   text,                        -- Storage path of the uploaded original
  method      text not null check (method in ('ai','pdf_text')),
  extracted   jsonb not null,              -- raw parsed sender / client / items / payment
  invoice_id  uuid references public.invoices(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- updated_at
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['companies','clients','invoices'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- Row Level Security: each user sees and changes only their own rows
do $$ declare t text; begin
  foreach t in array array['companies','clients','invoices','invoice_items','invoice_custom_fields','invoice_imports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I_owner on public.%I', t, t);
    execute format('create policy %I_owner on public.%I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t, t);
  end loop;
end $$;

-- Private bucket for logos and imported invoice files, one folder per user
insert into storage.buckets (id, name, public) values ('invoice-files', 'invoice-files', false)
on conflict (id) do nothing;
drop policy if exists invoice_files_owner on storage.objects;
create policy invoice_files_owner on storage.objects for all to authenticated
  using (bucket_id = 'invoice-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'invoice-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
