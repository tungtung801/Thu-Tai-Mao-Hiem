-- =====================================================================
--  THỬ TÀI MẠO HIỂM — Supabase schema
--  Chạy toàn bộ file này trong Supabase → SQL Editor → New query → Run.
--  An toàn khi chạy lại (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensions
-- ---------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. ROOMS — một dòng cho mỗi phòng chơi
-- ---------------------------------------------------------------------
create table if not exists public.rooms (
  id                      uuid primary key default gen_random_uuid(),
  code                    text        not null unique,                     -- mã 6 ký tự
  owner_token             text        not null,                            -- bí mật của chủ phòng (không gửi cho người chơi)
  status                  text        not null default 'waiting'
                          check (status in ('waiting', 'playing', 'finished')),
  current_turn_player_id  uuid,                                            -- players.id đang giữ lượt
  active_tile_id          integer,                                         -- ô số đang mở (1..N)
  turn_phase              text        not null default 'selecting_tile'
                          check (turn_phase in ('selecting_tile','answering','choosing_risk','drawing_card','stealing','game_over')),
  pending_default_points  integer     not null default 0,                  -- điểm 1-3 của lần trả lời đúng
  questions_json          jsonb       not null default '{"title":"","questions":[]}'::jsonb,
  opened_tiles            integer[]   not null default '{}',               -- các ô đã mở
  created_at              timestamptz not null default now(),

  -- cấu hình phòng (từ trang /owner)
  title                   text        not null default 'Thử tài mạo hiểm',
  max_players             integer     not null default 30,
  team_count              integer     not null default 6,
  total_rounds            integer     not null default 5,
  question_seconds        integer     not null default 30,

  -- trạng thái lượt bổ sung (giúp mọi màn hình đọc được cùng một nguồn sự thật)
  correct_index           integer,                                         -- đáp án đúng của ô đang mở
  last_choice             text check (last_choice in ('safe','risky')),
  doubled_for_player      uuid,
  extra_turn_player_id    uuid,
  turn_number             bigint      not null default 0,                  -- KHOÁ CHỐNG RACE CONDITION
  turns_completed         integer     not null default 0,                  -- số lượt đã hoàn thành (tính ROUND)
  deck                    jsonb       not null default '[]'::jsonb,        -- bộ bài hữu hạn đã xào Fisher-Yates
  run_points              integer     not null default 0,                  -- điểm đang giữ khi mạo hiểm
  last_card               jsonb,                                           -- lá bài vừa rút (hiển thị cho tất cả)
  notice_text             text,                                            -- toast dùng chung
  notice_tone             text check (notice_tone in ('good','bad','info','gold')),
  notice_at               timestamptz,
  turn_started_at         timestamptz not null default now(),              -- đồng hồ đếm ngược chung
  reveal_at               timestamptz                                      -- hiện đáp án đúng trước khi chuyển lượt
);

alter table public.rooms add column if not exists turns_completed integer not null default 0;
alter table public.rooms add column if not exists deck jsonb not null default '[]'::jsonb;

create index if not exists rooms_code_idx on public.rooms (code);

-- ---------------------------------------------------------------------
-- 2. PLAYERS — người chơi / đội trong một phòng
-- ---------------------------------------------------------------------
create table if not exists public.players (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid        not null references public.rooms (id) on delete cascade,
  name        text        not null check (length(btrim(name)) between 1 and 24),
  score       integer     not null default 0 check (score >= 0),
  turn_order  integer     not null default 0,
  buffs       jsonb       not null default '[]'::jsonb,   -- ví dụ ["shield","double","extraTurn"]
  is_online   boolean     not null default true,
  joined_at   timestamptz not null default now(),
  -- tên không trùng trong cùng một phòng
  constraint players_unique_name_per_room unique (room_id, name)
);

create index if not exists players_room_idx on public.players (room_id, turn_order);

-- ---------------------------------------------------------------------
-- 3. GAME_LOGS — lịch sử hành động (toast realtime + bảng giám sát của host)
-- ---------------------------------------------------------------------
create table if not exists public.game_logs (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid        not null references public.rooms (id) on delete cascade,
  player_id   uuid,
  player_name text,
  action      text        not null,                        -- open_tile | answer_correct | safe | risky | card_points | trap_hit | steal | ...
  message     text        not null,
  tone        text        not null default 'info'
              check (tone in ('good','bad','info','gold')),
  created_at  timestamptz not null default now()
);

create index if not exists game_logs_room_idx on public.game_logs (room_id, created_at desc);

-- ---------------------------------------------------------------------
-- 4. REALTIME — bật phát sự kiện cho 3 bảng
--    (idempotent: bỏ qua nếu bảng đã nằm trong publication)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.rooms;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.players;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.game_logs;
    exception when duplicate_object then null; end;
  end if;
end $$;

-- Gửi đầy đủ dữ liệu khi UPDATE (để client luôn nhận được score/buffs mới)
alter table public.rooms    replica identity full;
alter table public.players  replica identity full;
alter table public.game_logs replica identity full;

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
--    Game lớp học dùng anon key, không có đăng nhập → cho phép đọc/ghi công khai.
--    (Nếu bạn bật Supabase Auth, hãy thay `true` bằng điều kiện auth.uid()).
-- ---------------------------------------------------------------------
alter table public.rooms     enable row level security;
alter table public.players   enable row level security;
alter table public.game_logs enable row level security;

drop policy if exists "rooms_select" on public.rooms;
create policy "rooms_select" on public.rooms for select using (true);

drop policy if exists "rooms_insert" on public.rooms;
create policy "rooms_insert" on public.rooms for insert with check (true);

drop policy if exists "rooms_update" on public.rooms;
create policy "rooms_update" on public.rooms for update using (true) with check (true);

drop policy if exists "rooms_delete" on public.rooms;
create policy "rooms_delete" on public.rooms for delete using (true);

drop policy if exists "players_select" on public.players;
create policy "players_select" on public.players for select using (true);

drop policy if exists "players_insert" on public.players;
create policy "players_insert" on public.players for insert with check (true);

drop policy if exists "players_update" on public.players;
create policy "players_update" on public.players for update using (true) with check (true);

drop policy if exists "players_delete" on public.players;
create policy "players_delete" on public.players for delete using (true);

drop policy if exists "game_logs_select" on public.game_logs;
create policy "game_logs_select" on public.game_logs for select using (true);

drop policy if exists "game_logs_insert" on public.game_logs;
create policy "game_logs_insert" on public.game_logs for insert with check (true);

drop policy if exists "game_logs_delete" on public.game_logs;
create policy "game_logs_delete" on public.game_logs for delete using (true);

-- ---------------------------------------------------------------------
-- 6. Hàm tuỳ chọn: chốt điểm nguyên tử + kiểm tra lượt ngay trong Postgres
--    Dùng khi bạn muốn chống gian lận ở tầng server (client hiện tại đã
--    dùng UPDATE có điều kiện trên turn_number nên không bắt buộc).
-- ---------------------------------------------------------------------
create or replace function public.try_turn_update(
  p_room_id uuid,
  p_expected_turn bigint,
  p_patch jsonb
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  updated int;
begin
  update public.rooms
     set current_turn_player_id = coalesce(p_patch->>'current_turn_player_id', current_turn_player_id::text)::uuid,
         turn_phase              = coalesce(p_patch->>'turn_phase', turn_phase),
         active_tile_id          = (p_patch->>'active_tile_id')::int,
         pending_default_points  = coalesce((p_patch->>'pending_default_points')::int, pending_default_points),
         opened_tiles            = coalesce((select array_agg(value::int) from jsonb_array_elements_text(p_patch->'opened_tiles') value), opened_tiles),
         run_points              = coalesce((p_patch->>'run_points')::int, run_points),
         last_card               = p_patch->'last_card',
         notice_text             = p_patch->>'notice_text',
         notice_tone             = p_patch->>'notice_tone',
         notice_at               = now(),
         turn_number             = turn_number + 1,
         turn_started_at         = now()
   where id = p_room_id
     and turn_number = p_expected_turn;
  get diagnostics updated = row_count;
  return updated > 0;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Dọn phòng cũ (tuỳ chọn) — chạy tay khi cần
-- ---------------------------------------------------------------------
-- delete from public.rooms where created_at < now() - interval '2 days';
