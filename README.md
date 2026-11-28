# 🏥 HMS — Enterprise Hospital Management System

A comprehensive, production-grade Hospital Management System covering clinical workflows, surgical coordination, diagnostic laboratories, radiology imaging, pharmacy management, inpatient & outpatient care, billing, human resources, and multi-role hospital administration.

**12 Portals & Clinical Workflow Suites** built with a modern MERN stack architecture.

---

## 🚀 Tech Stack

| Layer | Technology | Key Capabilities |
|-------|------------|------------------|
| **Frontend** | React 19, Vite 8, React Router 7 | Fast HMR, SPA client-side routing, tree-shaking, production minification |
| **Icons & UI** | Lucide React | Unified healthcare design system, standardized light mode, full-width responsive layouts |
| **Backend** | Node.js, Express 5 | RESTful APIs, JWT authentication, granular RBAC, CORS security, audit logging |
| **Database** | MongoDB, Mongoose 9 | Relational population, schema validations, indexed collections, transaction safety |
| **Security** | bcryptjs, jsonwebtoken, CORS | Role-based authorization, rate-limiting ready, password hashing, session revocation |

---

## 🏛️ Comprehensive Role & Portal Architecture

| Portal / Role | Key Features & Modules |
|---------------|------------------------|
| **Super Admin** | Multi-hospital directory, system configurations, canonical permissions synchronization, global audit logs, operational statistics |
| **Hospital Admin** | Hospital profiles, branch settings, clinical departments, staff directory & provisioning, administrative reports, leave approvals, notifications |
| **Doctor** | Appointments, clinical consultations, e-Prescriptions, clinical investigations, patient medical records, queue management, clinical follow-ups, duty schedule |
| **Nursing Care Station** | Ward inpatients, vital signs monitoring & early warning alerts, eMAR medication administration, doctor order execution, care tasks checklist, emergency alerts, SBAR shift handover |
| **Pharmacy Management** | Medicine catalog, batch & expiry monitoring, dispensing queue, prescription fulfillment, sales billing & receipts, stock adjustments, purchase orders, supplier management |
| **Laboratory Diagnostics** | Specimen collection & accessioning, sample tracking, test processing queue, result entry & validation, critical/panic value alerts, test catalog, lab reports |
| **Radiology & Imaging** | Modality scheduling (X-Ray, CT, MRI, Ultrasound), study acquisition tracking, DICOM image viewing, report authoring & radiologist sign-off, urgent findings escalation, radiology billing |
| **Operation Theatre (OT)** | Live surgical suites tracking, surgery scheduling & conflict prevention, OT room turnover & cleaning, surgical teams coordination, Post-Op PACU recovery management |
| **Reception & Front Desk** | Patient registration & directory, OPD registration, appointments booking, check-in/check-out workstation, queue token dispenser, inpatient bed admission |
| **Billing & Cashier** | Multi-service invoice generation, payment collection (Cash, Card, UPI, Insurance), refund approvals & processing, daily collection ledger, financial KPIs |
| **Human Resources (HR)** | Staff directory & employment profiles, attendance tracking, shift rosters, leave requests & balance tracking, monthly payroll calculation & payslips, HR reports |
| **Patient Portal** | Profile management, appointment booking, medical history, lab/imaging report access, billing summary, prescription downloads |

---

## 📁 Repository Structure

