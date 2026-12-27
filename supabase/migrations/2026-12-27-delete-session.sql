-- 잘못 만든 출석 QR(세션) 삭제 (Supabase SQL Editor에서 한 번 실행, 여러 번 실행해도 안전)
-- 출석 히스토리의 날짜는 세션 생성일에서 나오므로, 불필요한 날짜의 QR은 세션을 지워야 목록에서 사라진다.
-- 원칙: 테이블에는 여전히 직접 delete 권한이 없고, 이 함수로만 지운다. 이름은 다루지 않는다.
--       admin은 모든 세션, 목자(leader)는 자기가 만든 세션만. 출석 기록이 1건이라도 있으면 지우지 않는다.

-- 결과 코드: ok · invalid · forbidden · has_attendance (권한이 없으면 42501 예외)
create or replace function public.pasture_map_delete_session(p_session uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
  s public.pasture_map_sessions%rowtype;
begin
  if r is null or r not in ('admin', 'leader') then
    raise exception '출석을 삭제할 권한이 없습니다' using errcode = '42501';
  end if;
  select * into s from public.pasture_map_sessions where id = p_session;
  if not found then return 'invalid'; end if;
  if r = 'leader' and s.created_by is distinct from lower(auth.jwt() ->> 'email') then
    return 'forbidden';
  end if;
  if exists (select 1 from public.pasture_map_attendance where session_id = p_session) then
    return 'has_attendance';
  end if;
  delete from public.pasture_map_sessions where id = p_session;
  return 'ok';
end
$$;

revoke execute on function public.pasture_map_delete_session(uuid) from public, anon;
grant  execute on function public.pasture_map_delete_session(uuid) to authenticated;
