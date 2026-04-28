-- Enable realtime on cats table so all clients receive INSERT/UPDATE/DELETE events
do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'cats'
  ) then
    execute 'alter publication supabase_realtime add table public.cats';
  end if;
end $$;

-- Required so UPDATE/DELETE payloads include the previous row data
alter table public.cats replica identity full;
