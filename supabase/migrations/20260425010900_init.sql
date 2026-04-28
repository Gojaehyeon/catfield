-- 1. Cats table
create table if not exists public.cats (
  id uuid primary key default gen_random_uuid(),
  image_path text not null,
  nickname text,
  created_at timestamptz not null default now()
);

create index if not exists cats_created_at_idx on public.cats(created_at desc);

-- 2. Row Level Security: public read, anonymous insert
alter table public.cats enable row level security;

drop policy if exists "cats are publicly readable" on public.cats;
create policy "cats are publicly readable"
  on public.cats for select
  using (true);

drop policy if exists "anyone can add a cat" on public.cats;
create policy "anyone can add a cat"
  on public.cats for insert
  with check (true);

-- 3. Storage bucket (public)
insert into storage.buckets (id, name, public)
  values ('cats', 'cats', true)
  on conflict (id) do nothing;

-- 4. Storage policies
drop policy if exists "cat images are publicly readable" on storage.objects;
create policy "cat images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'cats');

drop policy if exists "anyone can upload a cat image" on storage.objects;
create policy "anyone can upload a cat image"
  on storage.objects for insert
  with check (bucket_id = 'cats');
