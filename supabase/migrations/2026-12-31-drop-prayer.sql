-- 목장 보고에서 기도 제목(prayer) 열 제거 (Supabase SQL Editor에서 한 번 실행, 여러 번 실행해도 안전)
-- 2026-12-31 사용자 결정: 기도 제목은 서버에 두지 않고 브라우저 IndexedDB에만 저장한다.
-- 2026-12-30-reports.sql 이후에 실행한다. 이 파일을 실행한 뒤에는 2026-12-30-reports.sql을 다시 실행하지 않는다 (prayer 열·옛 함수가 되살아난다).
-- 순서: 옛 함수 제거 → prayer를 쓰지 않는 새 함수 생성 → 열 삭제. 실행하면 prayer 값은 영구 삭제된다.

begin;

drop function if exists public.pasture_map_save_report(text, date, text, text, jsonb);
drop function if exists public.pasture_map_get_report(text, date);

-- 저장(덮어쓰기). 결과 코드: ok (권한이 없으면 42501 예외)
create or replace function public.pasture_map_save_report(
  p_seat text, p_day date, p_place text, p_members jsonb)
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
  insert into public.pasture_map_reports (seat_id, report_day, place, members, updated_by, updated_at)
  values (p_seat, p_day, coalesce(p_place, ''),
          coalesce(p_members, '{}'::jsonb), lower(auth.jwt() ->> 'email'), now())
  on conflict (seat_id, report_day) do update
    set place = excluded.place, members = excluded.members,
        updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return 'ok';
end
$$;

-- 불러오기. 저장된 보고가 없으면 0행.
create or replace function public.pasture_map_get_report(p_seat text, p_day date)
returns table (place text, members jsonb, updated_at timestamptz)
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
    select t.place, t.members, t.updated_at
    from public.pasture_map_reports t
    where t.seat_id = p_seat and t.report_day = p_day;
end
$$;

revoke execute on function public.pasture_map_save_report(text, date, text, jsonb) from public, anon;
grant  execute on function public.pasture_map_save_report(text, date, text, jsonb) to authenticated;
revoke execute on function public.pasture_map_get_report(text, date) from public, anon;
grant  execute on function public.pasture_map_get_report(text, date) to authenticated;

alter table public.pasture_map_reports drop column if exists prayer;

commit;
