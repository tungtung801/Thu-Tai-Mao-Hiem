# 🐱 Thử Tài Mạo Hiểm — Classroom Quiz (realtime multiplayer)

Game show ô chữ "may rủi" cho lớp học: mỗi đội chọn ô → trả lời câu hỏi → nhận 1-3 điểm
ngẫu nhiên → chọn **AN TOÀN** (chốt điểm) hay **MẠO HIỂM** (rút thêm thẻ 1-9 điểm, buff, hoặc bẫy).
Toàn bộ trạng thái đồng bộ realtime qua Supabase.

| Welcome `/` | Owner `/host` | Gameplay `/room/:code` |
| --- | --- | --- |
| ![](docs/screenshots/01-welcome.png) | ![](docs/screenshots/02-owner-config.png) | ![](docs/screenshots/03-gameplay.png) |

Thêm ảnh: `04-card-draw.png` (rút thẻ), `05-lobby.png` (phòng chờ), `06-mobile.png` (mobile).

---

## 1. Stack

- **React 18 + Vite + TypeScript + Tailwind** (design system tự dựng, 100% CSS/SVG cho thẻ bài)
- **Supabase**: Postgres + Realtime `postgres_changes` + Presence
- **Vercel** deploy (SPA rewrite cho `/host`, `/room/*`, `/host/*`)
- Randomness: `window.crypto.getRandomValues` (điểm 1-3, thẻ bài, mã phòng) — không dùng `Math.random`
- Không cần `.env` vẫn chạy được: tự fallback **Local Emulator** (localStorage) để demo/preview

---

## 2. Cấu trúc

```
supabase_schema.sql        # 3 bảng + Realtime + RLS (chạy 1 lần trong SQL Editor)
vercel.json                # build + rewrite SPA
.env.example               # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
SETUP.md                   # hướng dẫn Supabase + Vercel từng bước
src/
  pages/
    Home.tsx               # "/"            nhập mã phòng → nhập tên (bắt buộc) → vào phòng
    OwnerConfig.tsx        # "/host"       cấu hình phòng + import JSON (file/paste/mẫu)
    GameRoom.tsx           # "/room/:code"  người chơi · "/host/:code" chủ phòng + khán giả
    NotFound.tsx
  components/
    ui.tsx                 # Button/Panel/Modal/Toast/Banner/Chip — 1 bộ style dùng mọi màn hình
    Cards.tsx              # artwork thẻ (điểm 1-9, buff, bẫy) bằng CSS/SVG
    QuestionPanel.tsx      # panel câu hỏi + 4 đáp án + AN TOÀN/MẠO HIỂM + reveal thẻ
    TileGrid.tsx           # bàn ô số N ô + tiến độ
    TeamCard.tsx           # thẻ đội (tên, điểm, buff, badge "LƯỢT") + banner lượt
    Icons.tsx, Sparkles.tsx
  hooks/
    useGame.ts             # load phòng + realtime + optimistic lock + single-flight
    useCountdown.ts
  lib/
    game-engine.ts         # luật chơi thuần (không đụng network) + guard lượt/phase
    game-types.ts          # types mirror schema + roll điểm/thẻ (crypto)
    cards.ts               # catalogue + trọng số bộ bài
    store.ts              # Supabase CRUD, commitTurn (chống race), logs, presence
    validate.ts            # validate JSON câu hỏi
    session.ts, sfx.ts, random.ts, supabase.ts
```

---

## 3. Luật chơi (đúng đặc tả)

1. **Chọn ô**: chỉ người đang giữ lượt, chỉ khi `turn_phase = selecting_tile`, ô chưa mở.
2. **Trả lời sai**: 0 điểm, ô được mở, hiện đáp án đúng ~2.6s (`reveal_at`) rồi tự chuyển lượt.
3. **Trả lời đúng**: random 1-3 điểm (`pending_default_points`) → hiện 2 nút:
   - **AN TOÀN**: cộng điểm vào `players.score`, kết thúc lượt.
   - **MẠO HIỂM**: giữ nguyên điểm vừa nhận (`run_points`) và mở bộ thẻ.
4. **Bộ thẻ**: điểm **1-9** (giá trị nhỏ xuất hiện nhiều hơn), **Khiên** (chặn 1 bẫy),
   **x2** (nhân đôi thẻ điểm kế tiếp *hoặc* điểm câu hỏi kế tiếp), **Thêm lượt** (được chọn thêm 1 ô),
   **Trộm điểm** (lấy 2 điểm của đối thủ; nếu mọi đối thủ 0 điểm → +2), **Bẫy −50 %**, **Nổ −100 %**.
