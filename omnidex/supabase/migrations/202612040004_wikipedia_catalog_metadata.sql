alter table public.cards
  add column if not exists source_provider text,
  add column if not exists source_page_id bigint,
  add column if not exists source_title text,
  add column if not exists source_url text,
  add column if not exists source_language text,
  add column if not exists source_revision_id bigint,
  add column if not exists source_revision_timestamp timestamptz,
  add column if not exists source_license text,
  add column if not exists attribution text,
  add column if not exists image_source_url text,
  add column if not exists image_license text,
  add column if not exists image_attribution text;

create unique index if not exists cards_wikipedia_source_unique
  on public.cards(source_provider, source_language, source_page_id)
  where source_provider is not null and source_language is not null and source_page_id is not null;

create index if not exists cards_category_active_idx
  on public.cards(category, is_active);
