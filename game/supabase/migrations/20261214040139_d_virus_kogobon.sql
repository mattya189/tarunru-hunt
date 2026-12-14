begin;
set local lock_timeout = '5s';
-- Extend only the two current boards. Keep the original boss-domain expression.
do $$
declare tbl text; rule record;
begin
  foreach tbl in array array['v2_runs','v2_scores'] loop
    select c.conname, pg_get_expr(c.conbin,c.conrelid) as expression into strict rule
      from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attname='boss'
      where c.conrelid=to_regclass('hunt_rankings.'||tbl) and c.contype='c'
        and c.conkey=array[a.attnum]::smallint[];
    if position('''kogobon-d-infected''' in rule.expression)=0 then
      execute format('alter table hunt_rankings.%I drop constraint %I, add constraint %I check ((%s) or boss = %L)',
        tbl,rule.conname,rule.conname,rule.expression,'kogobon-d-infected');
    end if;
  end loop;
end $$;
commit;
