# Viendat Infrastructure Skill Matrix

Web dashboard quản lý, đánh giá và trực quan hóa ma trận năng lực kỹ thuật hạ tầng theo thời gian thực. Hệ thống tích hợp **xác thực đa tầng** (tài khoản nội bộ & đăng nhập/tự động đăng ký bằng Google với quy trình Admin phê duyệt), **phân quyền 4 cấp (RBAC)**, **xuất báo cáo PDF kèm biểu đồ & Radar năng lực**, và **lịch sử truy cập** tại `/admin`.

---

## Mục Lục
- [Tổng Quan & Tính Năng Chính](#tổng-quan--tính-năng-chính)
- [Kiến Trúc & Cấu Trúc Thư Mục](#kiến-trúc--cấu-trúc-thư-mục)
- [Yêu Cầu Hệ Thống (Prerequisites)](#yêu-cầu-hệ-thống-prerequisites)
- [Cài Đặt Nhanh (Local / Server)](#cài-đặt-nhanh-local--server)
- [Cấu Hình Biến Môi Trường (`.env`)](#cấu-hình-biến-môi-trường-env)
- [Cấu Hình Google Cloud Console (Cho Google Login trên Production)](#cấu-hình-google-cloud-console-cho-google-login-trên-production)
- [Cấu Hình Nginx HTTPS Reverse Proxy (Mẫu Copy-Paste)](#cấu-hình-nginx-https-reverse-proxy-mẫu-copy-paste)
- [Khởi Chạy & Quản Lý Tiến Trình Production (PM2 / systemd)](#khởi-chạy--quản-lý-tiến-trình-production-pm2--systemd)
- [Quy Trình Sử Dụng Lần Đầu & Duyệt Tài Khoản Google](#quy-trình-sử-dụng-lần-đầu--duyệt-tài-khoản-google)
- [Kiểm Tra & Build (`lint` / `build`)](#kiểm-tra--build-lint--build)
- [Tài Liệu API](#tài-liệu-api)
- [Khắc Phục Sự Cố (Troubleshooting)](#khắc-phục-sự-cố-troubleshooting)

---

## Tổng Quan & Tính Năng Chính

- **Ma trận kỹ năng & Phân tích trực quan**: Lọc theo Domain, nhân sự, cấp độ (`0–4`); biểu đồ phân bố năng lực, biểu đồ cột & xuất báo cáo **Excel / CSV / PDF** (kèm biểu đồ phân bố + biểu đồ **Radar** so sánh từng thành viên với mặt bằng chung của team).
- **Xác thực đa phương thức**:
  - **Tài khoản nội bộ**: Băm mật khẩu `scrypt` + token phiên HMAC-SHA256, hỗ trợ người dùng (kể cả Admin) tự đổi mật khẩu cá nhân.
  - **Đăng nhập / Tự động đăng ký bằng Google**: Hỗ trợ **Google OAuth 2.0 (PKCE + CSRF cookie)** cho server Production và **Firebase Google Sign-In** cho môi trường AI Studio.
- **Quy trình kiểm soát truy cập (Zero-Trust Onboarding)**:
  - Người dùng đăng nhập Google lần đầu được tự động tạo hồ sơ ở trạng thái **`pending` (Chờ duyệt)**.
  - Chỉ tài khoản đã được Admin phê duyệt (`approved`) và đang mở khóa (`isActive: true`) mới được vào hệ thống.
  - Tài khoản đã duyệt đăng nhập Google bình thường ở các lần sau mà không cần chờ duyệt lại.
- **Trang Quản Trị `/admin` (4 cấp Role)**:
  - Các cấp quyền: `viewer` (Cấp 1), `manager` (Cấp 2), `admin` (Cấp 3), `super_admin` (Cấp 4).
  - Admin có thể phê duyệt, từ chối (kèm lý do), tạm khóa/mở khóa, gán Role và theo dõi nhật ký truy cập (IP, trình duyệt, hệ điều hành, thiết bị, đường dẫn).

---

## Kiến Trúc & Cấu Trúc Thư Mục

- **Frontend (Presentation)**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons.
- **Backend (Application / API)**: Node.js + Express (`server.ts`) phục vụ cả Vite dev middleware (dev) lẫn static bundle `dist/` (production), xử lý xác thực, PKCE Google OAuth 2.0, đồng bộ Excel/SharePoint.
- **Lưu trữ (Infrastructure / Persistence)**:
  - Dữ liệu người dùng, khóa phiên tự sinh, lịch sử truy cập server và dữ liệu kỹ năng lưu dạng JSON trong `data/` (được chặn truy cập HTTP trực tiếp qua route `/data`).
  - Firebase Firestore (`access_logs`) đồng bộ log truy cập khi bật Firebase.

```text
.
├── server.ts                    # Máy chủ Express (API Auth, OAuth 2.0 PKCE, Admin RBAC, Static/Vite)
├── index.html                   # Entry HTML
├── package.json                 # Dependencies và npm scripts (dev, build, start, lint)
├── vite.config.ts               # Cấu hình Vite & Tailwind CSS
├── firebase-applet-config.json  # Cấu hình Firebase mặc định (có thể ghi đè qua env VITE_FIREBASE_*)
├── firestore.rules              # Security rules cho Cloud Firestore
├── .env.example                 # Mẫu biến môi trường (sao chép thành .env)
├── scripts/
│   └── sync_sharepoint.py       # Script Python đồng bộ dữ liệu Excel từ SharePoint
├── data/                        # Dữ liệu runtime (users.json, .session_secret, skills_current.json...)
└── src/
    ├── App.tsx                  # Điều phối giao diện chính, phân quyền và router (/admin)
    ├── firebase.ts              # Khởi tạo Firebase SDK (hỗ trợ ghi đè bằng VITE_FIREBASE_*)
    ├── components/
    │   ├── LoginPage.tsx        # Đăng nhập nội bộ, khởi tạo Admin, Google OAuth2 / Firebase
    │   ├── AdminPage.tsx        # Quản lý user, duyệt tài khoản Google, gán Role, Access Logs
    │   ├── PrintChartsSection.tsx # Biểu đồ phân bố & Radar năng lực cho chế độ Print/Export PDF
    │   └── ...                  # Các component bảng ma trận, modal, lọc, chi tiết
    ├── types/                   # Định nghĩa kiểu TypeScript (auth, skill matrix)
    └── utils/                   # Tiện ích parse dữ liệu, xuất file, ghi log truy cập
```

---

## Yêu Cầu Hệ Thống (Prerequisites)

- **Node.js** `>= 20.x` và **npm** `>= 10.x`
- **Python 3** (tùy chọn, dùng cho tính năng đồng bộ SharePoint trong `scripts/sync_sharepoint.py`)
- **Để sử dụng Google Login trên Server Production**:
  - Một **tên miền chạy HTTPS** (TLS/SSL hợp lệ), ví dụ: `https://skills.company.com`.
  - **Không dùng địa chỉ IP trực tiếp** (vd: `http://172.16.52.114`) cho Google Login vì Google chặn cứng IP trần và HTTP thường ở phía `accounts.google.com`.
  - Tài khoản Google Cloud để tạo **OAuth 2.0 Client ID (Web application)**.

---

## Cài Đặt Nhanh (Local / Server)

### 1. Clone repository & cài đặt thư viện
```bash
git clone <url-repository-cua-ban>
cd <ten-thu-muc-du-an>
npm install
```

### 2. Tạo file `.env` từ mẫu
```bash
cp .env.example .env
```

Mở file `.env` và điền các giá trị phù hợp (xem chi tiết mục bên dưới).

### 3. Build & chạy ứng dụng
- **Chạy phát triển (Development)**:
  ```bash
  npm run dev
  ```
- **Chạy thực tế (Production)**:
  ```bash
  npm run build
  NODE_ENV=production npm start
  ```

Mặc định server lắng nghe tại cổng **`3000`** (`PORT=3000`).

---

## Cấu Hình Biến Môi Trường (`.env`)

`server.ts` tự động nạp file `.env` qua `dotenv/config`. **Tuyệt đối không commit file `.env` hoặc đưa các biến bí mật lên Git.**

| Biến môi trường | Bắt buộc trên Production? | Mô tả & Ghi chú |
| :--- | :---: | :--- |
| `GOOGLE_CLIENT_ID` | **Có** *(nếu dùng Google Login)* | Client ID loại **Web application** lấy từ Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | **Có** *(nếu dùng Google Login)* | Client Secret đi kèm `GOOGLE_CLIENT_ID`. **Không** đặt tiền tố `VITE_`. |
| `APP_URL` | Khuyến nghị | URL HTTPS công khai của server (vd: `https://skills.company.com`). Nếu để trống hoặc giữ `"MY_APP_URL"`, server tự nhận diện từ header `X-Forwarded-Proto` & `X-Forwarded-Host` của Nginx. |
| `ADMIN_SESSION_SECRET` | Tự động | Chuỗi ký token phiên (>= 32 ký tự). Nếu không khai báo, server **tự động sinh và lưu an toàn** tại `data/.session_secret` (quyền `0600`) để giữ phiên đăng nhập sau khi restart. |
| `PORT` | Không | Cổng chạy Node.js (mặc định `3000`). |
| `CORS_ALLOWED_ORIGINS` | Không | Danh sách domain bổ sung được phép gọi `/api/*`, cách nhau bằng dấu phẩy (mặc định cho phép origin hiện tại và `APP_URL`). |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Không | Nếu bỏ trống, hệ thống sẽ hiển thị form **Khởi Tạo Tài Khoản Quản Trị Đầu Tiên** trên giao diện web khi truy cập lần đầu. |
| `SHAREPOINT_EXCEL_URL` | Không | Link tải trực tiếp file Excel từ SharePoint/OneDrive để đồng bộ dữ liệu một chạm. |
| `FIREBASE_PROJECT_ID` & `VITE_FIREBASE_*` | Không | Chỉ dùng khi bạn muốn kết nối sang một Firebase project riêng thay vì dùng chế độ Google OAuth 2.0. |

### Ví dụ file `.env` tối giản trên Production Server
```env
APP_URL="https://skills.company.com"
GOOGLE_CLIENT_ID="1234567890-abcdefg.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="GOCSPX-your-real-client-secret"
```

---

## Cấu Hình Google Cloud Console (Cho Google Login trên Production)

Vì dự án Firebase mặc định của Google AI Studio (`gen-lang-client-*`) không cấp quyền thêm domain ngoài vào `Authorized domains`, trên server thật ứng dụng sử dụng **Google OAuth 2.0 chuẩn** thông qua `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`.

### Các bước thực hiện:
1. Truy cập **Google Cloud Console**: [https://console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials).
2. Vào **OAuth consent screen** (nếu chưa tạo):
   - Chọn **External** (nếu dùng `@gmail.com` tự do) hoặc **Internal** (nếu chỉ dùng nội bộ Google Workspace công ty).
   - Điền App name, User support email, Developer contact email.
   - Nếu đang ở trạng thái **Testing**, nhớ thêm các email cần thử nghiệm vào mục **Test users** (hoặc bấm **Publish App** để chuyển sang `In production`).
3. Quay lại **Credentials → + Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins** (thêm đầy đủ các URL bạn sử dụng, không có dấu `/` ở cuối):
     - `https://<ten-mien-production-cua-ban>` *(vd: `https://skills.company.com`)*
     - `https://ais-dev-tt2e6ln6h5d37ecsn6vtk4-404363377877.asia-southeast1.run.app` *(nếu dùng song song trên AI Studio Dev)*
     - `https://ais-pre-tt2e6ln6h5d37ecsn6vtk4-404363377877.asia-southeast1.run.app` *(nếu dùng song song trên AI Studio Shared)*
   - **Authorized redirect URIs** (phải khớp chính xác từng ký tự đường dẫn `/auth/google/callback`):
     - `https://<ten-mien-production-cua-ban>/auth/google/callback` *(vd: `https://skills.company.com/auth/google/callback`)*
     - `https://ais-dev-tt2e6ln6h5d37ecsn6vtk4-404363377877.asia-southeast1.run.app/auth/google/callback`
     - `https://ais-pre-tt2e6ln6h5d37ecsn6vtk4-404363377877.asia-southeast1.run.app/auth/google/callback`
4. Lưu lại và sao chép **Client ID** và **Client secret** vừa tạo vào file `.env` trên server (`GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`), sau đó khởi động lại Node.js server.

---

## Cấu Hình Nginx HTTPS Reverse Proxy (Mẫu Copy-Paste)

Khi chạy trên server nội bộ hoặc VPS (thay cho việc truy cập trực tiếp IP như `172.16.52.114`), hãy cấu hình Nginx làm HTTPS Reverse Proxy trỏ về cổng `3000`:

```nginx
server {
    listen 80;
    server_name skills.company.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name skills.company.com;

    ssl_certificate     /etc/letsencrypt/live/skills.company.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/skills.company.com/privkey.pem;

    # Quan trọng: KHÔNG đặt Cross-Origin-Opener-Policy thành "same-origin"
    # vì popup đăng nhập Google cần giao tiếp với cửa sổ chính (same-origin-allow-popups).

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Kiểm tra cấu hình Nginx và nạp lại:
```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## Khởi Chạy & Quản Lý Tiến Trình Production (PM2 / systemd)

Đảm bảo đã build frontend (`dist/`) và thư mục `data/` có quyền ghi (`rw`) cho user chạy dịch vụ:

### Cách 1: Dùng PM2
```bash
npm install -g pm2
npm run build
NODE_ENV=production pm2 start "npx tsx server.ts" --name skill-matrix
pm2 save
pm2 startup
```

### Cách 2: Dùng systemd (`/etc/systemd/system/skill-matrix.service`)
```ini
[Unit]
Description=Viendat Infrastructure Skill Matrix
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/skill-matrix
Environment=NODE_ENV=production
EnvironmentFile=/opt/skill-matrix/.env
ExecStart=/usr/bin/npm start
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now skill-matrix
```

---

## Quy Trình Sử Dụng Lần Đầu & Duyệt Tài Khoản Google

1. **Khởi tạo Super Admin đầu tiên**:
   - Mở trình duyệt tới trang chủ ứng dụng (vd: `https://skills.company.com`).
   - Tại tab **Khởi Tạo Admin**, nhập Họ tên, Email, Username và Mật khẩu (tối thiểu 8 ký tự) để tạo tài khoản **Super Admin (Cấp 4)**.
2. **Người dùng mới đăng ký qua Google**:
   - Người dùng bấm **Đăng nhập / Đăng ký với Google** và chọn tài khoản Gmail.
   - Lần đầu tiên, server tự động tạo tài khoản ở trạng thái **`pending`** và hiển thị thông báo **Chờ Admin Phê Duyệt** (không cấp quyền vào dashboard).
3. **Admin phê duyệt & phân quyền**:
   - Super Admin / Admin đăng nhập và truy cập đường dẫn **`/admin`** (hoặc bấm nút Quản trị).
   - Chọn tài khoản đang chờ ở đầu danh sách → **Phê duyệt**, chọn **Role** (`viewer`, `manager`, `admin`, `super_admin`), hoặc **Từ chối / Khóa**.
4. **Đăng nhập lại**:
   - Sau khi được duyệt, người dùng bấm **Đăng nhập / Đăng ký với Google** sẽ vào thẳng hệ thống theo đúng chức năng của Role được gán mà không cần chờ duyệt lại.

---

## Kiểm Tra & Build (`lint` / `build`)

```bash
# Kiểm tra TypeScript
npm run lint

# Build bundle frontend vào dist/
npm run build
```

Để kiểm tra nhanh server đang chạy ở chế độ nào và Redirect URI thực tế:
```bash
curl -s http://127.0.0.1:3000/api/auth/status
```
Nếu `.env` đã nạp đúng `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`, kết quả sẽ có `"googleAuthMode":"oauth2"` và `"googleOAuthEnabled":true`.

---

## Tài Liệu API

| Endpoint | Method | Quyền hạn | Mô tả |
| :--- | :--- | :--- | :--- |
| `/api/auth/status` | `GET` | Công khai | Kiểm tra trạng thái khởi tạo Admin, `googleAuthMode` (`oauth2` / `firebase`), `googleOAuthRedirectUri`, `expectedOrigin`. |
| `/api/auth/setup` | `POST` | Công khai *(1 lần)* | Khởi tạo tài khoản Super Admin đầu tiên khi chưa có admin. |
| `/api/auth/login` | `POST` | Công khai | Đăng nhập tài khoản nội bộ (`{ username, password }`). |
| `/api/auth/google/url` | `GET` | Công khai | Tạo Google OAuth 2.0 URL kèm PKCE (`S256`) và cookie CSRF `httpOnly`. |
| `/auth/google/callback` | `GET` | Công khai | Callback OAuth 2.0 từ Google, đổi token server-side, xác minh RS256 `id_token`, bàn giao `handoffCode` một lần. |
| `/api/auth/google/exchange-handoff` | `POST` | Công khai | Đổi `handoffCode` lấy kết quả đăng nhập (`200` / `202` pending / `403` rejected-locked). |
| `/api/auth/google` | `POST` | Công khai | Xác thực Firebase Google ID token (`{ idToken }`), dùng chung luồng pending/approval/RBAC. |
| `/api/auth/change-password` | `POST` | Đã đăng nhập | Đổi mật khẩu cá nhân (áp dụng cho cả tài khoản Admin & user nội bộ). |
| `/api/admin/users` | `GET`, `POST` | `admin`+ | Xem danh sách user (ưu tiên `pending` lên đầu), tạo user mới. |
| `/api/admin/users/:id` | `PATCH`, `DELETE` | `admin`+ | Phê duyệt, từ chối, khóa/mở khóa, gán Role hoặc xóa user. |
| `/api/access-logs` | `POST` | Đã đăng nhập | Ghi nhận lịch sử truy cập của người dùng. |
| `/api/admin/access-logs` | `GET`, `DELETE` | `admin`+ | Xem và dọn dẹp lịch sử truy cập tại `/admin`. |

---

## Khắc Phục Sự Cố (Troubleshooting)

- **Lỗi `auth/unauthorized-domain` (thường gặp trên `172.16.52.114` hoặc domain mới)**:
  - *Nguyên nhân*: Server chưa cấu hình `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` (nên frontend rơi về Firebase mặc định của AI Studio), hoặc đang truy cập bằng IP trực tiếp.
  - *Cách xử lý*: Gắn tên miền **HTTPS**, điền `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` vào `.env`, khởi động lại server và kiểm tra `/api/auth/status` trả về `"googleAuthMode":"oauth2"`.
- **Lỗi `Error 400: redirect_uri_mismatch` từ Google**:
  - *Nguyên nhân*: `googleOAuthRedirectUri` của server không khớp với giá trị trong Google Cloud Console.
  - *Cách xử lý*: Chạy `curl https://<domain>/api/auth/status`, copy chính xác trường `googleOAuthRedirectUri` và dán vào mục **Authorized redirect URIs** trong Google Cloud Console.
- **Lỗi `INVALID_OAUTH_STATE` sau khi chọn tài khoản Google**:
  - *Nguyên nhân*: Reverse Proxy không truyền `X-Forwarded-Proto: https` (làm cookie `Secure` bị trình duyệt chặn), hoặc trình duyệt đang chặn cookie trong chế độ ẩn danh nghiêm ngặt.
  - *Cách xử lý*: Kiểm tra đủ `proxy_set_header X-Forwarded-Proto $scheme;` trong Nginx và truy cập đúng qua HTTPS của tên miền chính.
- **Lỗi `google-analytics.com/mp/collect ... net::ERR_ADDRESS_INVALID`**:
  - *Nguyên nhân*: Extension/trình chặn quảng cáo trên trình duyệt chặn request telemetry bên ngoài; ứng dụng không chứa mã theo dõi Google Analytics.
