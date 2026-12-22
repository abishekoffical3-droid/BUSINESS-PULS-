-- Keep the workspace RPC atomic while executing under the caller's RLS policies.
create or replace function public.create_company(company_name text)
returns table(id uuid, name text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_company_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if company_name is null or length(trim(company_name)) < 2 or length(trim(company_name)) > 120 then
    raise exception 'Company name must be between 2 and 120 characters' using errcode = '22023';
  end if;
  insert into public.companies(name, created_by)
  values (trim(company_name), auth.uid())
  returning companies.id into new_company_id;
  insert into public.company_members(company_id, user_id, role)
  values (new_company_id, auth.uid(), 'owner');
  return query select c.id, c.name from public.companies c where c.id = new_company_id;
end;
$$;
revoke all on function public.create_company(text) from public, anon;
grant execute on function public.create_company(text) to authenticated;

-- Remove broad default table grants; re-grant only the browser operations required.
revoke all on public.companies, public.company_members,
  public.whatsapp_connections, public.whatsapp_conversations,
  public.whatsapp_messages, public.whatsapp_oauth_states
from anon, authenticated;

grant select, insert on public.companies to authenticated;
grant select, insert on public.company_members to authenticated;
grant select (id,company_id,waba_id,phone_number_id,display_phone_number,verified_name,status,token_expires_at,connected_by,created_at,updated_at)
  on public.whatsapp_connections to authenticated;
grant select on public.whatsapp_conversations, public.whatsapp_messages to authenticated;
