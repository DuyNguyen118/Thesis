# Số hóa biểu mẫu thực tập M02 / M03

Hệ thống đọc tự động bản scan PDF của hai biểu mẫu thực tập và đưa kết quả lên web để giảng viên xem lại:

- **M02 – Internship Evaluation** (4–10 trang): 12 câu chọn một (ô checkbox), bảng Attendance/Punctuality, OVERALL PERFORMANCE.
- **M03 – Labour Market's Feedback** (2 trang): 12 hàng Likert thang 1–5.

Máy tìm ô và bảng, nhận ô nào được đánh dấu, ghép vào đúng câu hỏi, gắn cờ những chỗ không chắc, và cắt ảnh con dấu công ty + chữ ký người đánh giá. Chữ viết tay (tên, điểm, nhận xét) **không** OCR.

**Kết quả hiện tại** (28 tài liệu có đáp án, 2026-12-26): nhận đúng loại biểu mẫu 28/28; câu/hàng đúng **375/378 (99.2%)**; 3 câu sai **đều được gắn cờ** cần xem lại (0 câu sai lọt qua). Đây là kết quả trên tập phát triển: ngưỡng và luật được chỉnh trên chính 28 tài liệu này.

---

## Mục lục

1. [Kiến trúc](#1-kiến-trúc)
2. [Cấu trúc thư mục](#2-cấu-trúc-thư-mục)
3. [Cài đặt](#3-cài-đặt)
4. [Bộ quét Python](#4-bộ-quét-python)
5. [Backend API](#5-backend-api)
6. [Xử lý sự cố](#6-xử-lý-sự-cố)
7. [Tài liệu liên quan](#7-tài-liệu-liên-quan)

---

## 1. Kiến trúc

```
 Sinh viên  ──► web-student/  (Vite + React) ──┐
                                               ├─HTTP/JSON─► api/ (Express + Prisma) ──► PostgreSQL
 Giảng viên ──► web-lecturer/ (Vite + React) ──┘              │
                                                              └─ hàng đợi, 1 file/lần ─► python -m scanner.pipeline.extract
                                                                                          (OpenCV + Tesseract + CNN)
```

Bộ quét Python (3 tầng):

1. **Định vị hình học** (OpenCV + Tesseract): render 300 DPI, chỉnh nghiêng, tự học mẫu ô từ chính tài liệu, tìm bảng bằng hình thái học, OCR nhãn.
2. **Nhận dấu**: luật đo mực quyết định; CNN nhỏ (~80k tham số, CPU) chỉ *cứu* dấu luật bỏ sót.
3. **Ghép câu hỏi** (`forms/*.json` + RapidFuzz): lựa chọn nào chưa có ô thì tìm lại ngay bên trái nhãn in của nó; căn chỉnh giữ thứ tự giữa ô tìm được và lựa chọn chuẩn, gắn cờ câu có 0 / ≥ 2 dấu, trang mờ, thiếu ô…

Dữ liệu: mỗi bản nộp có **1 dòng câu trả lời**, mỗi câu một cột `q1, q2, …` đánh số liên tục theo thứ tự câu (hàng bảng tính là một câu): `m02_answers` (15 cột, nhãn chữ **đầy đủ** của lựa chọn: lấy theo thứ hạng máy chọn từ `labels` trong `forms/M02.json` (nguyên văn biểu mẫu), không lấy chữ OCR) và `m03_answers` (12 cột, điểm 1–5). Bảng ánh xạ câu → cột và tiêu đề câu nằm ở `api/src/services/answers.mapping.ts`. Giảng viên sửa thì lịch sử ghi vào `corrections`. Kết quả thô của máy (giá trị gốc, cờ, trang) giữ nguyên trong `submissions.result` (JSONB) để truy vết.

---

## 2. Cấu trúc thư mục

```text
Thesis/
├── scanner/                  # Bộ quét Python
│   ├── requirements.txt
│   ├── pipeline/             #   CHẠY THẬT (api/ gọi); không import gì từ tools/
│   │   ├── extract.py        #     điểm vào: PDF -> result.json + ảnh trang + ảnh con dấu/chữ ký
│   │   ├── page_image.py     #     render PDF, nhị phân hóa, xoay thẳng, đường kẻ, chất lượng trang
│   │   ├── page_text.py      #     OCR + lấy chữ theo vị trí
│   │   ├── checkbox_reader.py#     tìm ô vuông + quyết định ô có dấu
│   │   ├── table_reader.py   #     tìm bảng điểm + cột có dấu
│   │   ├── tick_cnn.py       #     CNN cứu dấu nhạt luật bỏ sót + cách cắt ảnh ô
│   │   ├── answer_mapping.py #     nhận loại biểu mẫu + ghép ô/hàng vào câu hỏi + cờ
│   │   ├── label_rescue.py   #     tìm lại ô bị sót nhờ nhãn in bên cạnh
│   │   └── seal_signature.py #     cắt ảnh con dấu công ty, chữ ký người đánh giá
│   └── tools/                #   ĐO / GÁN NHÃN / TRAIN cho đồ án (web không dùng)
│       ├── debug_scan.py     #     quét 1 file, in kết quả thô + ảnh output/*_scan.png
│       ├── simulate.py       #     vẽ dấu giả lên mẫu trắng rồi chấm
│       ├── evaluate_boxes.py, evaluate_answers.py   # chấm mức ô / mức câu trả lời
│       ├── regress.py        #     kiểm thử hồi quy (+ regress_baseline.json)
│       ├── make_truth.py     #     sinh nháp đáp án để người sửa tay
│       └── build_dataset.py, train_cnn.py           # dữ liệu + train CNN
├── forms/                    # Mô tả biểu mẫu M02.json, M03.json (dùng chung scanner + api)
├── api/                      # Backend Express + TypeScript + Prisma 7
│   ├── prisma/               #   schema.prisma, migrations/
│   └── src/
│       ├── server.ts         #   điểm vào: listen + quét tiếp bản nộp dở
│       ├── app.ts            #   ứng dụng Express: middleware chung -> /api -> 404 -> xử lý lỗi
│       ├── config/           #   index.ts (đọc + kiểm tra .env bằng zod), database.ts (PrismaClient)
│       ├── constants/        #   hằng số dùng chung: <chủ đề>.constant.ts, export ở index.ts (import "@/constants")
│       ├── utils/            #   hàm dùng chung: <chủ đề>.util.ts, export ở index.ts (import "@/utils")
│       ├── routes/           #   index.ts gom /health, /auth, /students, /submissions
│       ├── middlewares/      #   auth, rateLimit, upload, validate (zod), error
│       ├── validators/       #   schema zod cho body
│       ├── docs/openapi.ts   #   spec OpenAPI → Swagger UI ở /api/docs
│       ├── controllers/      #   đọc request đã kiểm tra -> gọi service -> response
│       ├── services/         #   nghiệp vụ, phân quyền, hàng đợi quét (không biết HTTP)
│       ├── types/            #   SessionUser, kiểu res.locals
│       └── scripts/seed.ts   #   tài khoản mẫu (dev)
├── docker-compose.yml        # Backend dev: PostgreSQL + API (ảnh: api/Dockerfile)
├── web-student/              # Web sinh viên: Vite + React Router (đường dẫn: src/App.tsx, màn hình: src/screens/)
├── web-lecturer/             # Web giảng viên: cùng cấu trúc, dự án độc lập
├── docs/                     # tài liệu làm việc riêng (không commit)
├── README.md
│
│   (không commit — .gitignore)
├── data/                     # samples/*.pdf, truth/*.json, crops/ — chứa thông tin sinh viên
├── output/                   # *_scan.png, *_scan.json của tools/debug_scan.py
├── models/                   # marker_cnn.pt (file này CÓ commit), marker_metrics.json
└── storage/                  # file upload + kết quả của web
```

Mọi lệnh chạy từ **thư mục gốc** `Thesis/`, dạng module: `python -m scanner.pipeline.<tên>` / `python -m scanner.tools.<tên>`.

---

## 3. Cài đặt

Backend chạy bằng **Docker**. Lệnh viết cho **Git Bash** (terminal của VS Code), chạy tại `c:/dev/Thesis`.

### 3.1. Yêu cầu

| Thành phần | Dùng để |
| :--- | :--- |
| Docker Desktop | Chạy backend: PostgreSQL 18, API, bộ quét (Python + Tesseract có sẵn trong ảnh) |
| Node.js 22+ (kèm npm) | Chạy `web-student/`, `web-lecturer/`; gợi ý code và kiểm tra kiểu cho `api/` trong VS Code |
| Python 3.12+ (x64), Tesseract 5.x | Chỉ khi dùng `scanner/tools` (mục 3.5) |

### 3.2. Chạy backend

Lần đầu:

```bash
cp api/.env.example api/.env               # 1. tạo .env rồi điền JWT_SECRET (≥ 32 ký tự), tạo chuỗi bằng lệnh dưới
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
docker compose up                          # 2. tải, build (lâu) rồi chạy; tự tạo bảng
docker compose exec api npm run db:seed    # 3. tài khoản mẫu (mở terminal khác)
(cd api && npm install)                    # 4. thư viện cho VS Code (cần có api/.env trước)
```

Các lần sau chỉ cần mở Docker Desktop và chạy `docker compose up`. API: <http://localhost:4000>, Swagger: <http://localhost:4000/api/docs>, kiểm tra: `curl localhost:4000/api/health`.

| Việc | Lệnh |
| :--- | :--- |
| Chạy nền / xem log | `docker compose up -d` / `docker compose logs -f api` |
| Dừng (giữ dữ liệu) | `Ctrl+C` hoặc `docker compose down` |
| Sau khi đổi `api/package.json`, `api/tsconfig.json`, `scanner/requirements.txt` | `docker compose up --build` |
| Tạo migration sau khi sửa `schema.prisma` | `docker compose exec api npx prisma migrate dev --name <ten>`, rồi `docker compose restart api` và `(cd api && npm run db:generate)` để VS Code nhận kiểu mới |
| Mở SQL | `docker compose exec db psql -U thesis` |
| **Xóa sạch** database | `docker compose down -v` |

- Sửa code trong `api/src` thì server tự khởi động lại; sửa `scanner/pipeline` có hiệu lực từ lần quét sau.
- pgAdmin: `localhost:5432`, user / mật khẩu / database đều là `thesis`. Dữ liệu nằm trong volume `thesis_db-data` của Docker.
- File upload và kết quả quét nằm ở `storage/` trên máy.

### 3.3. Biến môi trường và tài khoản mẫu

Biến trong `api/.env` (không nằm trong git; sai / thiếu thì server dừng và báo tên biến). Các biến có dấu (\*) được `docker-compose.yml` đặt sẵn, giá trị trong `.env` chỉ dùng khi chạy không qua Docker:

| Biến | Ý nghĩa | Mặc định |
| :--- | :--- | :--- |
| `JWT_SECRET` | Khóa ký phiên đăng nhập, ≥ 32 ký tự | (bắt buộc) |
| `WEB_ORIGIN` | Các địa chỉ web được gọi API, cách nhau bằng dấu phẩy | `http://localhost:3000,http://localhost:3001` |
| `UPLOAD_ROLES` | Vai trò được upload, phân cách bằng dấu phẩy (`STUDENT`, `LECTURER`, `STAFF`; đã chốt: sinh viên tự nộp) | `STUDENT` |
| `MAX_UPLOAD_MB`, `SCAN_TIMEOUT_S` | Giới hạn file, thời gian quét tối đa | `30`, `300` |
| `EXTRACT_MODULE` | Module bộ quét, chạy `python -m` từ gốc repo | `scanner.pipeline.extract` |
| `DATABASE_URL` (\*) | Kết nối PostgreSQL | (bắt buộc) |
| `PORT` (\*) | Cổng API | `4000` |
| `PYTHON`, `STORAGE_DIR` (\*) | Đường dẫn (tính từ `api/`) | `../.venv/Scripts/python.exe`, `../storage` |
| `NODE_ENV` (\*) | `development` / `production`. Bỏ trống: `npm run dev` = development, `npm start` (bản build) = production | tự nhận |

Tài khoản mẫu (`db:seed`), mật khẩu chung `Thesis@123`:

| Email | Vai trò |
| :--- | :--- |
| `lecturer@test.local` | LECTURER – giảng viên hướng dẫn: xem, sửa, duyệt |
| `staff@test.local` | STAFF – khoa: thấy mọi sinh viên |
| `student@test.local` | STUDENT – MSSV `ITITIU00001`, GVHD là `lecturer` |

### 3.4. Frontend `web-student/`, `web-lecturer/`

Hai dự án độc lập, mỗi web chạy ở một terminal:

```bash
cd web-student  && npm install && npm run dev    # web sinh viên: http://localhost:3000
cd web-lecturer && npm install && npm run dev    # web giảng viên: http://localhost:3001
```

`components/ui`, `lib`, `styles` được chép riêng ở mỗi web: sửa một bên không ảnh hưởng bên kia.

### 3.5. Python cho `scanner/tools`

Chỉ cần khi đo đạc, gán nhãn, train CNN. Cài Tesseract 5.x tại `C:\Program Files\Tesseract-OCR\`, rồi:

```bash
python -m venv .venv
source .venv/Scripts/activate
pip install -r scanner/requirements.txt   # có sẵn bản PyTorch CPU
export PYTHONIOENCODING=utf-8        # để in tiếng Việt (PowerShell: $env:PYTHONIOENCODING='utf-8')
python -m scanner.tools.debug_scan data/samples/M03_LABOUR-MARKET-FEEDBACK.pdf   # chạy được là sẵn sàng
# models/marker_cnn.pt có trong repo; mất thì train lại: python -m scanner.tools.train_cnn --fold -1
```

### 3.6. Chạy API không qua Docker (dự phòng)

Cần mục 3.5 và một PostgreSQL 18 (bản cài trên Windows, hoặc chỉ chạy `docker compose up -d db`). Với bản cài trên Windows, tạo tài khoản và database trước:

```bash
psql -U postgres -h localhost -c "CREATE USER thesis WITH PASSWORD 'thesis' CREATEDB;" -c "CREATE DATABASE thesis OWNER thesis;"
```

Sau đó sửa `DATABASE_URL` trong `api/.env` cho đúng, rồi:

```bash
cd api
npm install                          # cài gói + tự sinh Prisma Client
npm run db:migrate                   # tạo bảng
npm run db:seed                      # tài khoản mẫu (chỉ DB mới)
npm run dev                          # http://localhost:4000
```

Không chạy song song với Docker: API trùng cổng 4000, PostgreSQL trùng cổng 5432.

---

## 4. Bộ quét Python

### 4.1. Quét

| Mục đích | Lệnh | Ghi chú |
| :--- | :--- | :--- |
| Quét 1 file, xem ảnh | `python -m scanner.tools.debug_scan data/samples/Data1.1.pdf` | Ghi `output/<file>_p<n>_scan.png` + `output/<file>_scan.json` |
| Chỉ dùng luật | `... debug_scan <pdf> --no-cnn` | Mặc định: luật + CNN cứu dấu (`CNN_RESCUE` = 0.90) |
| Quét cho web | `python -m scanner.pipeline.extract <pdf> --out storage/test/X --form M02` | `result.json`, `pages/p<n>.jpg`, `crops/*.png`; mã thoát 0 / 2 lỗi đầu vào / 3 không nhận ra biểu mẫu |
| Quét lại toàn bộ (có tiến độ) | `ls data/samples/*.pdf \| xargs -P 2 -I{} sh -c 'python -m scanner.tools.debug_scan "{}" > /dev/null && echo "xong {}"'` | Chạy sau mỗi thay đổi nhận diện |

Ảnh `*_scan.png`: ô xanh = trống, ô đỏ = có dấu, viền cam `?` = cần xem lại (sát ngưỡng, hoặc ô tìm lại được mà có dấu), băng cam "NEEDS REVIEW" = trang mờ/nhạt.

### 4.2. Mô phỏng (kiểm tra độ bền)

Tự vẽ dấu giả lên biểu mẫu trắng rồi kiểm tra máy đọc lại đúng không:

```bash
python -m scanner.tools.debug_scan data/samples/M02_Intern-evaluation-template.pdf --simulate
python -m scanner.tools.debug_scan data/samples/M02_Intern-evaluation-template.pdf --simulate --seed 7 --overshoot 0.3 --rotate 1.5   # dấu tràn viền, xoay 1.5°
python -m scanner.tools.debug_scan data/samples/M02_Intern-evaluation-template.pdf --simulate --seed 3 --mixed                       # trộn ô nhỏ viền mảnh
```

Tùy chọn thêm: `--styles cross,tick,circle,fill,dash`, `--light 0.3` (mực nhạt).

### 4.3. Kiểm thử và chấm điểm

| Mục đích | Lệnh | Ghi chú |
| :--- | :--- | :--- |
| **Kiểm thử hồi quy** | `python -m scanner.tools.regress -j 2` | 46 lượt (28 tài liệu thật + 18 mô phỏng), ~5 phút; máy 8 GB RAM nên giữ `-j 2`; báo "KÉM HƠN" nếu tụt so với `scanner/tools/regress_baseline.json`. **Bắt buộc** trước/sau khi sửa nhận diện |
| Nâng mốc | `python -m scanner.tools.regress --update-baseline -j 2` | Chỉ khi mọi lượt `ok` và đã kiểm tra bằng ảnh |
| Chấm ô/dấu | `python -m scanner.tools.evaluate_boxes` | So `output/*_scan.json` với `data/truth/` |
| Chấm câu trả lời | `python -m scanner.tools.evaluate_answers -v` | Quan trọng nhất: dòng **SAI KHÔNG CỜ** phải là 0 |
| Soát file đáp án | `python -m scanner.tools.evaluate_answers --audit` | Mỗi câu đúng 1 dấu, đủ ô, nhãn không rác |

Thứ tự khi đánh giá lại: `--audit` → quét lại toàn bộ → `evaluate_answers -v` → `regress`.

### 4.4. Thêm tài liệu có đáp án mới

```bash
python -m scanner.tools.debug_scan data/samples/TenFile.pdf
python -m scanner.tools.make_truth output/TenFile_scan.json     # sinh nháp data/truth/TenFile.json
# xem output/TenFile_p*_scan.png, sửa chỗ máy sai trong file đáp án, đặt "verified": true
python -m scanner.tools.evaluate_answers --audit
python -m scanner.tools.evaluate_boxes output/TenFile_scan.json
```

Câu người điền bỏ trống thật: thêm `"known_blank": ["<câu>"]` hoặc `["<câu>.<hàng>"]` vào file đáp án.

### 4.5. CNN phân loại dấu

| Mục đích | Lệnh | Ghi chú |
| :--- | :--- | :--- |
| Sinh ảnh cắt 64×64 | `python -m scanner.tools.build_dataset` | 40 seed × 2 mẫu + mọi file thật, ~10-12 phút; `--only real` sau khi sửa đáp án |
| Train mô hình dùng thật | `python -m scanner.tools.train_cnn --fold -1` | Học mô phỏng + mọi file thật → `models/marker_cnn.pt` (commit lại file này) |
| Đánh giá chéo | `python -m scanner.tools.train_cnn --fold 0 --out <thư mục tạm>` rồi `--fold 1` | Chia theo sinh viên; `--out` để không ghi đè mô hình |

---

## 5. Backend API

Tất cả dưới `http://localhost:4000/api`. Đăng nhập trả cookie `httpOnly`; các route khác cần cookie này. Lỗi luôn có dạng `{ error, details? }` (`details` chỉ ra trường sai khi body sai định dạng).

**Tài liệu API (Swagger):** mở <http://localhost:4000/api/docs> khi backend đang chạy. Bấm **Try it out** ở `POST /auth/login/student` (hoặc `/lecturer`) để đăng nhập, sau đó các request khác tự gửi cookie. Spec OpenAPI thô ở `/api/docs.json` (import được vào Postman). Swagger **tắt ở production** (trả 404). Spec nằm ở `api/src/docs/openapi.ts`, nên khi thêm hoặc đổi route nhớ sửa cả file này. Body request lấy từ schema zod trong `validators/`.

**Phiên đăng nhập:** token chỉ mang id + `sessionVersion`; người dùng được đọc lại từ DB mỗi request. Đổi mật khẩu / khoa đặt lại mật khẩu → mọi phiên cũ hết hiệu lực ngay; tài khoản bị khóa (`is_active = false`) → bị đăng xuất ngay. Tài khoản còn mật khẩu tạm (`mustChangePassword`) chỉ gọi được `/auth/me`, `/auth/change-password`, `/auth/logout`. Đăng nhập / đổi mật khẩu sai 5 lần → khóa 15 phút (429).

| Phương thức | Đường dẫn | Quyền | Chức năng |
| :--- | :--- | :--- | :--- |
| GET | `/health` | – | `{ ok, db: "up" }`; 503 khi mất kết nối DB |
| POST | `/auth/login/student` | – | Web sinh viên: `{studentId, password}` (`studentId` = MSSV) → cookie phiên (8 giờ) |
| POST | `/auth/login/lecturer` | – | Web giảng viên, khoa: `{email, password}` → cookie phiên (8 giờ) |
| POST | `/auth/logout` | – | Xóa cookie (204) |
| GET | `/auth/me` | đăng nhập | Người dùng hiện tại |
| POST | `/auth/change-password` | đăng nhập | `{currentPassword, newPassword}` → bỏ mật khẩu tạm, thu hồi mọi phiên cũ, cấp cookie mới |
| GET | `/students/me` | STUDENT | Hồ sơ của mình: MSSV, họ tên, email, công ty, đợt thực tập, giảng viên hướng dẫn, `reports` (trạng thái báo cáo M02 / M03) |
| POST | `/students` | STAFF | Nhập danh sách sinh viên → tài khoản + mật khẩu tạm (≤ 500 / lần) |
| POST | `/students/:id/reset-password` | STAFF | Mật khẩu tạm mới, thu hồi mọi phiên của sinh viên |
| POST | `/submissions` | `UPLOAD_ROLES` | Upload multipart: `file` (PDF), `formType` (M02/M03), `studentId` (khi khoa upload hộ) → vào hàng đợi quét |
| GET | `/submissions` | đăng nhập | Danh sách bản nộp được xem |
| GET | `/submissions/:id` | đăng nhập | Chi tiết + câu trả lời + `result` |
| PATCH | `/submissions/:id/review` | LECTURER | `{status: APPROVED \| REJECTED, note}` duyệt / yêu cầu nộp lại bản mới nhất (REJECTED bắt buộc `note`) |
| GET | `/submissions/:id/files/pages/p1.jpg` | đăng nhập | Ảnh trang; `.../files/crops/company_seal.png`, `evaluator_signature.png` |
| GET | `/submissions/queue` | đăng nhập | Trạng thái hàng đợi |

Phạm vi xem: sinh viên – bài của mình; giảng viên – sinh viên mình hướng dẫn; khoa – tất cả.

Trạng thái báo cáo (không lưu cột riêng, suy ra từ bản nộp mới nhất của mỗi biểu mẫu): chưa có bản nộp → `NOT_SUBMITTED` (Chưa nộp báo cáo); `reviewStatus` PENDING → `SUBMITTED` (Đã nộp báo cáo); APPROVED → `COMPLETED` (Hoàn thành báo cáo); REJECTED → `RESUBMIT_REQUIRED` (Yêu cầu nộp lại báo cáo). Sinh viên nộp bản mới thì trạng thái tự về `SUBMITTED`; biểu mẫu đã `COMPLETED` hoặc bản nộp trước chưa quét xong thì không nộp được (409).

Thử bằng `curl`:

```bash
curl -c /tmp/ck.txt -H "Content-Type: application/json" -d '{"studentId":"ITITIU00001","password":"Thesis@123"}' http://localhost:4000/api/auth/login/student
curl -b /tmp/ck.txt -F "formType=M02" -F "file=@data/samples/Data1.1.pdf" http://localhost:4000/api/submissions
curl -b /tmp/ck.txt http://localhost:4000/api/submissions/<id>   # id (UUID) lấy từ response upload; sau ~30 giây: scanStatus DONE
```

---

## 6. Xử lý sự cố

| Triệu chứng | Nguyên nhân | Cách xử lý |
| :--- | :--- | :--- |
| `result.json` có cờ `cnn_unavailable` (error), `output/*_scan.json` không có `cnn_p` | Thiếu / hỏng `models/marker_cnn.pt` → máy chỉ dùng luật, sót thêm dấu nhạt | Lấy lại file từ git, hoặc `python -m scanner.tools.train_cnn --fold -1` |
| `Cannot find module '../generated/prisma/client'` | Chưa sinh Prisma Client (Prisma 7 không tự sinh sau migrate) | `npm run db:generate` (hoặc `npm install`) |
| `generated\prisma exists and is not empty but doesn't look like a generated Prisma Client` | `api/generated/prisma` chỉ còn sót một phần | Xóa `api/generated/prisma` rồi `npm run db:generate` |
| `npm install` lỗi ở bước `postinstall` (thiếu `DATABASE_URL`) | Chưa có `api/.env` | Tạo `.env` (mục 3.2 bước 1) rồi `npm install` lại |
| `permission denied to create database` khi migrate | User `thesis` thiếu quyền `CREATEDB` | `ALTER USER thesis CREATEDB;` |
| `docker compose up` báo cổng 5432 / 4000 đã được dùng | PostgreSQL cài trên Windows hoặc `npm run dev` của `api/` đang chạy | `Stop-Service postgresql-x64-18` (PowerShell admin), tắt `npm run dev` |
| `docker compose` báo không kết nối được `dockerDesktopLinuxEngine` | Chưa mở Docker Desktop | Mở Docker Desktop, đợi chạy xong rồi thử lại |
| Bản nộp `FAILED` | Python / đường dẫn / PDF hỏng | Xem cột `scan_error` trong bảng `submissions` |
| Quên mật khẩu `postgres` | | Tạm đổi `scram-sha-256` → `trust` trong `C:\Program Files\PostgreSQL\18\data\pg_hba.conf` (dòng `127.0.0.1` và `::1`), `Restart-Service postgresql-x64-18` (PowerShell admin), `ALTER USER postgres WITH PASSWORD '...'`, rồi **đổi lại** `scram-sha-256` |
| Lỗi tiếng Việt khi in | Thiếu UTF-8 | `export PYTHONIOENCODING=utf-8` |
| `node_modules` vẫn hiện màu xanh trong VS Code | VS Code chưa cập nhật, hoặc đã `git add` trước | `git check-ignore -v api/node_modules`; nếu đã add: `git rm -r --cached api/node_modules` |

---

## 7. Tài liệu liên quan

- `docs/REPORT.md` – báo cáo tiến độ: kết quả bản đầu và bản mới nhất, phương pháp, hạn chế, bảng thông số (chỉ có ở máy, không commit).
- `docs/task.md` – lộ trình và danh sách việc theo giai đoạn (chỉ có ở máy, không commit).
- `docs/AGENT.md` – quy chuẩn kỹ thuật bắt buộc khi sửa code nhận diện (chỉ có ở máy, không commit).
