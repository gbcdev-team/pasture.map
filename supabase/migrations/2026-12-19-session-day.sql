-- 출석 세션 최대 유효 시간을 12시간 → 24시간으로 늘린다 (주일 하루 동안 유효한 QR용).
-- 앱은 만든 시점부터 당일 자정까지의 분을 보낸다. Supabase SQL Editor에서 실행, 여러 번 실행해도 안전.
create or replace function public.pasture_map_start_session(p_minutes integer, p_label text, p_seat text default null)
returns table (session_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
  t text := left(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 40);
  m integer := least(greatest(coalesce(p_minutes, 180), 5), 1440);
begin
  if r is distinct from 'admin'
     and not (r = 'leader' and p_seat is not null and p_seat = any (public.pasture_map_seats())) then
    raise exception '출석을 시작할 권한이 없습니다' using errcode = '42501';
  end if;
  return query
    insert into public.pasture_map_sessions (token, label, expires_at, seat_id, created_by)
    values (t, coalesce(trim(p_label), ''), now() + make_interval(mins => m), p_seat,
            coalesce(lower(auth.jwt() ->> 'email'), ''))
    returning id, pasture_map_sessions.token, pasture_map_sessions.expires_at;
end
$$;
