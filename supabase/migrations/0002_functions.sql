-- Invoice Builder — database functions
-- save_invoice: one transaction that upserts the sender company and the client,
-- writes the invoice with its snapshots and totals, and replaces its items and custom fields.
-- All functions run as the calling user (security invoker), so RLS still applies.

create or replace function public.ib_num(t text) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  return coalesce(nullif(regexp_replace(coalesce(t, ''), '[^0-9.\-]', '', 'g'), '')::numeric, 0);
exception when others then
  return 0;
end $$;

create or replace function public.ib_txt(j jsonb, k text) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(coalesce(j ->> k, '')), '')
$$;

create or replace function public.next_invoice_number() returns text
language sql stable security invoker set search_path = '' as $$
  select lpad((coalesce(max(nullif(left(regexp_replace(number, '\D', '', 'g'), 15), '')::bigint), 0) + 1)::text, 3, '0')
  from public.invoices
  where owner_id = (select auth.uid())
$$;

create or replace function public.save_invoice(p jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  uid        uuid := (select auth.uid());
  v_id       uuid := nullif(p ->> 'id', '')::uuid;
  s          jsonb := coalesce(p -> 'sender', '{}'::jsonb);
  c          jsonb := coalesce(p -> 'client', '{}'::jsonb);
  v_company  uuid;
  v_client   uuid;
  v_sub      numeric := 0;
  v_tax      numeric := 0;
  v_line     numeric;
  it         jsonb;
  pos        int := 0;
  v_number   text := btrim(coalesce(p ->> 'number', ''));
  v_currency text := upper(coalesce(nullif(p ->> 'currency', ''), 'USD'));
  v_status   text := coalesce(nullif(p ->> 'status', ''), 'draft');
  v_loc      text := coalesce(nullif(p ->> 'notesLoc', ''), 'items');
  v_source   text := coalesce(nullif(p ->> 'source', ''), 'manual');
begin
  if uid is null then
    raise exception 'You are not signed in' using errcode = '28000';
  end if;
  if v_number = '' then
    raise exception 'Invoice number is required' using errcode = '22023';
  end if;

  -- totals
  for it in select * from jsonb_array_elements(coalesce(p -> 'items', '[]'::jsonb)) loop
    v_line := round(public.ib_num(it ->> 'qty') * public.ib_num(it ->> 'price'), 2);
    v_sub  := v_sub + v_line;
    v_tax  := v_tax + round(v_line * public.ib_num(it ->> 'tax') / 100, 2);
  end loop;

  -- sender company
  if public.ib_txt(s, 'company') is not null then
    select id into v_company from public.companies
      where owner_id = uid and lower(company_name) = lower(public.ib_txt(s, 'company'))
      order by is_default desc, updated_at desc limit 1;
    if v_company is null then
      insert into public.companies (owner_id, company_name) values (uid, public.ib_txt(s, 'company'))
      returning id into v_company;
    end if;
    update public.companies set
      tax_id        = public.ib_txt(s, 'taxId'),
      first_name    = public.ib_txt(s, 'first'),
      last_name     = public.ib_txt(s, 'last'),
      address_line1 = public.ib_txt(s, 'addr1'),
      address_line2 = public.ib_txt(s, 'addr2'),
      postal_code   = public.ib_txt(s, 'postal'),
      city          = public.ib_txt(s, 'city'),
      country       = public.ib_txt(s, 'country'),
      phone         = nullif(btrim(concat_ws(' ', public.ib_txt(s, 'phoneCode'), public.ib_txt(s, 'phone'))), ''),
      email         = public.ib_txt(s, 'email'),
      website       = public.ib_txt(s, 'web'),
      payment       = case when coalesce((p ->> 'showPayment')::boolean, false) then coalesce(p -> 'payment', '{}'::jsonb) else payment end,
      logo_url      = coalesce(nullif(p ->> 'logoPath', ''), logo_url),
      is_default    = is_default or coalesce((p ->> 'makeDefaultSender')::boolean, false)
    where id = v_company;
    if coalesce((p ->> 'makeDefaultSender')::boolean, false) then
      update public.companies set is_default = false
      where owner_id = uid and id <> v_company and is_default;
    end if;
  end if;

  -- client
  if public.ib_txt(c, 'company') is not null then
    insert into public.clients as cl (owner_id, company_name, first_name, last_name, email, phone,
      address_line1, address_line2, postal_code, city, country, website, currency, additional_info)
    values (uid, public.ib_txt(c, 'company'), public.ib_txt(c, 'first'), public.ib_txt(c, 'last'), public.ib_txt(c, 'email'),
      nullif(btrim(concat_ws(' ', public.ib_txt(c, 'phoneCode'), public.ib_txt(c, 'phone'))), ''),
      public.ib_txt(c, 'addr1'), public.ib_txt(c, 'addr2'), public.ib_txt(c, 'postal'), public.ib_txt(c, 'city'),
      public.ib_txt(c, 'country'), public.ib_txt(c, 'web'), v_currency, public.ib_txt(c, 'info'))
    on conflict (owner_id, lower(company_name), coalesce(lower(email), '')) do update set
      first_name = excluded.first_name, last_name = excluded.last_name, phone = excluded.phone,
      address_line1 = excluded.address_line1, address_line2 = excluded.address_line2,
      postal_code = excluded.postal_code, city = excluded.city, country = excluded.country,
      website = excluded.website, currency = excluded.currency, additional_info = excluded.additional_info
    returning id into v_client;
  end if;

  -- invoice
  if v_id is null then
    insert into public.invoices (owner_id, number, status, issue_date, due_date, currency, company_id, client_id,
      sender_snapshot, client_snapshot, logo_url, notes, notes_location, payment, show_payment,
      subtotal, tax_total, total, source, cloned_from)
    values (uid, v_number, v_status, coalesce(nullif(p ->> 'issueDate', '')::date, current_date),
      nullif(p ->> 'dueDate', '')::date, v_currency, v_company, v_client, s, c, nullif(p ->> 'logoPath', ''),
      nullif(p ->> 'notes', ''), v_loc, coalesce(p -> 'payment', '{}'::jsonb), coalesce((p ->> 'showPayment')::boolean, false),
      v_sub, v_tax, v_sub + v_tax, v_source, nullif(p ->> 'clonedFrom', '')::uuid)
    returning id into v_id;
  else
    update public.invoices set
      number = v_number, status = v_status,
      issue_date = coalesce(nullif(p ->> 'issueDate', '')::date, issue_date),
      due_date = nullif(p ->> 'dueDate', '')::date, currency = v_currency,
      company_id = v_company, client_id = v_client, sender_snapshot = s, client_snapshot = c,
      logo_url = nullif(p ->> 'logoPath', ''), notes = nullif(p ->> 'notes', ''), notes_location = v_loc,
      payment = coalesce(p -> 'payment', '{}'::jsonb), show_payment = coalesce((p ->> 'showPayment')::boolean, false),
      subtotal = v_sub, tax_total = v_tax, total = v_sub + v_tax
    where id = v_id and owner_id = uid;
    if not found then
      raise exception 'Invoice not found' using errcode = 'P0002';
    end if;
  end if;

  -- items
  delete from public.invoice_items where invoice_id = v_id;
  for it in select * from jsonb_array_elements(coalesce(p -> 'items', '[]'::jsonb)) loop
    insert into public.invoice_items (invoice_id, owner_id, position, name, description, quantity, unit_price, tax_rate)
    values (v_id, uid, pos, coalesce(it ->> 'name', ''), nullif(it ->> 'desc', ''),
      public.ib_num(it ->> 'qty'), public.ib_num(it ->> 'price'), public.ib_num(it ->> 'tax'));
    pos := pos + 1;
  end loop;

  -- custom fields
  delete from public.invoice_custom_fields where invoice_id = v_id;
  pos := 0;
  for it in select * from jsonb_array_elements(coalesce(p -> 'custom', '[]'::jsonb)) loop
    if public.ib_txt(it, 'name') is not null and public.ib_txt(it, 'content') is not null then
      insert into public.invoice_custom_fields (invoice_id, owner_id, location, name, content, position)
      values (v_id, uid, coalesce(nullif(it ->> 'loc', ''), 'items'), it ->> 'name', it ->> 'content', pos);
      pos := pos + 1;
    end if;
  end loop;

  -- link the imported file to the invoice it became
  if nullif(p ->> 'importId', '') is not null then
    update public.invoice_imports set invoice_id = v_id
    where id = (p ->> 'importId')::uuid and owner_id = uid;
  end if;

  return v_id;
end $$;

-- Copy an invoice as a new draft: next number, starts today, same payment terms
create or replace function public.duplicate_invoice(src uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  uid   uuid := (select auth.uid());
  o     public.invoices;
  v_id  uuid;
begin
  select * into o from public.invoices where id = src and owner_id = uid;
  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  insert into public.invoices (owner_id, number, status, issue_date, due_date, currency, company_id, client_id,
    sender_snapshot, client_snapshot, logo_url, notes, notes_location, payment, show_payment,
    subtotal, tax_total, total, source, cloned_from)
  values (uid, public.next_invoice_number(), 'draft', current_date,
    case when o.due_date is null then null else current_date + (o.due_date - o.issue_date) end,
    o.currency, o.company_id, o.client_id, o.sender_snapshot, o.client_snapshot, o.logo_url, o.notes,
    o.notes_location, o.payment, o.show_payment, o.subtotal, o.tax_total, o.total, 'duplicate', o.id)
  returning id into v_id;
  insert into public.invoice_items (invoice_id, owner_id, position, name, description, quantity, unit_price, tax_rate)
    select v_id, uid, position, name, description, quantity, unit_price, tax_rate
    from public.invoice_items where invoice_id = src;
  insert into public.invoice_custom_fields (invoice_id, owner_id, location, name, content, position)
    select v_id, uid, location, name, content, position
    from public.invoice_custom_fields where invoice_id = src;
  return v_id;
end $$;

revoke execute on function public.save_invoice(jsonb) from public, anon;
revoke execute on function public.duplicate_invoice(uuid) from public, anon;
revoke execute on function public.next_invoice_number() from public, anon;
grant execute on function public.save_invoice(jsonb) to authenticated;
grant execute on function public.duplicate_invoice(uuid) to authenticated;
grant execute on function public.next_invoice_number() to authenticated;
