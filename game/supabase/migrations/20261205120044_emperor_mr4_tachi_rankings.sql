begin;
set local lock_timeout = '5s';

-- Keep previous boards and allow one separate board for each MR4 encounter.
do $$
declare
  tbl text;
  col text;
  rule record;
  mr4_boards constant text[] := array[
    'emperor-mr4-shore-trio', 'emperor-mr4-makua', 'emperor-mr4-mascute',
    'emperor-mr4-enen', 'emperor-mr4-raven', 'emperor-mr4-dokudoku',
    'emperor-mr4-shore-duo', 'emperor-mr4-temple-paper', 'emperor-mr4-heian-duo',
    'emperor-mr4-jungle-wings', 'emperor-mr4-momimomi'
  ];
begin
  foreach tbl in array array['runs','scores','flare_runs','flare_scores',
    'reaper_runs','reaper_scores','additional_runs','additional_scores']
  loop
    foreach col in array (case when tbl in ('additional_runs','additional_scores')
      then array['boss','hunter'] else array['boss'] end)
    loop
      select c.conname, pg_get_expr(c.conbin,c.conrelid) as expression
        into strict rule
      from pg_constraint c
      join pg_attribute a on a.attrelid=c.conrelid and a.attname=col and not a.attisdropped
      where c.conrelid=to_regclass('hunt_rankings.'||tbl) and c.contype='c'
        and c.conkey=array[a.attnum]::smallint[];
      if col='boss' and position('emperor-mr4-momimomi' in rule.expression)=0 then
        execute format('alter table hunt_rankings.%I drop constraint %I, add constraint %I check ((%s) or boss = any (%L::text[]))',
          tbl,rule.conname,rule.conname,rule.expression,mr4_boards);
      elsif col='hunter' and position('''tachi''' in rule.expression)=0 then
        execute format('alter table hunt_rankings.%I drop constraint %I, add constraint %I check ((%s) or hunter = ''tachi'')',
          tbl,rule.conname,rule.conname,rule.expression);
      end if;
    end loop;
  end loop;
end;
$$;

-- Route the new hunter through the existing timing, saving and listing logic.
do $$
declare
  wrapper text;
  definition text;
  branch text;
begin
  foreach wrapper in array array[
    'public.hunt_begin_run(uuid,text,text)', 'public.hunt_finish_run(uuid,text,uuid,text)',
    'public.hunt_save_score(uuid,text,uuid,text,text)', 'public.hunt_list_scores(text,text)'
  ]
  loop
    definition := pg_get_functiondef(wrapper::regprocedure);
    if position('when ''tachi''' in definition)>0 then continue; end if;
    branch := substring(definition from 'when ''prankster'' then [^\r\n]+');
    if branch is null or position('hunt_rankings.additional_' in branch)=0 then
      raise exception 'Unexpected ranking wrapper %',wrapper;
    end if;
    execute replace(definition,branch,branch||E'\n    '||replace(branch,'''prankster''','''tachi'''));
  end loop;
end;
$$;

commit;
