-- One row per trip. "data" holds members, stops, expenses and payments.
create table trips (
  code text primary key,
  data jsonb not null,
  version int not null default 1
);

-- No policies are defined, so the table is reachable only through the functions below.
alter table trips enable row level security;

-- Read one trip by its join code.
create function get_trip(p_code text)
returns json
language sql
security definer
set search_path = public
as $$
  select json_build_object('data', data, 'version', version)
  from trips
  where code = p_code
$$;

-- Insert a new trip.
create function create_trip(p_code text, p_data jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into trips (code, data) values (p_code, p_data)
$$;

-- Save only if nobody else saved since p_version was read; false means retry.
create function save_trip(p_code text, p_version int, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update trips
  set data = p_data, version = version + 1
  where code = p_code and version = p_version;
  return found;
end
$$;
