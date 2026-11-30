begin;

-- Reuse the current boss and time constraints. New boss allowlist migrations also update these tables.
create table hunt_rankings.additional_runs (
  like hunt_rankings.runs including constraints including defaults,
  hunter text not null check (hunter in ('mimic', 'prankster')),
  primary key (player_hash, boss, hunter)
);
create table hunt_rankings.additional_scores (
  like hunt_rankings.scores including constraints including defaults,
  hunter text not null check (hunter in ('mimic', 'prankster')),
  primary key (player_hash, boss, hunter)
);
create index additional_scores_placement
  on hunt_rankings.additional_scores (hunter, boss, time_ms, achieved_at, player_hash);
alter table hunt_rankings.additional_runs enable row level security;
alter table hunt_rankings.additional_scores enable row level security;
revoke all on hunt_rankings.additional_runs, hunt_rankings.additional_scores from public, anon, authenticated;

create function hunt_rankings.additional_begin_run(p_player uuid, p_boss text, p_hunter text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_ticket uuid := gen_random_uuid();
begin
  if p_player is null then raise exception 'Invalid player'; end if;
  insert into hunt_rankings.additional_runs (player_hash, boss, hunter, ticket, started_at)
  values (sha256(convert_to(p_player::text, 'UTF8')), p_boss, p_hunter, new_ticket, statement_timestamp())
  on conflict (player_hash, boss, hunter) do update
    set ticket = excluded.ticket, started_at = excluded.started_at, finished_ms = null;
  return new_ticket;
end;
$$;

create function hunt_rankings.additional_finish_run(p_player uuid, p_boss text, p_ticket uuid, p_hunter text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  result integer;
begin
  update hunt_rankings.additional_runs
  set finished_ms = coalesce(finished_ms, floor(extract(epoch from statement_timestamp()-started_at)*1000)::integer)
  where player_hash = sha256(convert_to(p_player::text, 'UTF8')) and boss = p_boss and hunter = p_hunter and ticket = p_ticket
    and statement_timestamp()-started_at between interval '3 seconds' and interval '1 hour'
  returning finished_ms into result;
  if result is null then raise exception 'Invalid or expired hunt'; end if;
  return result;
end;
$$;

create function hunt_rankings.additional_save_score(p_player uuid, p_boss text, p_ticket uuid, p_nickname text, p_hunter text)
returns table (time_ms integer, personal_best boolean)
language plpgsql security definer set search_path = '' as $$
declare
  player bytea := sha256(convert_to(p_player::text, 'UTF8'));
  elapsed integer;
  clean_name text := btrim(p_nickname);
  changed boolean;
begin
  if clean_name is null or char_length(clean_name) not between 1 and 16 or clean_name ~ '[[:cntrl:]<>]' then
    raise exception 'Invalid nickname';
  end if;
  select r.finished_ms into elapsed from hunt_rankings.additional_runs r
  where r.player_hash = player and r.boss = p_boss and r.hunter = p_hunter and r.ticket = p_ticket
    and statement_timestamp()-r.started_at <= interval '1 hour'
  for update;
  if elapsed is null then raise exception 'No completed hunt'; end if;

  insert into hunt_rankings.additional_scores as s (player_hash, boss, hunter, nickname, time_ms)
  values (player, p_boss, p_hunter, clean_name, elapsed)
  on conflict (player_hash, boss, hunter) do update set
    nickname = excluded.nickname, time_ms = excluded.time_ms, achieved_at = excluded.achieved_at
  where s.time_ms > excluded.time_ms;
  changed := found;
  return query select s.time_ms, changed from hunt_rankings.additional_scores s where s.player_hash = player and s.boss = p_boss and s.hunter = p_hunter;
end;
$$;

create function hunt_rankings.additional_list_scores(p_boss text, p_hunter text)
returns table (nickname text, time_ms integer)
language sql stable security definer set search_path = '' as $$
  select s.nickname, s.time_ms from hunt_rankings.additional_scores s where s.boss = p_boss and s.hunter = p_hunter
  order by s.time_ms, s.achieved_at, s.player_hash limit 20;
$$;

create or replace function public.hunt_begin_run(p_player uuid, p_boss text, p_hunter text)
returns uuid language plpgsql set search_path = '' as $$
begin
  case p_hunter
    when 'greatsword' then return hunt_rankings.begin_run(p_player, p_boss);
    when 'flare' then return hunt_rankings.flare_begin_run(p_player, p_boss);
    when 'reaper' then return hunt_rankings.reaper_begin_run(p_player, p_boss);
    when 'mimic' then return hunt_rankings.additional_begin_run(p_player, p_boss, p_hunter);
    when 'prankster' then return hunt_rankings.additional_begin_run(p_player, p_boss, p_hunter);
    else raise exception 'Invalid hunter';
  end case;
end;
$$;

create or replace function public.hunt_finish_run(p_player uuid, p_boss text, p_ticket uuid, p_hunter text)
returns integer language plpgsql set search_path = '' as $$
begin
  case p_hunter
    when 'greatsword' then return hunt_rankings.finish_run(p_player, p_boss, p_ticket);
    when 'flare' then return hunt_rankings.flare_finish_run(p_player, p_boss, p_ticket);
    when 'reaper' then return hunt_rankings.reaper_finish_run(p_player, p_boss, p_ticket);
    when 'mimic' then return hunt_rankings.additional_finish_run(p_player, p_boss, p_ticket, p_hunter);
    when 'prankster' then return hunt_rankings.additional_finish_run(p_player, p_boss, p_ticket, p_hunter);
    else raise exception 'Invalid hunter';
  end case;
end;
$$;

create or replace function public.hunt_save_score(p_player uuid, p_boss text, p_ticket uuid, p_nickname text, p_hunter text)
returns table (time_ms integer, personal_best boolean)
language plpgsql set search_path = '' as $$
begin
  case p_hunter
    when 'greatsword' then return query select * from hunt_rankings.save_score(p_player, p_boss, p_ticket, p_nickname);
    when 'flare' then return query select * from hunt_rankings.flare_save_score(p_player, p_boss, p_ticket, p_nickname);
    when 'reaper' then return query select * from hunt_rankings.reaper_save_score(p_player, p_boss, p_ticket, p_nickname);
    when 'mimic' then return query select * from hunt_rankings.additional_save_score(p_player, p_boss, p_ticket, p_nickname, p_hunter);
    when 'prankster' then return query select * from hunt_rankings.additional_save_score(p_player, p_boss, p_ticket, p_nickname, p_hunter);
    else raise exception 'Invalid hunter';
  end case;
end;
$$;

create or replace function public.hunt_list_scores(p_boss text, p_hunter text)
returns table (nickname text, time_ms integer)
language plpgsql stable set search_path = '' as $$
begin
  case p_hunter
    when 'greatsword' then return query select * from hunt_rankings.list_scores(p_boss);
    when 'flare' then return query select * from hunt_rankings.flare_list_scores(p_boss);
    when 'reaper' then return query select * from hunt_rankings.reaper_list_scores(p_boss);
    when 'mimic' then return query select * from hunt_rankings.additional_list_scores(p_boss, p_hunter);
    when 'prankster' then return query select * from hunt_rankings.additional_list_scores(p_boss, p_hunter);
    else raise exception 'Invalid hunter';
  end case;
end;
$$;

revoke execute on function hunt_rankings.additional_begin_run(uuid,text,text),
  hunt_rankings.additional_finish_run(uuid,text,uuid,text),
  hunt_rankings.additional_save_score(uuid,text,uuid,text,text),
  hunt_rankings.additional_list_scores(text,text) from public, anon, authenticated;
grant execute on function hunt_rankings.additional_begin_run(uuid,text,text),
  hunt_rankings.additional_finish_run(uuid,text,uuid,text),
  hunt_rankings.additional_save_score(uuid,text,uuid,text,text),
  hunt_rankings.additional_list_scores(text,text) to anon;

create or replace function hunt_rankings.monster_player_counts(p_player uuid)
returns table (boss text, player_count bigint)
language sql stable security definer set search_path = '' as $$
  with players as (
    select boss, player_hash from hunt_rankings.runs
    union
    select boss, player_hash from hunt_rankings.flare_runs
    union
    select boss, player_hash from hunt_rankings.scores
    union
    select boss, player_hash from hunt_rankings.flare_scores
    union
    select boss, player_hash from hunt_rankings.reaper_runs
    union
    select boss, player_hash from hunt_rankings.reaper_scores
    union
    select boss, player_hash from hunt_rankings.additional_runs
    union
    select boss, player_hash from hunt_rankings.additional_scores
  )
  select p.boss,
         count(*) filter (where p.player_hash is distinct from sha256(convert_to(p_player::text, 'UTF8')))
  from players p
  group by p.boss;
$$;

notify pgrst, 'reload schema';

commit;
