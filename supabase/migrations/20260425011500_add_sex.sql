alter table public.cats
  add column if not exists sex text not null default 'female'
  check (sex in ('female', 'male'));

alter table public.cats
  alter column sex drop default;
