-- 0002: when each show last made progress, and which step a failed show stopped at.
--
-- Safe for existing rows: both columns are new. Old rows get updated_at = the time this runs,
-- and failed_step = null (unknown for shows that failed before today).
-- Safe for the API that is live now: it never reads or writes these columns. The trigger only
-- sets updated_at on every update, which the live API does not notice.
-- Safe to run twice: every statement checks first.

alter table episodes add column if not exists updated_at timestamptz not null default now();
alter table episodes add column if not exists failed_step text;

alter table episodes drop constraint if exists episodes_failed_step_check;
alter table episodes add constraint episodes_failed_step_check
  check (failed_step is null or failed_step in ('prepare', 'script', 'voice', 'joining', 'upload', 'restart'));

-- Every change to a show counts as progress, so updated_at can never be forgotten in the code.
create or replace function episodes_touch_updated_at() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists episodes_touch_updated_at on episodes;
create trigger episodes_touch_updated_at
  before update on episodes
  for each row execute function episodes_touch_updated_at();

-- Finding shows that are unfinished and have not moved for a while.
create index if not exists episodes_status_updated_idx on episodes (status, updated_at);
