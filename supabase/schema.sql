create table public.cleaning_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  rules_json jsonb not null default '[]'::jsonb,
  examples_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  filename text not null,
  row_count integer not null check (row_count between 10 and 5000),
  column_count integer not null check (column_count > 0),
  audit_summary jsonb not null default '{}'::jsonb,
  stats_report jsonb not null default '{}'::jsonb,
  cleaning_log jsonb not null default '[]'::jsonb,
  cleaned_data jsonb,
  constraint analyses_cleaned_data_shape check (
    cleaned_data is null or
    case when jsonb_typeof(cleaned_data) = 'object'
      and jsonb_typeof(cleaned_data->'headers') = 'array'
      and jsonb_typeof(cleaned_data->'rows') = 'array'
    then jsonb_array_length(cleaned_data->'headers') = column_count
      and jsonb_array_length(cleaned_data->'rows') <= row_count
    else false end
  ),
  created_at timestamptz not null default now()
);
alter table public.cleaning_templates enable row level security;
alter table public.analyses enable row level security;
revoke all on public.cleaning_templates, public.analyses from anon;
grant select, insert, update, delete on public.cleaning_templates, public.analyses to authenticated;
create policy "templates_owner" on public.cleaning_templates for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "analyses_owner" on public.analyses for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create index cleaning_templates_owner_created_idx on public.cleaning_templates (owner_id, created_at desc);
create index analyses_owner_created_idx on public.analyses (owner_id, created_at desc);

