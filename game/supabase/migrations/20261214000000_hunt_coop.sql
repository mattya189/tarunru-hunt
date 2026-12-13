-- Anonymous room capabilities. No access to progression, scores, or run tickets.
create schema hunt_coop;
revoke all on schema hunt_coop from public, anon, authenticated;
create table hunt_coop.rooms (
 id uuid primary key default gen_random_uuid(), host uuid not null,
 version text not null, mode text not null, grade text not null, listed boolean not null,
 started boolean not null default false, created timestamptz not null default now(),
 expires timestamptz not null default now()+interval '45 seconds'
);
create index coop_queue on hunt_coop.rooms(version,mode,grade,created) where listed and not started;
create index coop_expiry on hunt_coop.rooms(expires);
create table hunt_coop.members (
 id uuid primary key, room uuid not null references hunt_coop.rooms on delete cascade,
 token bytea unique not null, profile jsonb not null, eligible text[] not null, ready boolean not null default false,
 joined timestamptz not null default now(), seen timestamptz not null default now(),
 turn_at timestamptz, generation uuid, offer jsonb, answer jsonb, signal_until timestamptz
);
create index coop_members on hunt_coop.members(room);
create table hunt_coop.limits (client bytea primary key, stamp timestamptz not null, n int not null);
alter table hunt_coop.rooms enable row level security;
alter table hunt_coop.members enable row level security;
alter table hunt_coop.limits enable row level security;
revoke all on all tables in schema hunt_coop from public, anon, authenticated;

create function hunt_coop.pool(rid uuid) returns text[] language sql stable set search_path='' as $$
 select array(select x from hunt_coop.members m cross join lateral unnest(m.eligible) x
   where m.room=rid group by x having count(distinct m.id)=(select count(*) from hunt_coop.members where room=rid) order by x)
$$;
revoke all on function hunt_coop.pool(uuid) from public, anon, authenticated;

