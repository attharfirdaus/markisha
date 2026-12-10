-- Markisha core schema (PostgreSQL 18).
-- Contract: packages/contracts/openapi/openapi.yaml (v0.2.0).
-- N-04: no licence-plate column exists anywhere in this schema.
-- RB-09: incident photos live outside the database; only a temporary photo_ref is stored.

begin;

create table lots (
  id                text primary key,
  name              text not null,
  kind              text not null check (kind in ('faculty_lot', 'event_pocket')),
  lat               double precision not null,
  lng               double precision not null,
  capacity_official integer not null check (capacity_official >= 0),
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table blocks (
  id         text primary key,
  lot_id     text not null references lots (id) on delete cascade,
  name       text not null,
  camera_id  text unique,
  created_at timestamptz not null default now()
);
create index blocks_lot_idx on blocks (lot_id);

create table cameras (
  id                text primary key,
  block_id          text not null unique references blocks (id) on delete cascade,
  source_type       text not null check (source_type in ('rtsp', 'http', 'file')),
  source_uri        text not null,
  last_seen_at      timestamptz,
  health            text not null default 'unknown' check (health in ('online', 'offline', 'unknown')),
  config_updated_at timestamptz not null default now()
);

alter table blocks
  add constraint blocks_camera_fk foreign key (camera_id) references cameras (id) deferrable initially deferred;

create table slots (
  id             text primary key,
  block_id       text not null references blocks (id) on delete cascade,
  code           text not null,
  polygon        jsonb not null,           -- [[x, y], ...] in frame pixels
  is_reserved    boolean not null default false,
  reserved_label text,
  unique (block_id, code)
);
create index slots_block_idx on slots (block_id);

create table slot_states (
  slot_id     text primary key references slots (id) on delete cascade,
  occupied    boolean not null,
  confidence  numeric(4, 3) not null check (confidence >= 0 and confidence <= 1),
  observed_at timestamptz not null
);

create table slot_observations (
  observation_id uuid primary key,          -- idempotency key (N-09)
  camera_id      text not null references cameras (id) on delete cascade,
  observed_at    timestamptz not null,
  payload        jsonb not null,
  payload_hash   text not null,             -- canonical body hash: same id + different body is 409
  received_at    timestamptz not null default now()
);
create index slot_observations_camera_idx on slot_observations (camera_id, observed_at desc);

create table dashboard_users (
  id            uuid primary key,
  username      text unique not null,
  name          text not null,
  password_salt text not null,
  password_hash text not null,
  roles         text[] not null check (cardinality(roles) > 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  check (roles <@ array['head_security', 'upt_k3l', 'leadership', 'system_admin']::text[])
);

create table officers (
  id               uuid primary key,
  name             text not null,
  phone_e164       text,
  telegram_chat_id text not null,
  role             text not null check (role in ('patrol', 'gate'))
);

create table shift_assignments (
  id         uuid primary key,
  officer_id uuid not null references officers (id) on delete cascade,
  lot_ids    text[] not null check (cardinality(lot_ids) > 0),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  check (ends_at > starts_at)
);
create index shifts_lookup_idx on shift_assignments (starts_at, ends_at);

create table events (
  id            uuid primary key,
  name          text not null,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  announce_from timestamptz not null,
  affected_lot_ids text[] not null check (cardinality(affected_lot_ids) > 0),
  created_by    text not null,
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table event_alternatives (
  id       uuid primary key,
  event_id uuid not null references events (id) on delete cascade,
  lot_id   text references lots (id),
  label    text,
  note     text,
  position integer not null default 0,     -- order UPT K3L entered them (external ones keep it)
  check ((lot_id is not null) or (label is not null))
);
create index event_alternatives_event_idx on event_alternatives (event_id, position);

create table incidents (
  id           uuid primary key,
  type         text not null check (type in ('outside_marking', 'lot_full', 'event_early_warning')),
  lot_id       text not null references lots (id),
  block_id     text references blocks (id),
  started_at   timestamptz not null,
  confirmed_at timestamptz not null,
  status       text not null default 'open' check (status in ('open', 'acknowledged', 'resolved', 'expired')),
  photo_ref    text,
  event_id     uuid references events (id),
  created_at   timestamptz not null default now()
);
create index incidents_lot_idx on incidents (lot_id, started_at desc);
create index incidents_status_idx on incidents (status);

create table notifications (
  id              uuid primary key,
  incident_id     uuid not null references incidents (id) on delete cascade,
  officer_id      uuid not null references officers (id),
  channel         text not null check (channel in ('telegram')),
  sent_at         timestamptz not null,
  delivered_at    timestamptz,
  acknowledged_at timestamptz,
  resolved_at     timestamptz
);
create index notifications_incident_idx on notifications (incident_id);
create index notifications_officer_idx on notifications (officer_id, sent_at desc);

-- Violation idempotency (N-09): key is `${camera_id}:${track_id}:${started_at}`.
create table violation_keys (
  key         text primary key,
  incident_id uuid not null references incidents (id) on delete cascade
);

create table displays (
  id   text primary key,
  name text not null
);

create table display_lots (
  display_id text not null references displays (id) on delete cascade,
  lot_id     text not null references lots (id) on delete cascade,
  direction  text not null,
  position   integer not null default 0,
  primary key (display_id, lot_id)
);

create table thresholds (
  singleton                       boolean primary key default true check (singleton),
  slot_overlap_threshold          numeric(4, 3) not null default 0.500,
  slot_debounce_seconds           integer not null default 10,
  violation_minutes               integer not null default 3,
  stale_after_seconds             integer not null default 120,
  event_warning_pct               integer not null default 90,
  event_warning_cooldown_minutes  integer not null default 15,
  event_announce_days_before      integer not null default 3,
  event_mode_lead_minutes         integer not null default 120,
  review_period_days              integer not null default 28,
  camera_heartbeat_seconds        integer not null default 15,
  check (slot_overlap_threshold > 0 and slot_overlap_threshold <= 1),
  check (event_warning_pct between 1 and 100)
);
insert into thresholds default values;

create table occupancy_history (
  lot_id         text not null references lots (id) on delete cascade,
  captured_at    timestamptz not null,
  occupied       integer not null,
  total_slots    integer not null,
  occupancy_pct  numeric(5, 1) not null,
  status         text not null check (status in ('dark_green', 'light_green', 'yellow', 'orange', 'red', 'unavailable')),
  is_partial     boolean not null default false,
  primary key (lot_id, captured_at)
);
create index occupancy_history_time_idx on occupancy_history (captured_at desc);

commit;
