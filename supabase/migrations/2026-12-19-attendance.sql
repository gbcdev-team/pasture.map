-- QR 출석 (Supabase SQL Editor에서 한 번 실행, 여러 번 실행해도 안전)
-- 원칙: 출석 이름도 마스킹된 형태(홍*동)로만 저장한다. anon은 테이블에 접근하지 못하고
--       pasture_map_check_in() 실행만 가능하다. 열람은 로그인한 admin(전체)·leader(담당 좌석)만.

-- 허용 목록: leader 역할과 담당 좌석ID 목록 추가
alter table public.pasture_map_access add column if not exists seat_ids text[] not null default '{}';
alter table public.pasture_map_access drop constraint if exists pasture_map_access_role_check;
alter table public.pasture_map_access
  add constraint pasture_map_access_role_check check (role in ('viewer', 'admin', 'leader'));

-- 출석 세션: 예배마다 admin이, 목장 모임마다 목자가 만든다. token은 QR에만 담기고 테이블에서는 읽을 수 없다.
-- seat_id가 있으면 그 목장 전용 세션(null이면 전체 목장용, admin만 만든다). created_by는 만든 사람 이메일.
create table if not exists public.pasture_map_sessions (
  id         uuid primary key default gen_random_uuid(),
  token      text not null unique,
  label      text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.pasture_map_sessions add column if not exists seat_id text;
alter table public.pasture_map_sessions add column if not exists created_by text not null default '';

-- 출석: 한 행 = 한 세션의 한 명
create table if not exists public.pasture_map_attendance (
  id            bigint generated always as identity primary key,
  session_id    uuid not null references public.pasture_map_sessions (id) on delete cascade,
  seat_id       text not null,
  member_masked text not null
    check (char_length(member_masked) < 2 or member_masked like '%*%'), -- 원문 이름 저장 방지
  checked_at    timestamptz not null default now(),
  unique (session_id, seat_id, member_masked)
);

alter table public.pasture_map_sessions enable row level security;
alter table public.pasture_map_attendance enable row level security;

-- 테이블 권한: anon은 없음. 로그인 사용자는 읽기만(token 열 제외), 쓰기는 아래 함수로만.
revoke all on public.pasture_map_sessions, public.pasture_map_attendance from anon, authenticated;
grant select (id, label, created_at, expires_at, seat_id) on public.pasture_map_sessions to authenticated;
grant select on public.pasture_map_attendance to authenticated;

-- 로그인한 사용자의 담당 좌석ID (허용 목록에 없으면 빈 배열)
create or replace function public.pasture_map_seats()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select seat_ids from public.pasture_map_access where email = lower(auth.jwt() ->> 'email')),
    '{}')
$$;

drop policy if exists "staff read sessions" on public.pasture_map_sessions;
create policy "staff read sessions" on public.pasture_map_sessions
  for select to authenticated
  using (
    public.pasture_map_role() = 'admin'
    or (public.pasture_map_role() = 'leader'
        and (seat_id is null or seat_id = any (public.pasture_map_seats())))
  );

drop policy if exists "staff read attendance" on public.pasture_map_attendance;
create policy "staff read attendance" on public.pasture_map_attendance
  for select to authenticated
  using (
    public.pasture_map_role() = 'admin'
    or (public.pasture_map_role() = 'leader' and seat_id = any (public.pasture_map_seats()))
  );

-- 출석 세션 시작. admin은 전체(p_seat null) 또는 한 목장, 목자는 자기 담당 목장만. 토큰은 반환값으로만 전달된다.
drop function if exists public.pasture_map_start_session(integer, text);
create or replace function public.pasture_map_start_session(p_minutes integer, p_label text, p_seat text default null)
returns table (session_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
  t text := left(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 40);
  m integer := least(greatest(coalesce(p_minutes, 180), 5), 720);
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

-- 출석 세션 즉시 종료. admin은 모든 세션, 목자는 자기가 만든 세션만.
create or replace function public.pasture_map_end_session(p_session uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r text := public.pasture_map_role();
begin
  if r is null or r not in ('admin', 'leader') then
    raise exception '출석을 종료할 권한이 없습니다' using errcode = '42501';
  end if;
  update public.pasture_map_sessions set expires_at = now()
  where id = p_session and expires_at > now()
    and (r = 'admin' or created_by = lower(auth.jwt() ->> 'email'));
end
$$;

-- 출석 체크 (anon 가능). 결과 코드: ok · dup · expired · invalid · wrong_seat · unknown_member
create or replace function public.pasture_map_check_in(p_token text, p_seat text, p_member text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s public.pasture_map_sessions%rowtype;
  n integer;
begin
  select * into s from public.pasture_map_sessions where token = p_token;
  if not found then return 'invalid'; end if;
  if s.expires_at <= now() then return 'expired'; end if;
  if s.seat_id is not null and s.seat_id <> p_seat then return 'wrong_seat'; end if;
  if not exists (
    select 1 from public.pasture_map_roster where seat_id = p_seat and member_masked = p_member
  ) then return 'unknown_member'; end if;
  insert into public.pasture_map_attendance (session_id, seat_id, member_masked)
  values (s.id, p_seat, p_member)
  on conflict do nothing;
  get diagnostics n = row_count;
  return case when n = 1 then 'ok' else 'dup' end;
end
$$;

revoke execute on function public.pasture_map_seats()                         from public, anon;
revoke execute on function public.pasture_map_start_session(integer, text, text) from public, anon;
revoke execute on function public.pasture_map_end_session(uuid)               from public, anon;
revoke execute on function public.pasture_map_check_in(text, text, text)      from public;
grant  execute on function public.pasture_map_seats()                         to authenticated;
grant  execute on function public.pasture_map_start_session(integer, text, text) to authenticated;
grant  execute on function public.pasture_map_end_session(uuid)               to authenticated;
grant  execute on function public.pasture_map_check_in(text, text, text)      to anon, authenticated;
