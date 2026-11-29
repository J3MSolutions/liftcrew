-- Document requests are pointers only. LiftCrew never stores the file, a Social Security
-- number, or a tax form. A mover asks a company that has employed them; the company says
-- where the mover can get it (payroll portal, email, or mail). Only that pair can read the row.

create type public.document_type as enum (
  'W-2',
  'Pay stubs',
  'Proof of employment or earnings letter',
  'Copy of my W-4 and DE 4',
  'Final pay statement'
);
create type public.document_delivery as enum ('portal', 'email', 'mail');
create type public.document_request_status as enum ('open', 'ready');

create table public.document_requests (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  mover_id   uuid not null references public.movers (id) on delete cascade,
  doc_type   public.document_type not null,
  tax_year   int not null check (tax_year between 1990 and 2100),
  note       text check (note is null or (char_length(note) between 1 and 280 and not public.contains_sensitive_number(note))),
  status     public.document_request_status not null default 'open',
  delivery   public.document_delivery,
  ready_note text check (ready_note is null or (char_length(ready_note) between 1 and 140 and not public.contains_sensitive_number(ready_note))),
  created_at timestamptz not null default now(),
  ready_at   timestamptz,
  check (
    (status = 'open' and delivery is null and ready_at is null)
    or (status = 'ready' and delivery is not null and ready_at is not null)
  )
);
create index document_requests_company_idx on public.document_requests (company_id, status, created_at desc);
create index document_requests_mover_idx on public.document_requests (mover_id, created_at desc);
-- One open ask per company, mover, document and year. A finished request can be asked again.
create unique index document_requests_one_open
  on public.document_requests (company_id, mover_id, doc_type, tax_year)
  where status = 'open';

-- True when this company has finished hiring paperwork for the mover, or the mover
-- completed a job for them. Internal: not granted to clients.
create function public.employed_by(p_company uuid, p_mover uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.hires h
    where h.company_id = p_company and h.mover_id = p_mover and h.status = 'done'
  ) or exists (
    select 1 from public.bookings b
    join public.jobs j on j.id = b.job_id
    where j.company_id = p_company and b.mover_id = p_mover and b.status = 'completed'
  )
$$;

create function public.request_document(
  p_company uuid, p_type public.document_type, p_year int, p_note text
) returns public.document_requests
language plpgsql security definer set search_path = '' as $$
declare m public.movers := public.require_mover(); r public.document_requests;
begin
  if p_year is null or p_year < 1990 or p_year > extract(year from public.app_today())::int + 1 then
    raise exception 'Pick a tax year.';
  end if;
  if not public.employed_by(p_company, m.id) then
    raise exception 'You can request documents once a company has employed you through LiftCrew.';
  end if;
  insert into public.document_requests (company_id, mover_id, doc_type, tax_year, note)
  values (p_company, m.id, p_type, p_year, public.clean_text(p_note, 280))
  returning * into r;
  return r;
exception when unique_violation then
  raise exception 'You already asked this company for that document for this year.';
end $$;

create function public.mark_document_ready(
  p_request uuid, p_delivery public.document_delivery, p_note text
) returns public.document_requests
language plpgsql security definer set search_path = '' as $$
declare cid uuid := public.require_company(); r public.document_requests;
begin
  if p_delivery is null then raise exception 'Say where the mover can get the document.'; end if;
  if p_delivery = 'portal' and not exists (
    select 1 from public.companies c
    where c.id = cid
      and nullif(btrim(c.payroll_portal_name), '') is not null
      and c.payroll_portal_url ~ '^https://'
  ) then
    raise exception 'Add your payroll portal in Settings first. Movers open that link to get the document.';
  end if;
  update public.document_requests set
    status = 'ready',
    delivery = p_delivery,
    ready_note = public.clean_text(p_note, 140),
    ready_at = now()
  where id = p_request and company_id = cid and status = 'open'
  returning * into r;
  if not found then raise exception 'Request not found, or it is already marked ready.'; end if;
  return r;
end $$;

alter table public.document_requests enable row level security;

create policy document_requests_read on public.document_requests
  for select to authenticated
  using (mover_id = auth.uid() or company_id = public.my_company_id());

-- Supabase grants new public tables to anon and authenticated. Take that back.
revoke all on table public.document_requests from public, anon, authenticated, service_role;
grant select on table public.document_requests to authenticated;

revoke execute on function public.employed_by(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.request_document(uuid, public.document_type, int, text) from public, anon, authenticated;
revoke execute on function public.mark_document_ready(uuid, public.document_delivery, text) from public, anon, authenticated;
grant execute on function
  public.request_document(uuid, public.document_type, int, text),
  public.mark_document_ready(uuid, public.document_delivery, text)
to authenticated;
