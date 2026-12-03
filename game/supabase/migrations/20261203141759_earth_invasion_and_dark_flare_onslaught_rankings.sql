begin;
set local lock_timeout = '5s';

-- Keep the existing story and onslaught boards. The random encounter
-- 'earth-dark-flare' deliberately has no board; its onslaught replay does.
do $$
declare
  board text;
  rule record;
  earth_boards constant text[] := array[
    'earth-tarunru-duo','earth-dos-pou','earth-wraith','earth-ganmel-trio',
    'earth-tarunru-variant','earth-kaba-waves','earth-utsumania','earth-galdhand',
    'dark-flare-onslaught'
  ];
begin
  foreach board in array array['runs','scores','flare_runs','flare_scores','reaper_runs','reaper_scores','additional_runs','additional_scores']
  loop
    select c.conname, pg_get_expr(c.conbin,c.conrelid) as expression
      into strict rule
      from pg_constraint c
      where c.conrelid=to_regclass('hunt_rankings.'||board) and c.contype='c'
        and c.conkey=array[(select a.attnum from pg_attribute a where a.attrelid=c.conrelid and a.attname='boss' and not a.attisdropped)]::smallint[];
    execute format('alter table hunt_rankings.%I drop constraint %I, add constraint %I check ((%s) or boss = any (%L::text[]))',
      board,rule.conname,rule.conname,rule.expression,earth_boards);
  end loop;

  foreach board in array array['additional_runs','additional_scores']
  loop
    select c.conname, pg_get_expr(c.conbin,c.conrelid) as expression
      into strict rule
      from pg_constraint c
      where c.conrelid=to_regclass('hunt_rankings.'||board) and c.contype='c'
        and c.conkey=array[(select a.attnum from pg_attribute a where a.attrelid=c.conrelid and a.attname='hunter' and not a.attisdropped)]::smallint[];
    execute format('alter table hunt_rankings.%I drop constraint %I, add constraint %I check ((%s) or hunter in (''sniper'',''naganotama''))',
      board,rule.conname,rule.conname,rule.expression);
  end loop;
end;
$$;

-- Extend only the hunter-aware wrappers, retaining existing grants and signatures.
do $$
declare
  wrapper text;
  definition text;
  branch text;
begin
  foreach wrapper in array array[
    'public.hunt_begin_run(uuid,text,text)',
    'public.hunt_finish_run(uuid,text,uuid,text)',
    'public.hunt_save_score(uuid,text,uuid,text,text)',
    'public.hunt_list_scores(text,text)'
  ]
  loop
    definition := pg_get_functiondef(wrapper::regprocedure);
    branch := substring(definition from 'when ''prankster'' then [^\r\n]+');
    if branch is null or position('hunt_rankings.additional_' in branch)=0
      or position('when ''sniper''' in definition)>0 or position('when ''naganotama''' in definition)>0 then
      raise exception 'Unexpected ranking wrapper %',wrapper;
    end if;
    execute replace(definition,branch,branch||E'\n    '||replace(branch,'''prankster''','''sniper''')||E'\n    '||replace(branch,'''prankster''','''naganotama'''));
  end loop;
end;
$$;

commit;
