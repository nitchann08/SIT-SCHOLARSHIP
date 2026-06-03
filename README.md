# SIT Scholarship Management System
# ระบบจัดการและสมัครทุนการศึกษา คณะเทคโนโลยีสารสนเทศ (SIT) มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าธนบุรี (KMUTT)

---

## ภาพรวมโปรเจกต์

ระบบจัดการทุนการศึกษาสำหรับนักศึกษา SIT KMUTT รองรับ 3 บทบาท:
- **Student** — สมัครทุน ติดตามใบสมัคร ดูคุณสมบัติ
- **Committee** — ตรวจสอบและพิจารณาใบสมัคร
- **Admin** — จัดการทุน ผู้ใช้ และดูสถิติ

ฟีเจอร์เด่น: AI แนะนำทุน (Gemini), อัปโหลด PDF, ระบบอนุมัติ 4 สถานะ

---

## โครงสร้างไฟล์ทั้งหมด

```
SIT-SCHOLARSHIP/
├── CLAUDE.md                      # คู่มือสำหรับ Claude Code
├── README.md                      # เอกสารนี้
├── requirement.md                 # ข้อกำหนดโปรเจกต์
├── .gitignore                     # ไฟล์ที่ Git จะเพิกเฉย
│
├── backend/                       # Express.js API Server (Port 3002)
│   ├── server.js                  # Entry point — CORS, middleware, route mounting, migration runner
│   ├── migrate.js                 # เพิ่มคอลัมน์ใหม่ให้ตารางเดิม (รันอัตโนมัติเมื่อ start)
│   ├── seed.js                    # เพิ่มข้อมูลทดสอบ: admin, committee 3 คน, student 5 คน, ทุน 18 รายการ
│   ├── migrate.js                 # เพิ่มคอลัมน์ใหม่ให้ตารางเดิม (รันอัตโนมัติเมื่อ start)
│   ├── package.json
│   ├── .env                       # ตั้งค่า environment (database, JWT, Gemini API key)
│   ├── .env.example               # ตัวอย่าง .env
│   ├── .env                       # ตั้งค่า environment (database, JWT, Gemini API key)
│   ├── .env.example               # ตัวอย่าง .env
│   │
│   ├── config/
│   │   └── db.js                  # MySQL connection pool (mysql2/promise) อ่านค่าจาก .env
│   │
│   ├── middleware/
│   │   ├── auth.js                # authenticateToken (ตรวจ JWT) + authorizeRoles (จำกัดบทบาท)
│   │   ├── upload.js              # Multer — รับเฉพาะ PDF, ขนาดสูงสุด 10MB, เก็บไฟล์ใน uploads/
│   │   └── validate.js            # express-validator schemas สำหรับ register, login, scholarship, application
│   │
│   ├── routes/
│   │   ├── auth.js                # POST /register, /login | GET /me | PUT /profile | /verify-email
│   │   ├── users.js               # GET /, /stats/dashboard, /lookup | PUT /:id/role | DELETE /:id
│   │   ├── scholarships.js        # GET / (list+filter) | GET /:id | GET /:id/stats | GET /:id/applicants | POST PUT DELETE
│   │   ├── applications.js       # POST /upload, / | GET /my, / | PUT /:id | DELETE /:id | PATCH /:id/review
│   │   ├── recommendations.js     # GET / — AI แนะนำทุนผ่าน Gemini API โดยส่งเฉพาะ GPA, ชั้นปี, สาขา
│   │   └── analysis.js           # GET /stats — สถิติการอนุมัติ/ปฏิเสธสำหรับ committee
│   │
│   ├── utils/
│   │   ├── documents.js           # parseRequiredDocumentLabels() — แปลง bullet-list text เป็น array
│   │   └── encodingFix.js         # fixThaiFilename() — แก้ชื่อไฟล์ภาษาไทยให้อ่านได้
│   │
│   └── uploads/applications/     # เก็บไฟล์ PDF ที่อัปโหลด (git-ignored)
│
├── frontend/                      # React + Vite + Tailwind CSS (Port 5173)
│   ├── index.html                 # Entry HTML — โหลด Kanit font, ภาษาไทย
│   ├── package.json
│   ├── vite.config.js             # Vite config — proxy /api → http://localhost:3002
│   ├── tailwind.config.js         # กำหนดสี palette (navy/blue/gray) + Kanit font
│   ├── postcss.config.js          # PostCSS config สำหรับ Tailwind
│   │
│   └── src/
│       ├── main.jsx               # React root — ครอบด้วย AuthProvider + Toaster
│       ├── App.jsx                # Router — กำหนดเส้นทางทั้งหมด + ProtectedRoute
│       ├── index.css              # Tailwind directives + custom classes (.btn-primary, .card, .badge-*)
│       │
│       ├── api/
│       │   └── axios.js           # Axios instance — แนบ JWT Bearer token อัตโนมัติ + 401 จะ logout
│       │
│       ├── context/
│       │   └── AuthContext.jsx    # Global auth state — user object, token, login(), logout(), isAdmin/isStudent
│       │
│       ├── components/
│       │   ├── Navbar.jsx         # แถบนำทาง — แสดงลิงก์ตามบทบาท, user dropdown, mobile hamburger
│       │   ├── Footer.jsx         # ส่วนล่าง — ข้อมูลติดต่อ SIT KMUTT
│       │   ├── ScholarshipCard.jsx # การ์ดแสดงทุน — ชื่อ, ประเภท, สถานะ, จำนวนเอกสาร
│       │   ├── AIRecommendationsModal.jsx  # Modal แสดงทุนแนะนำจาก AI พร้อมคะแนน match
│       │   ├── ProtectedRoute.jsx # Route guard — ถ้ายังไม่ login ไป /login, ถ้าผิดบทบาทไป /
│       │   ├── SitLogo.jsx        # Component แสดงโลโก้ SIT
│       │   └── SitLogo.png        # ไฟล์โลโก้ SIT
│       │
│       ├── pages/
│       │   ├── Home.jsx           # หน้าแรก — hero, วิธีสมัคร 3 ขั้นตอน, ทุนเปิดรับ, ปุ่ม AI
│       │   ├── Login.jsx          # ฟอร์ม login — email/password, แสดง demo credentials
│       │   ├── Register.jsx       # ฟอร์มลงทะเบียน — ข้อมูลส่วนตัว, การศึกษา, บัญชี, PDPA consent
│       │   ├── Scholarships.jsx   # รายการทุนทั้งหมด — search, filter by type, ปุ่ม AI analyze
│       │   ├── ScholarshipDetail.jsx  # รายละเอียดทุน — เอกสาร, คุณสมบัติ, ประโยชน์, ปุ่มสมัคร
│       │   ├── Apply.jsx          # ฟอร์มสมัครทุน — จดหมาย, รายได้ครอบครัว, อัปโหลด PDF, preview
│       │   ├── MyApplications.jsx # ติดตามใบสมัครของตัวเอง — status badge, comment, ยกเลิก
│       │   ├── Profile.jsx        # โปรไฟล์ — ข้อมูลอ่านอย่างเดียว (ID, ชื่อ, GPA) + แก้ไขได้ (เบอร์, อีเมล)
│       │   ├── Qualifications.jsx  # ตารางสรุปคุณสมบัติทุน SIT ทั้งหมด
│       │   ├── AdminDashboard.jsx  # แดชบอร์ด admin — สถิติ 6 ช่อง + quick actions
│       │   ├── AdminScholarships.jsx  # CRUD ทุน — สร้าง/แก้/ลบ พร้อม modal form
│       │   ├── AdminApplications.jsx  # รายการใบสมัคร — filter tabs, approve/reject modal
│       │   ├── AdminUsers.jsx     # จัดการผู้ใช้ — ค้นหา, เปลี่ยน role, ลบ
│       │   ├── AdminGrouping.jsx  # ทุนจัดกลุ่มตามประเภท (sit-merit, kmutt-grant, ...)
│       │   ├── AdminApprovalHistory.jsx  # ประวัติอนุมัติ/ปฏิเสธ
│       │   └── CommitteeAnalysis.jsx  # หน้าวิเคราะห์ของกรรมการ — ดู applicant stats แต่ละทุน
│       │
│       └── utils/
│           └── documents.js       # parseRequiredDocumentLabels() — client-side version
│
└── database/
    └── schema.sql                  # SQL สร้างตาราง: users, scholarships, applications
```

