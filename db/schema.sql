-- One table for every year, so next year's site can show what people promised.
create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  display_name text not null,
  title text not null,
  goal_text text not null,
  cat text not null,
  created_at timestamptz not null default now()
);
create index if not exists goals_year_created on goals (year, created_at desc);

create table if not exists greg_updates (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  title text not null,
  body text not null,
  video_url text not null,
  created_at timestamptz not null default now()
);

-- How it went, added a year later by the person themselves. outcome is yes, partly or no.
alter table goals add column if not exists outcome text;
alter table goals add column if not exists outcome_note text;
alter table goals add column if not exists outcome_at timestamptz;
