-- Move the membership helper out of the exposed public API schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_company_member(target_company uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.company_members m
    where m.company_id = target_company
      and m.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_company_member(uuid) from public, anon;
grant execute on function private.is_company_member(uuid) to authenticated;

drop policy if exists "members can read their companies" on public.companies;
drop policy if exists "creator can read company before membership insert" on public.companies;
drop policy if exists "company members and creators can read companies" on public.companies;
create policy "company members and creators can read companies"
  on public.companies for select to authenticated
  using (created_by = (select auth.uid()) or private.is_company_member(id));

drop policy if exists "members can read company membership" on public.company_members;
create policy "members can read company membership"
  on public.company_members for select to authenticated
  using (private.is_company_member(company_id));

drop policy if exists "company creator can add self as owner" on public.company_members;
create policy "company creator can add self as owner"
  on public.company_members for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and exists (
      select 1 from public.companies c
      where c.id = company_id and c.created_by = (select auth.uid())
    )
  );

drop policy if exists "members can read whatsapp connection metadata" on public.whatsapp_connections;
create policy "members can read whatsapp connection metadata"
  on public.whatsapp_connections for select to authenticated
  using (private.is_company_member(company_id));

drop policy if exists "members can read conversations" on public.whatsapp_conversations;
create policy "members can read conversations"
  on public.whatsapp_conversations for select to authenticated
  using (private.is_company_member(company_id));

drop policy if exists "members can read messages" on public.whatsapp_messages;
create policy "members can read messages"
  on public.whatsapp_messages for select to authenticated
  using (private.is_company_member(company_id));

drop function if exists public.is_company_member(uuid);

create index if not exists companies_created_by_idx on public.companies(created_by);
create index if not exists company_members_user_id_idx on public.company_members(user_id);
create index if not exists whatsapp_connections_connected_by_idx on public.whatsapp_connections(connected_by);
create index if not exists whatsapp_conversations_connection_id_idx on public.whatsapp_conversations(connection_id);
create index if not exists whatsapp_messages_conversation_id_idx on public.whatsapp_messages(conversation_id);
create index if not exists whatsapp_oauth_states_company_id_idx on public.whatsapp_oauth_states(company_id);
create index if not exists whatsapp_oauth_states_user_id_idx on public.whatsapp_oauth_states(user_id);