---

## วิธีติดตั้งและรัน

### 1. ตั้งค่า Database

```sql
CREATE DATABASE st68x09db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Backend

```bash
cd backend
npm install
npm run seed    # เพิ่มข้อมูลทดสอบ
npm run dev     # รัน server (port 3002)
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev     # รัน dev server (port 5173)
```

---

## บัญชีทดสอบ

| บทบาท | อีเมล | รหัสผ่าน |
|-------|-------|----------|
| Admin | admin@sit.kmutt.ac.th | admin123 |
| Committee | committee1@sit.kmutt.ac.th | committee123 |
| Student | student1@sit.kmutt.ac.th | student123 |

---

## Tech Stack

| ส่วน | เทคโนโลยี |
|------|----------|
| Frontend | React 18, Vite, Tailwind CSS, React Router, Axios, React Icons, react-hot-toast |
| Backend | Node.js, Express, MySQL (mysql2), JWT (jsonwebtoken), bcryptjs, express-validator, multer |
| AI | Google Gemini API |
| Database | MySQL 8+ |

---

## API Endpoints

| Method | Endpoint | คำอธิบาย |
|--------|----------|----------|
| GET | /api/health | Health check |
| POST | /api/auth/register | ลงทะเบียนนักศึกษาใหม่ |
| POST | /api/auth/login | Login |
| GET | /api/auth/me | ดึงข้อมูล user ปัจจุบัน |
| GET | /api/scholarships | รายการทุน (filter: status, type, search) |
| GET | /api/scholarships/:id | รายละเอียดทุน |
| POST | /api/applications | สมัครทุน |
| GET | /api/applications/my | ใบสมัครของฉัน |
| PATCH | /api/applications/:id/review | Admin/Committee อนุมัติ/ปฏิเสธ |
| GET | /api/recommendations | AI แนะนำทุน (ต้อง login) |