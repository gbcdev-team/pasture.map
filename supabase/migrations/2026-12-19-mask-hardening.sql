-- 1글자 이름 마스킹 + 출석 종료 실패 알림 (Supabase SQL Editor에서 실행, 여러 번 실행해도 안전)
-- 2026-12-19-attendance.sql 다음에 실행한다.

-- 1) 원문 1글자 이름을 '*'로 바꾼다 (앱의 maskName()이 1글자도 가리도록 바뀌었다)
update public.pasture_map_roster
   set member_masked = '*'
 where member_masked not like '%*%';

-- 출석: 같은 세션·좌석에 이미 '*'가 있으면 중복이므로 지우고, 나머지는 '*'로 바꾼다
delete from public.pasture_map_attendance a
 where a.member_masked not like '%*%'
   and exists (
     select 1 from public.pasture_map_attendance b
      where b.session_id = a.session_id and b.seat_id = a.seat_id and b.member_masked = '*'
   );
update public.pasture_map_attendance set member_masked = '*' where member_masked not like '%*%';

-- 2) 제약: 마스킹된 이름('*' 포함)만 저장한다 (2글자 미만 예외 제거)
alter table public.pasture_map_roster drop constraint if exists pasture_map_roster_member_masked_check;
alter table public.pasture_map_roster add constraint pasture_map_roster_member_masked_check
  check (member_masked like '%*%');
alter table public.pasture_map_attendance drop constraint if exists pasture_map_attendance_member_masked_check;
alter table public.pasture_map_attendance add constraint pasture_map_attendance_member_masked_check
  check (member_masked like '%*%');

-- 3) 출석 종료: 권한이 없거나 이미 끝난 세션이면 조용히 넘어가지 않고 오류를 낸다
create or replace function public.pasture_map_end_session(p_session uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
  n integer;
begin
  if r is null or r not in ('admin', 'leader') then
    raise exception '출석을 종료할 권한이 없습니다' using errcode = '42501';
  end if;
  update public.pasture_map_sessions set expires_at = now()
  where id = p_session and expires_at > now()
    and (r = 'admin' or created_by = lower(auth.jwt() ->> 'email'));
  get diagnostics n = row_count;
  if n = 0 then
    raise exception '종료할 수 없는 세션입니다' using errcode = 'P0002';
  end if;
end
$$;
