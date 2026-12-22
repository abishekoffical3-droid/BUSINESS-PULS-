-- Create company and owner membership atomically through a restricted RPC.
create or replace function public.create_company(company_name text)
returns table(id uuid, name text)
language plpgsql
security definer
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
