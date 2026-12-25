-- Family Radio: tables and private audio storage.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.
--
-- Security: row level security is ON for every table and there are NO policies.
-- That means the public (anon) key can read nothing. Only the API server, using the
-- secret (service role) key, can read and write. The API checks family ownership itself.

create table families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique check (char_length(invite_code) >= 10),
  created_at timestamptz not null default now()
);

create table members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  language text not null,
  phone text,
  token_hash text not null unique, -- SHA-256 of the member's token; the token itself is never stored
  created_at timestamptz not null default now()
);
create index members_family_idx on members (family_id);

create table notes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  member_id uuid not null references members (id) on delete cascade,
  audio_path text not null,
  transcript text not null,
  spoken_language text,
  duration real not null,
  created_at timestamptz not null default now()
);
create index notes_family_created_idx on notes (family_id, created_at);

create table episodes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  language text not null,
  notes_hash text not null,
  note_ids uuid[] not null, -- which notes the show used, so deleting a note can delete its shows
  status text not null default 'queued'
    check (status in ('queued', 'writing', 'recording', 'ready', 'failed')),
  script jsonb,
  audio_path text,
  nudge_member_id uuid references members (id) on delete set null,
  error text,
  created_at timestamptz not null default now(),
  unique (family_id, language, notes_hash) -- the same notes in the same language make one show
);
create index episodes_note_ids_idx on episodes using gin (note_ids);
create index episodes_family_created_idx on episodes (family_id, created_at);

-- One row per Sarvam call, with its estimated cost. Used for the global daily rupee budget.
create table sarvam_costs (
  id bigint generated always as identity primary key,
  family_id uuid references families (id) on delete set null,
  kind text not null,
  rupees numeric(10, 4) not null,
  created_at timestamptz not null default now()
);
create index sarvam_costs_created_idx on sarvam_costs (created_at);

alter table families enable row level security;
alter table members enable row level security;
alter table notes enable row level security;
alter table episodes enable row level security;
alter table sarvam_costs enable row level security;

-- Private bucket for notes (WAV) and finished shows (MP3). Files are only shared through
-- signed links that expire within an hour.
insert into storage.buckets (id, name, public)
values ('audio', 'audio', false)
on conflict (id) do nothing;
