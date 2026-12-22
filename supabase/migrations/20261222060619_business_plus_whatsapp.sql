-- Non-destructive initial schema for Business Plus.
create extension if not exists pgcrypto;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.company_members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);

create or replace function public.is_company_member(target_company uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.company_members m where m.company_id = target_company and m.user_id = auth.uid()) $$;

create table if not exists public.whatsapp_connections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies(id) on delete cascade,
  waba_id text not null,
  phone_number_id text not null unique,
  display_phone_number text,
  verified_name text,
  status text not null default 'connected',
  token_ciphertext text not null,
  token_expires_at timestamptz,
  connected_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_connections_waba_idx on public.whatsapp_connections(waba_id);

create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  connection_id uuid not null references public.whatsapp_connections(id) on delete cascade,
  wa_id text not null,
  customer_name text,
  last_message text,
  last_message_at timestamptz,
  last_customer_message_at timestamptz,
  unread_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, wa_id)
);
create index if not exists whatsapp_conversations_company_recent_idx on public.whatsapp_conversations(company_id,last_message_at desc);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
  provider_message_id text unique,
  direction text not null check(direction in ('inbound','outbound')),
  from_number text,
  to_number text,
  message_type text not null default 'text',
  body text,
  status text not null default 'received',
  provider_timestamp timestamptz,
  raw_payload jsonb,
  created_at timestamptz not null default now()
);
alter table public.whatsapp_conversations add column if not exists last_customer_message_at timestamptz;
-- A normal UNIQUE constraint allows multiple NULLs and supports idempotent webhook upserts.
do $ begin
  if not exists (select 1 from pg_constraint where conname = 'whatsapp_messages_provider_message_id_key') then
    alter table public.whatsapp_messages add constraint whatsapp_messages_provider_message_id_key unique (provider_message_id);
  end if;
end $;
create index if not exists whatsapp_messages_company_conversation_idx on public.whatsapp_messages(company_id,conversation_id,created_at);

-- OAuth state is short-lived and server-only. No client policies are granted.
create table if not exists public.whatsapp_oauth_states (
  state text primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_oauth_states enable row level security;

drop policy if exists "members can read their companies" on public.companies;
create policy "members can read their companies" on public.companies for select using (public.is_company_member(id));
drop policy if exists "creator can read company before membership insert" on public.companies;
create policy "creator can read company before membership insert" on public.companies for select to authenticated using (created_by = auth.uid());
drop policy if exists "authenticated users can create companies" on public.companies;
create policy "authenticated users can create companies" on public.companies for insert to authenticated with check (created_by = auth.uid());
drop policy if exists "members can read company membership" on public.company_members;
create policy "members can read company membership" on public.company_members for select using (public.is_company_member(company_id));
drop policy if exists "company creator can add self as owner" on public.company_members;
create policy "company creator can add self as owner" on public.company_members for insert to authenticated with check (
  user_id = auth.uid() and role = 'owner' and exists(select 1 from public.companies c where c.id = company_id and c.created_by = auth.uid())
);
drop policy if exists "members can read whatsapp connection metadata" on public.whatsapp_connections;
create policy "members can read whatsapp connection metadata" on public.whatsapp_connections for select using (public.is_company_member(company_id));
drop policy if exists "members can read conversations" on public.whatsapp_conversations;
create policy "members can read conversations" on public.whatsapp_conversations for select using (public.is_company_member(company_id));
drop policy if exists "members can read messages" on public.whatsapp_messages;
create policy "members can read messages" on public.whatsapp_messages for select using (public.is_company_member(company_id));

grant select, insert on public.companies to authenticated;
grant select, insert on public.company_members to authenticated;
grant select on public.whatsapp_conversations, public.whatsapp_messages to authenticated;

-- Tokens and OAuth states are never readable/writable by browser roles.
revoke all on public.whatsapp_connections from anon, authenticated;
grant select (id,company_id,waba_id,phone_number_id,display_phone_number,verified_name,status,token_expires_at,connected_by,created_at,updated_at) on public.whatsapp_connections to authenticated;
revoke all on public.whatsapp_oauth_states from anon, authenticated;
grant select on public.whatsapp_conversations, public.whatsapp_messages to authenticated;
