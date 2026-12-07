-- 좌석 배치도 명단 스키마 (Supabase SQL Editor에서 한 번 실행)
-- 원칙: 목원 이름은 마스킹된 형태(홍*동)로만 저장하고, 목자 이름은 보내지 않는다(좌석ID로 매칭).
--       leader 열은 쓰지 않는다(항상 null).

-- 접근 허용 목록: 여기에 있는 이메일만 명단을 읽는다. admin만 명단을 교체한다.
create table if not exists public.roster_access (
  email text primary key check (email = lower(email)),
  role  text not null default 'viewer' check (role in ('viewer', 'admin'))
);

-- 명단: 한 행 = 목원 한 명
create table if not exists public.roster (
  id            bigint generated always as identity primary key,
  seat_id       text,
  leader        text,
  member_masked text not null
    check (char_length(member_masked) < 2 or member_masked like '%*%'), -- 원문 이름 저장 방지
  note          text not null default '',
  updated_at    timestamptz not null default now()
);

alter table public.roster_access enable row level security;
alter table public.roster        enable row level security;

-- 로그인한 사용자의 역할 (허용 목록에 없으면 null)
create or replace function public.roster_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select role from public.roster_access where email = lower(auth.jwt() ->> 'email')
$$;

drop policy if exists "allowed users read roster" on public.roster;
create policy "allowed users read roster" on public.roster
  for select to authenticated using (public.roster_role() is not null);

drop policy if exists "read own access" on public.roster_access;
create policy "read own access" on public.roster_access
  for select to authenticated using (email = lower(auth.jwt() ->> 'email'));

-- 명단 전체 교체 (admin 전용, 한 트랜잭션)
create or replace function public.replace_roster(rows jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare n integer;
begin
  if public.roster_role() is distinct from 'admin' then
    raise exception '명단을 교체할 권한이 없습니다' using errcode = '42501';
  end if;
  delete from public.roster where true;
  insert into public.roster (seat_id, leader, member_masked, note)
  select nullif(trim(r ->> 'seat_id'), ''),
         nullif(trim(r ->> 'leader'), ''),
         trim(r ->> 'member_masked'),
         coalesce(trim(r ->> 'note'), '')
  from jsonb_array_elements(rows) as r
  where coalesce(trim(r ->> 'member_masked'), '') <> '';
  get diagnostics n = row_count;
  return n;
end
$$;

revoke execute on function public.roster_role()        from public, anon;
revoke execute on function public.replace_roster(jsonb) from public, anon;
grant  execute on function public.roster_role()        to authenticated;
grant  execute on function public.replace_roster(jsonb) to authenticated;
