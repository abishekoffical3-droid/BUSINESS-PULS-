-- Business Plus ERP foundation.
-- Additive schema only: existing WhatsApp tables and data are untouched.
-- Every business record carries company_id so RLS can enforce tenant isolation.

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_code text,
  name text not null,
  email text,
  phone text,
  billing_address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, customer_code)
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  supplier_code text,
  name text not null,
  email text,
  phone text,
  address text,
  tax_number text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, supplier_code)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sku text,
  barcode text,
  name text not null,
  description text,
  category text,
  unit text not null default 'pcs',
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  sale_price numeric(14,2) not null default 0 check (sale_price >= 0),
  tax_rate numeric(6,3) not null default 0 check (tax_rate between 0 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, sku),
  unique (company_id, barcode)
);

create table if not exists public.warehouses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  location text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, name)
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  warehouse_id uuid not null,
  product_id uuid not null,
  movement_type text not null check (movement_type in ('opening','purchase','sale','adjustment','transfer_in','transfer_out','return')),
  quantity numeric(14,3) not null check (quantity > 0),
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (company_id, warehouse_id) references public.warehouses(company_id, id),
  foreign key (company_id, product_id) references public.products(company_id, id)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sale_number text not null,
  customer_id uuid,
  status text not null default 'draft' check (status in ('draft','confirmed','partially_paid','paid','void')),
  currency text not null default 'NPR',
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(14,2) not null default 0 check (discount_total >= 0),
  tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  grand_total numeric(14,2) not null default 0 check (grand_total >= 0),
  notes text,
  sold_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, sale_number),
  foreign key (company_id, customer_id) references public.customers(company_id, id)
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sale_id uuid not null,
  product_id uuid,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  tax_rate numeric(6,3) not null default 0 check (tax_rate between 0 and 100),
  line_total numeric(14,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  foreign key (company_id, sale_id) references public.sales(company_id, id) on delete cascade,
  foreign key (company_id, product_id) references public.products(company_id, id)
);

create table if not exists public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sale_id uuid not null,
  payment_method text not null check (payment_method in ('cash','card','bank_transfer','wallet','online','other')),
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'NPR',
  reference text,
  paid_at timestamptz not null default now(),
  received_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (company_id, sale_id) references public.sales(company_id, id) on delete cascade
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  supplier_id uuid,
  order_number text not null,
  status text not null default 'draft' check (status in ('draft','ordered','partially_received','received','cancelled')),
  currency text not null default 'NPR',
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  grand_total numeric(14,2) not null default 0 check (grand_total >= 0),
  ordered_at timestamptz,
  expected_at date,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, order_number),
  foreign key (company_id, supplier_id) references public.suppliers(company_id, id)
);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  purchase_order_id uuid not null,
  product_id uuid,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  received_quantity numeric(14,3) not null default 0 check (received_quantity >= 0 and received_quantity <= quantity),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  tax_rate numeric(6,3) not null default 0 check (tax_rate between 0 and 100),
  line_total numeric(14,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  foreign key (company_id, purchase_order_id) references public.purchase_orders(company_id, id) on delete cascade,
  foreign key (company_id, product_id) references public.products(company_id, id)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'NPR',
  vendor text,
  payment_method text check (payment_method in ('cash','card','bank_transfer','wallet','online','other')),
  expense_date date not null default current_date,
  receipt_url text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  employee_code text,
  full_name text not null,
  email text,
  phone text,
  department text,
  job_title text,
  employment_status text not null default 'active' check (employment_status in ('active','on_leave','inactive','terminated')),
  hire_date date,
  base_salary numeric(14,2) not null default 0 check (base_salary >= 0),
  currency text not null default 'NPR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, employee_code)
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null,
  work_date date not null,
  check_in timestamptz,
  check_out timestamptz,
  status text not null default 'present' check (status in ('present','absent','late','half_day','holiday','leave')),
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, employee_id, work_date),
  foreign key (company_id, employee_id) references public.employees(company_id, id),
  check (check_out is null or check_in is null or check_out >= check_in)
);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null,
  leave_type text not null,
  start_date date not null,
  end_date date not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (company_id, employee_id) references public.employees(company_id, id),
  check (end_date >= start_date)
);

create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft','approved','paid','cancelled')),
  currency text not null default 'NPR',
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, period_start, period_end),
  check (period_end >= period_start)
);

create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  payroll_run_id uuid not null,
  employee_id uuid not null,
  base_salary numeric(14,2) not null default 0 check (base_salary >= 0),
  allowances numeric(14,2) not null default 0 check (allowances >= 0),
  deductions numeric(14,2) not null default 0 check (deductions >= 0),
  net_pay numeric(14,2) not null check (net_pay >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, payroll_run_id, employee_id),
  foreign key (company_id, payroll_run_id) references public.payroll_runs(company_id, id) on delete cascade,
  foreign key (company_id, employee_id) references public.employees(company_id, id)
);

-- Tenant isolation: authenticated members can access only rows belonging to their company.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'customers','suppliers','products','warehouses','stock_movements',
    'sales','sale_items','sale_payments','purchase_orders','purchase_order_items',
    'expenses','employees','attendance','leave_requests','payroll_runs','payroll_items'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_company_member_all', table_name);
    execute format(
      'create policy %I on public.%I for all to authenticated using (private.is_company_member(company_id)) with check (private.is_company_member(company_id))',
      table_name || '_company_member_all', table_name
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
  end loop;
end $$;

create index if not exists customers_company_name_idx on public.customers(company_id, name);
create index if not exists suppliers_company_name_idx on public.suppliers(company_id, name);
create index if not exists products_company_name_idx on public.products(company_id, name);
create index if not exists stock_movements_company_product_idx on public.stock_movements(company_id, product_id, created_at desc);
create index if not exists stock_movements_company_warehouse_idx on public.stock_movements(company_id, warehouse_id, created_at desc);
create index if not exists sales_company_sold_at_idx on public.sales(company_id, sold_at desc);
create index if not exists sale_items_company_sale_idx on public.sale_items(company_id, sale_id);
create index if not exists sale_payments_company_sale_idx on public.sale_payments(company_id, sale_id);
create index if not exists purchase_orders_company_date_idx on public.purchase_orders(company_id, ordered_at desc);
create index if not exists expenses_company_date_idx on public.expenses(company_id, expense_date desc);
create index if not exists employees_company_name_idx on public.employees(company_id, full_name);
create index if not exists attendance_company_date_idx on public.attendance(company_id, work_date desc);
create index if not exists leave_requests_company_status_idx on public.leave_requests(company_id, status, start_date);
create index if not exists payroll_runs_company_period_idx on public.payroll_runs(company_id, period_start desc);
create index if not exists payroll_items_company_run_idx on public.payroll_items(company_id, payroll_run_id);
