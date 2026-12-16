# Viendat Infrastructure Skill Matrix

## Project Overview
Web dashboard quản lý và trực quan hóa ma trận năng lực kỹ thuật hạ tầng theo thời gian thực, tích hợp xác thực đa tầng (tài khoản nội bộ & đăng ký/đăng nhập Google với quy trình Admin phê duyệt) và ghi nhận lịch sử truy cập tại `/admin`.

### Main Features
- Ma trận kỹ năng đa domain, lọc thông minh, biểu đồ phân tích và xuất báo cáo Excel/PDF/CSV.
- Đăng nhập tài khoản nội bộ (scrypt + HMAC session token) và tự đổi mật khẩu cá nhân.
- Đăng nhập & tự động đăng ký bằng tài khoản Google (chờ Admin duyệt, gán Role, khóa/mở khóa, từ chối).
- Trang `/admin` quản lý phân quyền 4 cấp (`viewer`, `manager`, `admin`, `super_admin`) và lịch sử truy cập (IP, trình duyệt, thiết bị, đường dẫn) lưu tại Firebase Firestore & server.

## Architecture
- **Presentation**: React 19 + TypeScript + Tailwind CSS v4 + Vite.
- **Application / API**: Node.js + Express (`server.ts`) phục vụ cả Vite dev middleware và production static bundle (`dist/`), xác thực token Google RS256 qua chứng chỉ công khai `securetoken@system.gserviceaccount.com`.
- **Infrastructure / Persistence**:
  - Firebase Authentication (Google Sign-In) & Cloud Firestore (`access_logs`).
  - Server-side JSON persistence trong thư mục `data/` (`users.json`, `access_logs.json`, `skills_current.json`, `sync_state.json`).

## Prerequisites
- Node.js >= 20
- npm >= 10
- Python 3 (cho script đồng bộ SharePoint)
- Firebase project đã bật Google Sign-In (`firebase-applet-config.json`)

## Installation
```bash
npm install
```

## Configuration
Sao chép `.env.example` thành `.env` trên máy chủ thật và điền giá trị phù hợp:
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`: (tùy chọn) tài khoản Super Admin khởi tạo qua biến môi trường.
- `ADMIN_SESSION_SECRET`: khóa bí mật ký session token ổn định khi chạy production.
- `SHAREPOINT_EXCEL_URL`: đường dẫn file Excel SharePoint để đồng bộ dữ liệu.
- `FIREBASE_PROJECT_ID`: (tùy chọn) ghi đè `projectId` khi xác minh Google ID token.

## Running the Application
### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
NODE_ENV=production npm start
```

## Running Tests
```bash
npm run lint
npm run build
```

## API Documentation
- `GET /api/auth/status`: Kiểm tra trạng thái khởi tạo Admin và cấu hình Google Auth.
- `POST /api/auth/setup`: Khởi tạo tài khoản Super Admin đầu tiên.
- `POST /api/auth/login`: Đăng nhập tài khoản nội bộ (`{ username, password }`).
- `POST /api/auth/google`: Xác thực Google Firebase ID token (`{ idToken }`), trả HTTP `202` nếu đang chờ duyệt, `403` nếu bị từ chối/khóa, `200` + Bearer token nếu đã duyệt.
- `POST /api/auth/change-password`: Đổi mật khẩu cá nhân (Bearer token).
- `GET / POST / PATCH / DELETE /api/admin/users`: Quản lý user, duyệt tài khoản Google và phân quyền (`admin`+).
- `POST /api/access-logs` & `GET / DELETE /api/admin/access-logs`: Ghi nhận và quản lý lịch sử truy cập.

## Deployment (Triển khai lên Server Thật)
1. Build frontend: `npm run build` để tạo thư mục `dist/`.
2. Đảm bảo file `firebase-applet-config.json` nằm cùng thư mục gốc với `server.ts` và thư mục `data/` có quyền ghi (`rw`) bền vững (mount volume nếu dùng Docker/Cloud Run).
3. **Bắt buộc cho Google Sign-In trên domain thật**:
   - Mở **Firebase Console → Authentication → Settings → Authorized domains** và thêm tên miền máy chủ thật (vd: `skills.company.com`).
   - Sử dụng **HTTPS** (TLS) cho domain thật.
4. Nếu chạy sau Nginx / Reverse Proxy:
   - Forward toàn bộ `/api/*` về Node.js port `3000` (không để proxy chặn/đổi JSON HTTP `202`/`401`/`403` sang trang HTML).
   - Không ghi đè header `Cross-Origin-Opener-Policy` thành `same-origin` (app sử dụng `same-origin-allow-popups` để popup Google hoạt động).

## Troubleshooting
- **Lỗi `auth/unauthorized-domain`**: Tên miền server thật chưa được thêm vào Firebase Console → Authentication → Settings → Authorized domains.
- **Lỗi `google-analytics.com/mp/collect ... ERR_ADDRESS_INVALID`**: Lỗi này đến từ trình chặn quảng cáo/extension chặn request telemetry của môi trường bên ngoài, không phải từ mã nguồn app. Tuy nhiên, cần đảm bảo trình chặn/tường lửa không chặn `googleapis.com` hoặc `accounts.google.com`.
- **Lỗi `auth/popup-blocked`**: Trình duyệt chặn popup; bấm nút **Đăng nhập Google bằng chuyển hướng (Redirect)** hiển thị ngay dưới thông báo lỗi.
