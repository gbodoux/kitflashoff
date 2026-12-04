create table if not exists public.wiki_import_jobs (
  id bigint generated always as identity primary key,
  category_key text not null,
  category_title text not null unique,
  game_category text not null,
  continuation text,
  is_done boolean not null default false,
  scanned bigint not null default 0,
  imported bigint not null default 0,
  duplicates bigint not null default 0,
  last_error text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.wiki_import_jobs enable row level security;
revoke all on public.wiki_import_jobs from anon, authenticated;
grant all on public.wiki_import_jobs to service_role;
create index if not exists wiki_import_jobs_pending_idx on public.wiki_import_jobs(is_done, id);
