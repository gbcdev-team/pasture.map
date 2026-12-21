-- 목자·admin의 출석 수정 (Supabase SQL Editor에서 한 번 실행, 여러 번 실행해도 안전)
-- 목원이 다른 목원 이름을 잘못 눌렀을 때 취소하거나, 누락된 출석을 추가한다.
-- 원칙: 테이블에는 여전히 직접 쓰기 권한이 없고, 이 함수로만 고친다. 이름은 마스킹된 형태(홍*동)만 다룬다.
--       admin은 전체, 목자(leader)는 자기 seat_ids 목장만.

-- 결과 코드: ok · dup · none · wrong_seat · unknown_member (권한이 없으면 42501 예외)
create or replace function public.pasture_map_set_attendance(
  p_session uuid, p_seat text, p_member text, p_present boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
  s public.pasture_map_sessions%rowtype;
  n integer;
begin
  if r is distinct from 'admin'
     and not (r = 'leader' and p_seat = any (public.pasture_map_seats())) then
    raise exception '출석을 수정할 권한이 없습니다' using errcode = '42501';
  end if;
  select * into s from public.pasture_map_sessions where id = p_session;
  if not found or (s.seat_id is not null and s.seat_id <> p_seat) then return 'wrong_seat'; end if;

  if p_present then
    if not exists (
      select 1 from public.pasture_map_roster where seat_id = p_seat and member_masked = p_member
    ) then return 'unknown_member'; end if;
    insert into public.pasture_map_attendance (session_id, seat_id, member_masked)
    values (p_session, p_seat, p_member)
    on conflict do nothing;
  else
    delete from public.pasture_map_attendance
    where session_id = p_session and seat_id = p_seat and member_masked = p_member;
  end if;
  get diagnostics n = row_count;
  return case when n = 1 then 'ok' when p_present then 'dup' else 'none' end;
end
$$;

revoke execute on function public.pasture_map_set_attendance(uuid, text, text, boolean) from public, anon;
grant  execute on function public.pasture_map_set_attendance(uuid, text, text, boolean) to authenticated;