5. Sau mỗi lá không chết: **RÚT TIẾP** hoặc **DỪNG LẠI & BẢO TOÀN** (chốt `run_points`, hết lượt).
6. Bẫy không có khiên: trừ điểm theo bẫy, kết thúc lượt (Khiên sẽ chặn và hiện "Khiên đã chặn").
7. Kết thúc khi mở hết ô hoặc chủ phòng bấm **Kết thúc** → bảng xếp hạng.

---

## 4. Chống race condition (double click / 2 máy bấm cùng lúc)

- **Guard logic trong engine** (`src/lib/game-engine.ts`): mọi action kiểm tra
  `rooms.current_turn_player_id === actorId` và `rooms.turn_phase` hợp lệ, nếu sai ném `IllegalMove`.
- **Optimistic lock ở DB** (`src/lib/store.ts → commitTurn`): UPDATE kèm điều kiện
  `turn_number = <giá trị đã đọc>` (+ `turn_phase`, `current_turn_player_id`). Câu UPDATE chỉ
  thành công **một lần**; client thua sẽ tự reload trạng thái và báo "Lượt chơi vừa thay đổi ở thiết bị khác".
- **Single-flight ở UI** (`useGame.run`): cờ `busyRef` chặn request thứ 2 khi request đầu chưa xong,
  mọi nút hiển thị loading/disabled.
- Mọi bước (mở ô / trả lời / chốt / rút / trộm) đều đi qua đúng 1 hàm commit ⇒ không thể nhảy bước.
- SQL có thêm function tuỳ chọn `try_turn_update()` nếu bạn muốn kiểm tra lượt ngay trong Postgres.

---

## 5. Định dạng JSON câu hỏi

```json
{
  "title": "Lớp 5A - Vòng Chung Kết",
  "questions": [
    {
      "id": 1,
      "question": "Thủ đô của Việt Nam là gì?",
      "options": ["Đà Nẵng", "Hà Nội", "Hồ Chí Minh", "Huế"],
      "correctIndex": 1,
      "explanation": "Hà Nội là thủ đô của Việt Nam."
    }
  ]
}
```

- `/host` nhận **file .json (kéo thả hoặc chọn)** *và* **dán JSON**, có validate chi tiết
  (báo lỗi từng câu), có nút **tải file mẫu** (`/sample-questions.json`, 12 câu).
- `correctIndex` là chỉ số 0-based; `explanation` không bắt buộc; 2-6 đáp án; tối đa 200 câu.
- Số ô trên bàn chơi = số câu hỏi đã nhập.

---

## 6. Route & phiên đăng nhập

| Route | Ai dùng |
| --- | --- |
| `/` | học sinh: nhập mã phòng (auto-fill từ `?room=`), rồi **bắt buộc** nhập tên (không trống, không trùng) |
| `/host` | giáo viên tạo phòng — **chỉ vào bằng URL**, không có nút trên trang chủ |
| `/host/:code` | chủ phòng: bắt đầu, chuyển lượt, đóng ô, kết thúc, xem xếp hạng |
| `/room/:code` | người chơi |

`localStorage`: `ttmh:player:<CODE>` (id người chơi), `ttmh:host:<CODE>` (owner token),
`ttmh:last-room` → F5 vẫn vào đúng phòng. Nút **Mời** copy
`https://<domain>/?room=<CODE>` **và** mã phòng, toast "Đã sao chép link và mã phòng thành công!".

---

## 7. Chạy & deploy

```bash
npm install
cp .env.example .env     # dán URL + anon key (bỏ trống = Local Emulator)
npm run dev              # http://localhost:5173
npm run build            # tsc -b && vite build
npm test                 # 31 assertion kiểm thử luật chơi
```

Chi tiết Supabase + Vercel: xem **[SETUP.md](SETUP.md)**.

---

## 8. Ghi chú kỹ thuật

- Toàn bộ màn hình dùng chung token trong `src/index.css` (palette tím–vàng, font Baloo 2 + Nunito,
  panel kem/panel tối, nút 3D, animation floaty/twinkle/pop) → style đồng bộ 100%.
- Không dùng `backdrop-blur` cho overlay (gây treo khi render headless) — dùng lớp tối bán trong suốt.
- Realtime có **polling dự phòng 5s** để không mất trạng thái khi wifi lớp học chập chờn.
- Âm thanh tạo bằng WebAudio (không cần asset), chỉ phát sau thao tác thật của người dùng.