```
hms/
├── client/                     # Frontend Single Page Application (SPA)
│   ├── public/                 # Static assets & SPA routing fallback (_redirects)
│   ├── src/
│   │   ├── components/         # Shared design system components (Button, Input, Modal, KpiCard, PageHeader)
│   │   ├── context/            # React AuthContext, ThemeContext
│   │   ├── layouts/            # DashboardLayout, AuthLayout
│   │   ├── pages/              # Portal views (admin, doctor, nurse, pharmacy, lab, radiology, ot, hr, billing, reception)
│   │   ├── routes/             # RoleRoute, AppRoutes (RBAC Route Guards)
│   │   └── services/           # Axios API services with JWT auto-refresh
│   ├── vite.config.js          # Vite build and proxy configuration
│   └── package.json            # Frontend dependencies & scripts
│
├── server/                     # Backend API Server
│   ├── server.js               # Entry point & cluster initialization
│   ├── src/
│   │   ├── app.js              # Express app, middleware, CORS, unified static serving
│   │   ├── config/             # Database connection, environment variables, CORS options
│   │   ├── controllers/        # Enterprise route controllers
│   │   ├── middleware/         # authMiddleware, roleAuthorization, errorHandler
│   │   ├── models/             # Mongoose schemas (50+ clinical & operational models)
│   │   ├── routes/             # Modular API routes (/api/v1/*)
│   │   ├── services/           # Healthcare business logic services
│   │   └── utils/              # ApiError, ApiResponse, logger
│   └── package.json            # Server dependencies & scripts
│
├── .env.example                # Root environment template
├── vercel.json                 # Vercel deployment configuration
├── package.json                # Monorepo root workspace scripts
└── README.md                   # Project documentation
```

---

## 🛠️ Quick Start & Local Setup

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **MongoDB**: Local community server (v6+) or MongoDB Atlas cluster
- **npm**: v9.0.0 or higher

### 1. Installation
Clone the repository and install all dependencies:

```bash
git clone https://github.com/yogitharao08/hms.git
cd hms
npm run install:all
```

### 2. Environment Configuration
Copy `.env.example` templates to `.env`:

```bash
# Server configuration
cp server/.env.example server/.env

# Client configuration (optional for custom API endpoint)
cp client/.env.example client/.env.local
```

Configure your MongoDB URI and secure JWT secrets in `server/.env`.

### 3. Run Development Servers
Start both backend and frontend concurrently:

```bash
# Terminal 1 - Backend Server (Port 5000)
npm run server

# Terminal 2 - Frontend Client (Port 5173)
npm run client
```

Access the application in your browser at `http://localhost:5173`.

---

## 🧪 Automated Testing & Verification Suite

The repository contains an exhaustive automated test suite with **over 110 verification scripts** covering every clinical and operational module:

```bash
# Run Authentication & Security E2E Verification
npm test

# Run Operation Theatre (OT) Verification
npm run test:ot

# Run Billing & Cashier E2E Verification
npm run test:billing

# Run Human Resources (HR) Verification
npm run test:hr

# Run Laboratory Diagnostics Verification
npm run test:lab

# Run Nursing Station Verification
npm run test:nurse

# Run Pharmacy Management Verification
npm run test:pharmacy

# Run Radiology & Imaging Verification
npm run test:radiology
```

---

## 🚢 Production Build & Hosting Readiness

### 1. Build the Frontend
```bash
npm run build
```
This compiles and minifies the React 19 application into `client/dist`.

### 2. Unified Full-Stack Hosting (VPS / Container / PaaS)
The Express server (`server/src/app.js`) is configured to serve the production build from `client/dist` on `/*` and API routes on `/api/v1/*` when co-located:

```bash
# Run production server
NODE_ENV=production npm start
```

### 3. Decoupled Static Hosting (Vercel / Netlify / Cloudflare Pages)
- **Netlify / Cloudflare**: `client/public/_redirects` is pre-configured (`/* /index.html 200`) for seamless client-side SPA routing.
- **Vercel**: `vercel.json` provides rewrite rules routing non-static requests to `index.html`.
- Set `VITE_API_URL` in your hosting provider's environment variables pointing to your deployed backend API URL (e.g. `https://api.yourhospital.org/api/v1`).

---

## 🔒 Security & Compliance Standards

- **Zero Hardcoded Secrets**: All keys, database URIs, and credentials are strictly injected via environment variables.
- **Protected Environment Files**: Root, client, and server `.gitignore` files safeguard all `.env` variants from accidental commits.
- **Role-Based Access Control (RBAC)**: Enforced both on the backend (`verifyRole` middleware) and frontend (`RoleRoute` guards).
- **Audit Trails**: Critical clinical and financial actions (refunds, surgery booking, sample accessioning, medication administration) automatically record immutable audit events with actor ID, IP address, and timestamp.

---

## 📄 License

ISC License. Built for enterprise healthcare facilities and hospital management systems.
