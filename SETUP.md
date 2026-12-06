# Hướng dẫn kết nối Supabase & deploy Vercel (5 phút)

## 1. Tạo project Supabase

1. Vào <https://supabase.com/dashboard> → **New project** → đặt tên, chọn region `Southeast Asia (Singapore)`, đặt mật khẩu DB → **Create new project** (đợi ~1 phút).
2. Mở **SQL Editor → New query**, dán **toàn bộ** nội dung `supabase_schema.sql` (ở thư mục gốc repo) → **Run**.
   File này tạo 3 bảng `rooms`, `players`, `game_logs`, bật **Realtime** cho cả 3 bảng và cấu hình **RLS** cho phép `anon` đọc/ghi (game lớp học không cần đăng nhập).
3. Kiểm tra: **Table Editor** phải thấy `rooms`, `players`, `game_logs`; **Database → Publications → supabase_realtime** phải có 3 bảng đó.

## 2. Lấy khoá API

**Project Settings → API**:

| Biến | Lấy ở đâu |
| --- | --- |
| `VITE_SUPABASE_URL` | *Project URL*, dạng `https://xxxxxxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | *Project API keys → `anon` `public`* |

## 3. Chạy local

```bash
cp .env.example .env        # rồi dán 2 giá trị ở trên vào
npm install
npm run dev                 # http://localhost:5173
```

> Không điền `.env`? App vẫn chạy ở **Local Emulator** (dữ liệu trong `localStorage`) để xem UI, nhưng nhiều thiết bị sẽ **không** đồng bộ được với nhau.

Kiểm tra nhanh:

- Mở `/host` → tạo phòng → copy mã phòng.
- Mở tab ẩn danh thứ 2 → `/?room=<MÃ>` → nhập tên → vào phòng.
- Trên `/host/<MÃ>` bấm **BẮT ĐẦU TRÒ CHƠI** → cả 2 tab phải cập nhật ngay (nếu không, xem mục *Sự cố thường gặp*).

## 4. Deploy Vercel

1. Push repo lên GitHub → <https://vercel.com/new> → **Import** repo.
2. Framework preset: **Vite** (đã có sẵn `vercel.json`: build `npm run build`, output `dist`, rewrite SPA cho `/`, `/host`, `/room/*`, `/host/*`).
3. **Environment Variables** → thêm `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (Environment: Production + Preview).
4. **Deploy** → mở domain `https://<app>.vercel.app`.
5. Dán link mời cho học sinh: `https://<app>.vercel.app/?room=<MÃ>` (nút **Mời** trong phòng cũng copy đúng link này + mã phòng).

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| Trang trắng / 404 khi F5 ở `/host` | Thiếu rewrite — kiểm tra `vercel.json` đã được deploy (đừng xoá file). |
| Hai máy không đồng bộ | Chưa điền `.env` (đang ở Local Emulator) hoặc quên bật Realtime → chạy lại mục 1 bước 2. |
| `new row violates row-level security policy` | Chưa chạy phần policy trong `supabase_schema.sql` (mục 5). |
| Tạo phòng báo lỗi `duplicate key ... rooms_code_key` | Trùng mã 6 ký tự (cực hiếm) — bấm tạo lại. |
| Đổi `.env` mà app không nhận | Vite chỉ đọc biến lúc build/khởi động: restart `npm run dev`, và trên Vercel phải **Redeploy**. |

## Biến môi trường (đầy đủ)

```env
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

## Lệnh hữu ích

```bash
npm run dev      # dev server
npm run build    # type-check + build production
npm run preview  # xem bản build
npm test         # 31 assertion kiểm thử luật chơi (crypto random)
```
