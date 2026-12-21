-- 목자는 출석 QR을 하루(한국 시간 기준)에 목장당 한 번만 만들 수 있다. admin은 제한이 없다.
-- Supabase SQL Editor에서 실행, 여러 번 실행해도 안전. 이미 만든 QR이 있으면 오류 코드 PM001을 돌려준다.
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
  if r = 'leader' and exists (
    select 1 from public.pasture_map_sessions s
    where s.seat_id = p_seat
      and (s.created_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date
  ) then
    raise exception '오늘은 이미 출석 QR을 만들었습니다' using errcode = 'PM001';
  end if;
  return query
    insert into public.pasture_map_sessions (token, label, expires_at, seat_id, created_by)
    values (t, coalesce(trim(p_label), ''), now() + make_interval(mins => m), p_seat,
            coalesce(lower(auth.jwt() ->> 'email'), ''))
    returning id, pasture_map_sessions.token, pasture_map_sessions.expires_at;
end
$$;
