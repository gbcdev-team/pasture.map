-- 좌석 배치도 명단 스키마 (Supabase SQL Editor에서 한 번 실행)
-- 원칙: 목원 이름은 마스킹된 형태(홍*동)로만 저장하고, 목자 이름은 보내지 않는다(좌석ID로 매칭).
-- 같은 DB의 다른 테이블과 구분하려고 모든 객체에 pasture_map_ 접두사를 붙인다.

-- 접근 허용 목록: 여기에 있는 이메일만 명단을 읽는다. admin만 명단을 교체한다.
create table if not exists public.pasture_map_access (
  email text primary key check (email = lower(email)),
  role  text not null default 'viewer' check (role in ('viewer', 'admin'))
);

-- 명단: 한 행 = 목원 한 명
create table if not exists public.pasture_map_roster (
  id            bigint generated always as identity primary key,
  seat_id       text not null,
  member_masked text not null
    check (member_masked like '%*%'), -- 원문 이름 저장 방지
  note          text not null default '',
  updated_at    timestamptz not null default now()
);

alter table public.pasture_map_access enable row level security;
alter table public.pasture_map_roster enable row level security;

-- RLS에 더해 테이블 권한도 최소화: 명단은 누구나 읽기만(공개), 허용 목록은 로그인 사용자만 (쓰기는 아래 함수로만)
revoke all on public.pasture_map_access, public.pasture_map_roster from anon, authenticated;
grant select on public.pasture_map_roster to anon, authenticated;
grant select on public.pasture_map_access to authenticated;

-- 로그인한 사용자의 역할 (허용 목록에 없으면 null)
create or replace function public.pasture_map_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select role from public.pasture_map_access where email = lower(auth.jwt() ->> 'email')
$$;

-- 명단 읽기는 공개 (마스킹된 이름·좌석ID·비고만 저장되어 있음)
drop policy if exists "allowed users read roster" on public.pasture_map_roster;
drop policy if exists "public read roster" on public.pasture_map_roster;
create policy "public read roster" on public.pasture_map_roster
  for select to anon, authenticated using (true);

drop policy if exists "read own access" on public.pasture_map_access;
create policy "read own access" on public.pasture_map_access
  for select to authenticated using (email = lower(auth.jwt() ->> 'email'));

-- 명단 전체 교체 (admin 전용, 한 트랜잭션)
create or replace function public.pasture_map_replace_roster(rows jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare n integer;
begin
  if public.pasture_map_role() is distinct from 'admin' then
    raise exception '명단을 교체할 권한이 없습니다' using errcode = '42501';
  end if;
  delete from public.pasture_map_roster where true;
  insert into public.pasture_map_roster (seat_id, member_masked, note)
  select trim(r ->> 'seat_id'),
         trim(r ->> 'member_masked'),
         coalesce(trim(r ->> 'note'), '')
  from jsonb_array_elements(rows) as r
  where coalesce(trim(r ->> 'seat_id'), '') <> ''
    and coalesce(trim(r ->> 'member_masked'), '') <> '';
  get diagnostics n = row_count;
  return n;
end
$$;

revoke execute on function public.pasture_map_role()                  from public, anon;
revoke execute on function public.pasture_map_replace_roster(jsonb)   from public, anon;
grant  execute on function public.pasture_map_role()                  to authenticated;
grant  execute on function public.pasture_map_replace_roster(jsonb)   to authenticated;

-- QR 출석 기능은 이 파일 다음에 migrations/2026-12-19-attendance.sql, 이어서 2026-12-19-mask-hardening.sql을 실행한다 (leader 역할·출석 테이블·RPC·1글자 이름 마스킹).
