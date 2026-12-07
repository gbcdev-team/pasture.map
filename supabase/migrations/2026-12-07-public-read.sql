-- 이미 schema.sql을 실행한 프로젝트용: 명단 읽기를 로그인 없이 공개로 전환 (SQL Editor에서 한 번 실행)
-- 쓰기(pasture_map_replace_roster)와 허용 목록(pasture_map_access)은 그대로 admin·로그인 사용자 전용이다.
grant select on public.pasture_map_roster to anon;

drop policy if exists "allowed users read roster" on public.pasture_map_roster;
drop policy if exists "public read roster" on public.pasture_map_roster;
create policy "public read roster" on public.pasture_map_roster
  for select to anon, authenticated using (true);