create function public.hunt_coop_v1(p_token uuid,p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 token_hash bytea := sha256(convert_to(p_token::text,'UTF8'));
 me hunt_coop.members;
 r hunt_coop.rooms;
 pid uuid := gen_random_uuid();
 rid uuid := (p_data->>'room')::uuid;
 peer uuid := (p_data->>'peer')::uuid;
 ids text[];
 ver text := p_data->>'version';
 kind text := p_data->>'mode';
 req_grade text := p_data->>'grade';
 client_hash bytea;
 hits int;
begin
 if p_token is null or p_action is null or p_data is null or octet_length(p_data::text)>49152 then raise exception 'invalid request'; end if;
 if p_action='join' then
   if ver is null or length(ver) not between 1 and 64 or coalesce(kind,'') not in ('random','raid')
    or coalesce(req_grade,'') not in ('all','1','2','3','4','emperor') or coalesce(jsonb_typeof(p_data->'profile'),'')<>'object'
    or octet_length((p_data->'profile')::text)>360 or coalesce(jsonb_typeof(p_data->'ids'),'')<>'array' then raise exception 'invalid profile'; end if;
   ids:=array(select distinct value from jsonb_array_elements_text(p_data->'ids') where length(value) between 1 and 96);
   if cardinality(ids)=0 then raise exception 'no common target'; end if;
   client_hash:=sha256(convert_to(coalesce(current_setting('request.headers',true)::jsonb->>'cf-connecting-ip',
     current_setting('request.headers',true)::jsonb->>'x-real-ip','unknown')||current_date::text,'UTF8'));
   insert into hunt_coop.limits as l values(client_hash,now(),1) on conflict(client) do update
     set n=case when l.stamp<now()-interval '1 minute' then 1 else l.n+1 end,
         stamp=case when l.stamp<now()-interval '1 minute' then now() else l.stamp end returning n into hits;
   if hits>60 then raise exception 'too many joins'; end if;
   delete from hunt_coop.limits where stamp<now()-interval '1 day';
   delete from hunt_coop.rooms where expires<now();
   update hunt_coop.members set offer=null,answer=null,signal_until=null where signal_until<now();
   -- Serialize admission only, including the empty queue case.
   perform pg_advisory_xact_lock(hashtextextended(ver||':'||kind||':'||req_grade,0));
   select * into me from hunt_coop.members where token=token_hash;
   if me.id is null then
     if rid is not null or (p_data->>'listed')::boolean then
       select * into r from hunt_coop.rooms q where q.version=ver and q.mode=kind and q.grade=req_grade and not q.started
         and q.expires>now() and (case when rid is null then q.listed else q.id=rid end)
         and (select count(*) from hunt_coop.members m where m.room=q.id)<4
         and hunt_coop.pool(q.id) && ids order by q.created limit 1 for update;
     end if;
     if r.id is null then
       if rid is not null then raise exception 'room unavailable'; end if;
       insert into hunt_coop.rooms(host,version,mode,grade,listed) values(pid,ver,kind,req_grade,coalesce((p_data->>'listed')::boolean,false)) returning * into r;
     end if;
     insert into hunt_coop.members(id,room,token,profile,eligible) values(pid,r.id,token_hash,p_data->'profile',ids) returning * into me;
   end if;
 else
   select * into me from hunt_coop.members where token=token_hash;
 end if;
 if me.id is null or me.seen<now()-interval '45 seconds' then raise exception 'session expired'; end if;
 select * into r from hunt_coop.rooms where id=me.room and expires>now() for update;
 if r.id is null or not exists(select from hunt_coop.members where id=me.id) then raise exception 'room closed'; end if;
 if p_action='leave' then
   if r.host=me.id then delete from hunt_coop.rooms where id=r.id;
   else delete from hunt_coop.members where id=me.id; end if;
   return '{}';
 end if;
 if r.host=me.id then
   update hunt_coop.rooms set expires=now()+interval '45 seconds' where id=r.id;
   delete from hunt_coop.members where room=r.id and id<>me.id and seen<now()-interval '45 seconds';
 end if;
 update hunt_coop.members set seen=now() where id=me.id;
 if p_action='ready' and not r.started then
   update hunt_coop.members set ready=(p_data->>'ready')::boolean where id=me.id;
 elsif p_action='start' and r.host=me.id and not r.started then
   if (select count(*) from hunt_coop.members where room=r.id)<2
    or exists(select from hunt_coop.members where room=r.id and (not ready or seen<now()-interval '20 seconds'))
    or (select array_agg(id order by id) from hunt_coop.members where room=r.id) is distinct from
       (select array_agg(value::uuid order by value::uuid) from jsonb_array_elements_text(p_data->'members'))
    then raise exception 'party changed'; end if;
   update hunt_coop.rooms set started=true where id=r.id returning * into r;
 elsif p_action='offer' and r.host=me.id and peer<>me.id then
   update hunt_coop.members set generation=(p_data->>'generation')::uuid, offer=p_data->'signal',answer=null,
     signal_until=now()+interval '30 seconds' where id=peer and room=r.id;
   return '{}';
 elsif p_action='answer' and r.host<>me.id then
   update hunt_coop.members set answer=p_data->'signal' where id=me.id and generation=(p_data->>'generation')::uuid and signal_until>now();
   return '{}';
 elsif p_action='connected' and r.host=me.id then
   update hunt_coop.members set offer=null,answer=null,signal_until=null where id=peer and room=r.id and generation=(p_data->>'generation')::uuid;
   return '{}';
 elsif p_action='turn' then
   if me.turn_at>now()-interval '2 minutes' or (select count(*) from hunt_coop.members where room=r.id)<2 then raise exception 'turn unavailable'; end if;
   update hunt_coop.members set turn_at=now() where id=me.id;
   return jsonb_build_object('id',me.id);
 elsif p_action not in ('poll','join') then raise exception 'invalid action'; end if;
 return jsonb_build_object('room',r.id,'host',r.host,'self',me.id,'started',r.started,
   'pool',case when not r.started then hunt_coop.pool(r.id) end,
   'members',(select jsonb_agg(jsonb_build_object('id',id,'profile',profile,'ready',ready,
     'generation',case when id=me.id or me.id=r.host then generation end,
     'signal',case when signal_until>now() then case when me.id=r.host then answer when id=me.id then offer end end)
     order by (id=r.host) desc, joined,id) from hunt_coop.members where room=r.id));
end $$;
revoke all on function public.hunt_coop_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.hunt_coop_v1(uuid,text,jsonb) to anon;
