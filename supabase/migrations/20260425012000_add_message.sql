alter table public.cats
  add column if not exists message text
  check (message is null or char_length(message) <= 280);
