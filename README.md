# Viendat Infrastructure Skill Matrix

Web dashboard quản lý, đánh giá và trực quan hóa ma trận năng lực kỹ thuật hạ tầng theo thời gian thực. Hệ thống sử dụng **xác thực tài khoản nội bộ (Local Account)** kết hợp quy trình **tự đăng ký chờ Admin phê duyệt**, **phân quyền 4 cấp (RBAC)**, **xuất báo cáo PDF kèm biểu đồ & Radar năng lực**, và **lịch sử truy cập** tại `/admin`.

---

## Mục Lục
- [Tổng Quan & Tính Năng Chính](#tổng-quan--tính-năng-chính)
- [Kiến Trúc & Cấu Trúc Thư Mục](#kiến-trúc--cấu-trúc-thư-mục)
- [Yêu Cầu Hệ Thống (Prerequisites)](#yêu-cầu-hệ-thống-prerequisites)
- [Cài Đặt Nhanh (Local / Server)](#cài-đặt-nhanh-local--server)
- [Cấu Hình Biến Môi Trường (`.env`)](#cấu-hình-biến-môi-trường-env)
- [Cấu Hình Nginx Reverse Proxy (Tùy Chọn)](#cấu-hình-nginx-reverse-proxy-tùy-chọn)
- [Khởi Chạy & Quản Lý Tiến Trình Production (PM2 / systemd)](#khởi-chạy--quản-lý-tiến-trình-production-pm2--systemd)
- [Quy Trình Sử Dụng Lần Đầu & Duyệt Tài Khoản Nội Bộ](#quy-trình-sử-dụng-lần-đầu--duyệt-tài-khoản-nội-bộ)
- [Kiểm Tra & Build (`lint` / `build`)](#kiểm-tra--build-lint--build)
- [Tài Liệu API](#tài-liệu-api)
- [Khắc Phục Sự Cố (Troubleshooting)](#khắc-phục-sự-cố-troubleshooting)

---

## Tổng Quan & Tính Năng Chính

- **Ma trận kỹ năng & Phân tích trực quan**: Lọc theo Domain, nhân sự, cấp độ (`0–4`); biểu đồ phân bố năng lực, biểu đồ cột & xuất báo cáo **Excel / CSV / PDF** (kèm biểu đồ phân bố + biểu đồ **Radar** so sánh từng thành viên với mặt bằng chung của team).
- **Xác thực tài khoản nội bộ (Local-Only Authentication)**:
  - Hoạt động độc lập qua cả **tên miền HTTPS**, **HTTP nội bộ**, hay **địa chỉ IP trực tiếp** (vd: `http://172.16.52.114:3000`) mà không phụ thuộc dịch vụ đăng nhập bên ngoài.
  - Mật khẩu băm an toàn bằng **`scrypt` + salt ngẫu nhiên 16 byte** (so sánh bằng `crypto.timingSafeEqual`); token phiên ký **HMAC-SHA256** lưu hoàn toàn trong bộ nhớ ứng dụng.
  - Hỗ trợ người dùng (kể cả Admin) tự đổi mật khẩu cá nhân.
- **Quy trình đăng ký & kiểm soát truy cập**:
  - Người dùng mới tự đăng ký tại tab **Đăng Ký Tài Khoản**; hồ sơ được tạo ở trạng thái **`pending` (Chờ duyệt)** với quyền tối thiểu `viewer`.
  - Chỉ tài khoản đã được Admin phê duyệt (`approved`) và đang mở khóa (`isActive: true`) mới được phép đăng nhập vào dashboard.
- **Trang Quản Trị `/admin` (4 cấp Role)**:
  - Các cấp quyền: `viewer` (Cấp 1), `manager` (Cấp 2), `admin` (Cấp 3), `super_admin` (Cấp 4).
  - Admin có thể phê duyệt, từ chối, tạm khóa/mở khóa, đặt lại mật khẩu, gán Role và theo dõi nhật ký truy cập (IP, trình duyệt, hệ điều hành, thiết bị, đường dẫn).

---

## Kiến Trúc & Cấu Trúc Thư Mục

- **Frontend (Presentation)**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons.
- **Backend (Application / API)**: Node.js + Express (`server.ts`) phục vụ cả Vite dev middleware (dev) lẫn static bundle `dist/` (production), xử lý xác thực nội bộ, RBAC `/admin`, đồng bộ Excel/SharePoint.
- **Lưu trữ (Infrastructure / Persistence)**:
  - Dữ liệu người dùng (`data/users.json`), khóa phiên tự sinh (`data/.session_secret`), lịch sử truy cập server và dữ liệu kỹ năng lưu dạng JSON trong `data/` (được chặn truy cập HTTP trực tiếp qua route `/data`).
  - Firebase Firestore (`access_logs`) đồng bộ log truy cập khi bật cấu hình Firebase.

```text
.
├── server.ts                    # Máy chủ Express (Local Auth, Register/Approval, Admin RBAC, Static/Vite)
├── index.html                   # Entry HTML
├── package.json                 # Dependencies và npm scripts (dev, build, start, lint)
├── vite.config.ts               # Cấu hình Vite & Tailwind CSS
├── firebase-applet-config.json  # Cấu hình Firestore mặc định cho log truy cập (tùy chọn ghi đè qua env)
├── firestore.rules              # Security rules cho Cloud Firestore
├── .env.example                 # Mẫu biến môi trường (sao chép thành .env)
├── scripts/
│   └── sync_sharepoint.py       # Script Python đồng bộ dữ liệu Excel từ SharePoint
├── data/                        # Dữ liệu runtime (users.json, .session_secret, skills_current.json...)
└── src/
    ├── App.tsx                  # Điều phối giao diện chính, phân quyền và router (/admin)
    ├── firebase.ts              # Khởi tạo Firestore SDK phục vụ lưu log truy cập
    ├── components/
    │   ├── LoginPage.tsx        # Khởi tạo Admin lần đầu, Đăng nhập & Đăng ký tài khoản nội bộ
    │   ├── AdminPage.tsx        # Quản lý user, duyệt tài khoản đăng ký mới, gán Role, Access Logs
    │   ├── PrintChartsSection.tsx # Biểu đồ phân bố & Radar năng lực cho chế độ Print/Export PDF
    │   └── ...                  # Các component bảng ma trận, modal, lọc, chi tiết
    ├── types/                   # Định nghĩa kiểu TypeScript (auth, skill matrix)
    └── utils/                   # Tiện ích parse dữ liệu, xuất file, ghi log truy cập
```

---

## Yêu Cầu Hệ Thống (Prerequisites)

- **Node.js** `>= 20.x` và **npm** `>= 10.x`
- **Python 3** (tùy chọn, dùng cho tính năng đồng bộ SharePoint trong `scripts/sync_sharepoint.py`)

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

Mở file `.env` và điều chỉnh các giá trị cần thiết (có thể để mặc định nếu khởi tạo Admin qua giao diện web).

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

| Biến môi trường | Bắt buộc? | Mô tả & Ghi chú |
| :--- | :---: | :--- |
| `ADMIN_SESSION_SECRET` | Tự động | Chuỗi ký token phiên (>= 32 ký tự). Nếu bỏ trống, server **tự động sinh và lưu an toàn** tại `data/.session_secret` (quyền `0600`) để giữ phiên đăng nhập sau khi restart. |
| `PORT` | Không | Cổng chạy Node.js (mặc định `3000`). |
| `APP_URL` | Không | URL public của server (vd: `https://skills.company.com`). |
| `CORS_ALLOWED_ORIGINS` | Không | Danh sách origin bổ sung được phép gọi `/api/*`, cách nhau bằng dấu phẩy. |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Không | Nếu bỏ trống, hệ thống sẽ hiển thị form **Khởi Tạo Tài Khoản Quản Trị Đầu Tiên** trên giao diện web khi truy cập lần đầu. |
| `SHAREPOINT_EXCEL_URL` | Không | Link tải trực tiếp file Excel từ SharePoint/OneDrive để đồng bộ dữ liệu một chạm. |
| `VITE_FIREBASE_*` | Không | Ghi đè cấu hình Firestore nếu muốn lưu `access_logs` sang Firebase project riêng. |

---

## Cấu Hình Nginx Reverse Proxy (Tùy Chọn)

Nếu triển khai sau Nginx với tên miền riêng:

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

## Quy Trình Sử Dụng Lần Đầu & Duyệt Tài Khoản Nội Bộ

1. **Khởi tạo Super Admin đầu tiên**:
   - Mở trình duyệt tới trang chủ ứng dụng (vd: `http://172.16.52.114:3000` hoặc `https://skills.company.com`).
   - Tại form **Khởi Tạo Tài Khoản Quản Trị Đầu Tiên**, nhập Họ tên, Email, Username và Mật khẩu (tối thiểu 8 ký tự) để tạo tài khoản **Super Admin (Cấp 4)**.
2. **Người dùng mới tự đăng ký tài khoản nội bộ**:
   - Người dùng chuyển sang tab **Đăng Ký Tài Khoản**, nhập Họ tên, Email, Username và Mật khẩu (tối thiểu 8 ký tự).
   - Hệ thống tạo tài khoản ở trạng thái **`pending` (Chờ Admin phê duyệt)** với Role mặc định là `viewer` và chưa cho phép đăng nhập dashboard.
3. **Admin phê duyệt & phân quyền**:
   - Super Admin / Admin đăng nhập và truy cập **`/admin`** (hoặc bấm nút **Admin** trên thanh tiêu đề).
   - Chọn tài khoản đang chờ ở mục **Tài Khoản Đăng Ký Mới Chờ Phê Duyệt** → chọn **Role** (`viewer`, `manager`, `admin`, `super_admin`) → bấm **Phê duyệt** (hoặc **Từ chối / Khóa / Đặt lại mật khẩu**).
4. **Đăng nhập sử dụng**:
   - Sau khi được duyệt, người dùng quay lại tab **Đăng Nhập**, nhập Username (hoặc Email) + Mật khẩu để truy cập đúng các chức năng theo Role được gán.

---

## Kiểm Tra & Build (`lint` / `build`)

```bash
# Kiểm tra TypeScript
npm run lint

# Build bundle frontend vào dist/
npm run build
```

Kiểm tra nhanh trạng thái backend:
```bash
curl -s http://127.0.0.1:3000/api/auth/status
```

---

## Tài Liệu API

| Endpoint | Method | Quyền hạn | Mô tả |
| :--- | :--- | :--- | :--- |
| `/api/auth/status` | `GET` | Công khai | Kiểm tra trạng thái khởi tạo Admin và tổng số tài khoản hiện có. |
| `/api/auth/setup` | `POST` | Công khai *(1 lần)* | Khởi tạo tài khoản Super Admin đầu tiên khi chưa có admin. |
| `/api/auth/register` | `POST` | Công khai | Đăng ký tài khoản nội bộ mới (`status: pending`, `role: viewer`, chờ Admin duyệt). |
| `/api/auth/login` | `POST` | Công khai | Đăng nhập tài khoản nội bộ (`{ username, password }`), kiểm tra trạng thái duyệt & khóa. |
| `/api/auth/logout` | `POST` | Đã đăng nhập | Thu hồi token phiên hiện tại. |
| `/api/auth/change-password` | `POST` | Đã đăng nhập | Đổi mật khẩu cá nhân (áp dụng cho cả tài khoản Admin & user nội bộ). |
| `/api/admin/users` | `GET`, `POST` | `admin`+ | Xem danh sách user (ưu tiên `pending` lên đầu), tạo user mới. |
| `/api/admin/users/:id` | `PATCH`, `DELETE` | `admin`+ | Phê duyệt, từ chối, khóa/mở khóa, đặt lại mật khẩu, gán Role hoặc xóa user. |
| `/api/access-logs` | `POST` | Đã đăng nhập | Ghi nhận lịch sử truy cập của người dùng. |
| `/api/admin/access-logs` | `GET`, `DELETE` | `admin`+ | Xem và dọn dẹp lịch sử truy cập tại `/admin`. |

---

## Khắc Phục Sự Cố (Troubleshooting)

- **Đăng nhập thất bại với thông báo tài khoản đang chờ phê duyệt (`pending`)**:
  - *Nguyên nhân*: Tài khoản mới tự đăng ký chưa được Admin duyệt tại `/admin`.
  - *Cách xử lý*: Liên hệ Admin/Super Admin vào mục `/admin` → khu vực **Tài Khoản Đăng Ký Mới Chờ Phê Duyệt** → chọn Role và bấm **Duyệt**.
- **Lỗi HTTP `429` khi đăng nhập hoặc đăng ký**:
  - *Nguyên nhân*: Quá 10 lần đăng nhập sai hoặc gửi đăng ký liên tiếp trong 15 phút từ cùng một IP.
  - *Cách xử lý*: Chờ 15 phút hoặc kiểm tra lại tên đăng nhập/mật khẩu chính xác.
- **Phiên đăng nhập bị mất sau khi khởi động lại server**:
  - *Nguyên nhân*: Tiến trình Node.js không có quyền ghi vào `data/.session_secret` và chưa đặt `ADMIN_SESSION_SECRET` trong `.env`.
  - *Cách xử lý*: Đảm bảo quyền ghi cho thư mục `data/` hoặc khai báo cố định `ADMIN_SESSION_SECRET` (>= 32 ký tự) trong `.env`.
