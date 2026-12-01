begin;

-- Extend the existing boss allowlists for all hunter boards.
do $$
declare
  board text;
  rule record;
begin
  foreach board in array array['runs', 'scores', 'flare_runs', 'flare_scores', 'reaper_runs', 'reaper_scores', 'additional_runs', 'additional_scores']
  loop
    select c.conname, pg_get_expr(c.conbin, c.conrelid) as expression
      into strict rule
      from pg_constraint c
      where c.conrelid = to_regclass('hunt_rankings.' || board)
        and c.contype = 'c'
        and c.conkey = array[(
          select a.attnum from pg_attribute a
          where a.attrelid = c.conrelid and a.attname = 'boss' and not a.attisdropped
        )]::smallint[];
    execute format(
      'alter table hunt_rankings.%I drop constraint %I, add constraint %I check ((%s) or boss = %L)',
      board, rule.conname, rule.conname, rule.expression, 'revotenshi-veteran'
    );
  end loop;
end;
$$;

commit;
