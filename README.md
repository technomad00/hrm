# HRM Mini

Web quản lý nhân sự + tài sản cho công ty < 50 người. Giao diện tiếng Việt, responsive (dùng được ở 375px).

**Stack:** pnpm workspaces · `apps/api` (NestJS + Prisma + PostgreSQL 16) · `apps/web` (React + Vite + Tailwind + shadcn/ui + React Router + TanStack Query) · TypeScript · Node 20 LTS.

## Yêu cầu

- Docker + Docker Compose (chạy bằng Docker)
- Node.js ≥ 20 và pnpm 12 (chạy dev local / test): `corepack enable` hoặc `npm i -g pnpm`

## Chạy bằng Docker

```bash
cp .env.example .env      # chỉnh JWT_SECRET, mật khẩu Admin... trước khi dùng thật
docker compose up --build
```

Mở http://localhost:8080 (đổi cổng bằng `WEB_PORT`). Container `api` tự chạy `prisma migrate deploy` và seed dữ liệu mẫu (idempotent, chạy lại không nhân đôi) khi khởi động. Web là bản build tĩnh (nginx), proxy `/api` tới api. Cả 3 service đều có healthcheck.

## Dữ liệu mẫu (seed)

Seed tạo: 1 Admin, 1 Quản lý, 1 Nhân viên có tài khoản; 4 phòng ban; 10 nhân viên; 16 tài sản (đang cấp phát, trong kho, sắp hết bảo hành, đang sửa, hỏng, thanh lý, mất); các loại nghỉ + quỹ phép; 4 đơn nghỉ ở các trạng thái chờ duyệt / đã duyệt / từ chối. Chạy lại seed không ghi đè hay nhân đôi dữ liệu.

## Tài khoản mẫu

Lấy từ `.env` (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`). Mặc định trong `.env.example`:

- Email: `admin@example.com`
- Mật khẩu: `Admin@12345`
- Vai trò: `ADMIN_HR`

Tài khoản demo khác (tạo khi `SEED_MANAGER_PASSWORD` / `SEED_EMPLOYEE_PASSWORD` được đặt, mặc định trong `.env.example`):

- `nv003@congty.vn` / `Manager@12345` – `MANAGER` (trưởng phòng Kỹ thuật, quản lý NV004, NV005)
- `nv005@congty.vn` / `Employee@12345` – `EMPLOYEE`

> Đổi các giá trị này (và `JWT_SECRET`) khi triển khai thật. Seed không ghi đè tài khoản đã tồn tại.

## Chạy dev local

```bash
cp .env.example .env
docker compose up -d postgres        # chỉ chạy Postgres (cổng 127.0.0.1:5432)
pnpm install
set -a && . ./.env && set +a         # nạp biến môi trường cho API
cd apps/api
pnpm exec prisma migrate deploy      # áp migration
pnpm build && pnpm seed              # seed dữ liệu mẫu
pnpm start:dev                       # API: http://localhost:3000/api
# terminal khác
pnpm dev:web                         # Web: http://localhost:5173 (proxy /api → :3000)
```

## Ảnh chụp 375px

Các màn chính ở viewport 375px: [`docs/screenshots-375px/`](docs/screenshots-375px).

Chụp lại + kiểm tra tự động (HTTP 200, trang không trắng, không lỗi JS console, không tràn ngang) bằng `node scripts/screenshot-375.mjs` (cần Playwright; xem biến môi trường ở đầu file).

## Lệnh kiểm tra (chạy ở thư mục gốc)

```bash
pnpm lint
pnpm typecheck
pnpm test
```

`pnpm test` của API chạy Jest + supertest trên **DB Postgres test** (`TEST_DATABASE_URL`, mặc định `.../hrm_test`; tự tạo DB và áp migration, **toàn bộ dữ liệu trong DB test này bị xóa** khi test, không chỉ bảng `User`; không trỏ vào DB thật). Cần Postgres đang chạy (`docker compose up -d postgres`).

> Postgres dùng cổng host `5432`. Nếu cổng bị chiếm, đặt `POSTGRES_PORT=5433` trong `.env` (và chỉnh cổng trong `DATABASE_URL`/`TEST_DATABASE_URL` cho khớp).

## API

| Method | Đường dẫn         | Mô tả                                           |
| ------ | ----------------- | ----------------------------------------------- |
| POST   | `/api/auth/login` | `{ email, password }` → `{ accessToken, user }` |
| GET    | `/api/auth/me`    | Thông tin user hiện tại (cần Bearer token)      |
| GET    | `/api/health`     | Healthcheck (công khai)                         |

JwtAuthGuard áp dụng toàn cục; dùng decorator `@Public()` cho endpoint công khai. Guard đọc DB và từ chối user `isActive=false`. Vai trò: `ADMIN_HR`, `MANAGER`, `EMPLOYEE`. Múi giờ nghiệp vụ: Asia/Ho_Chi_Minh.

## Cấu trúc

```
apps/api   NestJS + Prisma (prisma/schema.prisma, prisma/migrations)
apps/web   React + Vite
docker-compose.yml, .env.example
```

## Cấp phát tài sản & mã QR (T9)

- `PUBLIC_WEB_URL` (trong `.env`) là URL gốc của web dùng để tạo mã QR `${PUBLIC_WEB_URL}/assets/:id`. Muốn quét bằng điện thoại cùng mạng LAN, đặt thành địa chỉ máy chủ, ví dụ `http://192.168.1.10:8080`. Để trống thì dùng origin đang mở trình duyệt.
- Biên bản bàn giao: `/assets/:id/handover/:assignmentId?type=assign|return` (Ctrl+P ra 1 trang A4). Tem QR: chọn tài sản ở danh sách → "In tem QR".
