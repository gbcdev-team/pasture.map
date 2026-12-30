-- 목장 보고 저장 (Supabase SQL Editor에서 한 번 실행, 여러 번 실행해도 안전)
-- 목장·일자별 보고 1건(장소·기도 제목·목원별 출석/결석 사유)을 저장한다.
-- 원칙: 테이블에는 직접 접근 권한이 없고(RLS, 정책 없음) 아래 두 함수로만 읽고 쓴다. 이름은 마스킹된 형태(홍*동)만 다룬다.
--       admin은 전체, 목자(leader)는 자기 seat_ids 목장만. anon에는 아무 권한도 주지 않는다.

create table if not exists public.pasture_map_reports (
  seat_id    text not null,
  report_day date not null,
  place      text not null default '' check (char_length(place) <= 200),
  prayer     text not null default '' check (char_length(prayer) <= 5000),
  members    jsonb not null default '{}'::jsonb check (pg_column_size(members) <= 50000),
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (seat_id, report_day)
);

alter table public.pasture_map_reports enable row level security;
revoke all on public.pasture_map_reports from public, anon, authenticated;

-- 저장(덮어쓰기). 결과 코드: ok (권한이 없으면 42501 예외)
create or replace function public.pasture_map_save_report(
  p_seat text, p_day date, p_place text, p_prayer text, p_members jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
begin
  if r is distinct from 'admin'
     and not (r = 'leader' and p_seat = any (public.pasture_map_seats())) then
    raise exception '보고를 저장할 권한이 없습니다' using errcode = '42501';
  end if;
  -- 공개 원칙: 목원 이름 키는 마스킹된 형태(홍*동)만 허용한다
  if exists (select 1 from jsonb_object_keys(coalesce(p_members, '{}'::jsonb)) k where k not like '%*%') then
    raise exception '마스킹되지 않은 이름이 있습니다' using errcode = '22023';
  end if;
  insert into public.pasture_map_reports (seat_id, report_day, place, prayer, members, updated_by, updated_at)
  values (p_seat, p_day, coalesce(p_place, ''), coalesce(p_prayer, ''),
          coalesce(p_members, '{}'::jsonb), lower(auth.jwt() ->> 'email'), now())
  on conflict (seat_id, report_day) do update
    set place = excluded.place, prayer = excluded.prayer, members = excluded.members,
        updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return 'ok';
end
$$;

-- 불러오기. 저장된 보고가 없으면 0행.
create or replace function public.pasture_map_get_report(p_seat text, p_day date)
returns table (place text, prayer text, members jsonb, updated_at timestamptz)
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
    select t.place, t.prayer, t.members, t.updated_at
    from public.pasture_map_reports t
    where t.seat_id = p_seat and t.report_day = p_day;
end
$$;

revoke execute on function public.pasture_map_save_report(text, date, text, text, jsonb) from public, anon;
grant  execute on function public.pasture_map_save_report(text, date, text, text, jsonb) to authenticated;
revoke execute on function public.pasture_map_get_report(text, date) from public, anon;
grant  execute on function public.pasture_map_get_report(text, date) to authenticated;
