-- 저장된 목장 보고의 일자 목록 (Supabase SQL Editor에서 한 번 실행, 여러 번 실행해도 안전)
-- 2026-12-30-reports.sql 이후에 실행한다. 내용은 돌려주지 않고 일자·저장 시각만 최신순으로 준다.
-- admin은 전체, 목자(leader)는 자기 seat_ids 목장만.

create or replace function public.pasture_map_list_reports(p_seat text)
returns table (report_day date, updated_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
begin
  if r is distinct from 'admin'
     and not (r = 'leader' and p_seat = any (public.pasture_map_seats())) then
    raise exception '보고를 열람할 권한이 없습니다' using errcode = '42501';
  end if;
  return query
    select t.report_day, t.updated_at
    from public.pasture_map_reports t
    where t.seat_id = p_seat
    order by t.report_day desc
    limit 200;
end
$$;

revoke execute on function public.pasture_map_list_reports(text) from public, anon;
grant  execute on function public.pasture_map_list_reports(text) to authenticated;
