-- Likes column
alter table public.cats
  add column if not exists likes int not null default 0;

create index if not exists cats_likes_idx on public.cats(likes desc);

-- Atomic increment via RPC (callable by anon)
create or replace function public.like_cat(cat_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count int;
begin
  update public.cats
    set likes = likes + 1
    where id = cat_id
    returning likes into new_count;
  return coalesce(new_count, 0);
end;
$$;

revoke all on function public.like_cat(uuid) from public;
grant execute on function public.like_cat(uuid) to anon, authenticated;
