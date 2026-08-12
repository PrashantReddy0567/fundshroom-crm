# Fundshroom CRM - Mini ERP + CRM Operations Portal

A complete, role-based, production-ready Mini ERP + CRM operations portal designed for wholesale and distribution companies. This system manages customers, products, live inventory levels, stock logs, and sales challans, ensuring strict control over inventory transactions and user role privileges.

### 🌐 Live Deployment Links
*   **Live Web App (Frontend)**: [https://fundshroom-crm.vercel.app](https://fundshroom-crm.vercel.app)
*   **Live API Server (Backend)**: [https://fundshroom-backend.onrender.com](https://fundshroom-backend.onrender.com)
*   **API Health Status**: [https://fundshroom-backend.onrender.com/health](https://fundshroom-backend.onrender.com/health)

---

## 🏗️ Architecture & Technology Stack

The application uses a decoupled monorepo architecture:

```
                  ┌─────────────────────────┐
                  │   React + TypeScript    │  ◄── (Vite, Lucide icons, Responsive layout)
                  │      Frontend UI        │
                  └────────────┬────────────┘
                               │
                               │ REST API (JSON / Bearer JWT)
                               ▼
                  ┌─────────────────────────┐
                  │    Express + Node.js    │  ◄── (TypeScript compiler, JWT validation,
                  │     Backend Server      │       Express-CORS routing)
                  └────────────┬────────────┘
                               │
                               │ SQL Queries (node-postgres Connection Pool)
                               ▼
                  ┌─────────────────────────┐
                  │       PostgreSQL        │  ◄── (Transactional locks, Constraint checks,
                  │        Database         │       Enums, Snapshot relations)
                  └─────────────────────────┘
```

### Stack Components:
1. **Frontend**: React, TypeScript, Vite, Vanilla CSS (dynamic variable structure, responsive layouts), Lucide React.
2. **Backend**: Node.js, Express.js, TypeScript, jsonwebtoken, bcryptjs, pg (Connection Pooling & transaction control).
3. **Database**: PostgreSQL (Enums, Constraints, Cascades, Row-level locking).

---

## 🔒 Module 1: Authentication & Role-Based Permissions

Authentication uses secure JWT (JSON Web Tokens) with passwords hashed on the backend using `bcryptjs`. Four distinct roles are enforced via custom Express middleware:

| Role | Customers CRM | Products Directory | Stock Movement Logs | Sales Challans |
|:---|:---|:---|:---|:---|
| **Admin** | Read, Create, Edit | Read, Create, Edit | Read, Create | Read, Create, Edit (Draft), Confirm, Cancel |
| **Sales** | Read, Create, Edit | Read | None | Read, Create, Edit (Draft), Confirm |
| **Warehouse**| None | Read, Create, Edit | Read, Create (IN/OUT) | None |
| **Accounts** | Read | Read | Read | Read, Cancel |

### 🔑 Test Credentials (Pre-seeded)

Use these credentials to sign in and experience the role restriction system. In the login screen, you can also use the **Quick Demo Login buttons** to auto-populate these values:

*   **ADMIN USER**
    *   **Email**: `admin@test.com`
    *   **Password**: `Admin@123`
*   **SALES USER**
    *   **Email**: `sales@test.com`
    *   **Password**: `Sales@123`
*   **WAREHOUSE USER**
    *   **Email**: `warehouse@test.com`
    *   **Password**: `Warehouse@123`
*   **ACCOUNTS USER**
    *   **Email**: `accounts@test.com`
    *   **Password**: `Accounts@123`

---

## 📋 Features & Workflows

### 1. Customer CRM
*   **Attributes**: Customer Name, Business Name, Mobile, Email, GST Number, Customer Type (Retail, Wholesale, Distributor), Address, Status (Lead, Active, Inactive), Next Follow-Up Date, Conversation notes.
*   **Follow-Up Timeline Logs**: Allows Sales or Admins to append log notes. Each note automatically captures the user's name and a timestamp, prepending it to the notes log.
*   **Search & Filtering**: Real-time customer search by name/business and filtering by type and status.

### 2. Products & Stock Movements
*   **Attributes**: Product Name, SKU (unique), Category, Unit Price, Current Stock, Minimum Stock Alert Qty, Warehouse Location.
*   **Inventory Security**: Stock counts cannot be updated directly via product details (PUT). Adjustments must go through the **Stock Movement Logs** workflow to create an audit trail.
*   **Stock Movement Logs**: Tracks quantity changed, direction (`IN` / `OUT`), reason, author, and timestamp.
*   **Insufficient Stock Prevention**: Deducting stock manually (`OUT` movement) will fail with a `400 Bad Request` if it causes stock to go negative.

### 3. Sales Challans Workflow
*   **Challan Numbering**: Automatically generates unique, sequential numbers (`CH-000001`, `CH-000002`) using Postgres transaction locking to prevent race conditions.
*   **Line Item Snapshots**: When a Challan is generated, it copies product attributes (`product_name`, `sku`, `unit_price`) into the line items table. If product pricing or names change later, older challans remain accurate to the time of transaction.
*   **Draft vs. Confirmed status**:
    *   Creating a **Draft** challan reserves no stock.
    *   Confirming a Draft challan (or creating a **Confirmed** challan directly) checks product stock availability in a SQL transaction (`FOR UPDATE` row lock). If available, it decrements the inventory level and writes a stock movement log.
    *   If stock is insufficient, the transaction rolls back, throwing a clear API validation error.
    *   **Cancelling** a confirmed challan restores the inventory items and writes compensating `IN` stock logs.

---

## ⚙️ Environment Variables Config

Create a `.env` file in the `backend/` directory (refer to [`.env.example`](file:///d:/SoHub/backend/.env.example)):

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=super_secret_erp_token_key_9876543210
DATABASE_URL=postgresql://<username>:<password>@<host>:<port>/<dbname>
```

> [!NOTE]
> If using a hosted PostgreSQL server (like Neon.tech or Supabase), the database pool automatically configures SSL.

---

## 🚀 Local Setup & Installation

### Prerequisite
Ensure **Node.js** (v18+) is installed.

### Step 1: Clone and install dependencies
Initialize dependencies for both folders by running this single command in the repository root:
```bash
npm run install:all
```
This runs `npm install` inside both `backend/` and `frontend/` folders.

### Step 2: Initialize & Seed Database
Provide your PostgreSQL connection string in `backend/.env`. Then run:
```bash
npm run seed --prefix backend
```
This script reads [`schema.sql`](file:///d:/SoHub/backend/src/schema.sql), drops/creates tables, and seeds default users, items, and movements.

### Step 3: Run Development Servers
Start both servers concurrently from the root directory:
```bash
npm run dev
```
*   **Backend server**: runs on [http://localhost:5000](http://localhost:5000)
*   **Frontend client**: runs on [http://localhost:5173](http://localhost:5173) (Vite server)

---

## 📂 Project Structure

```
├── .github/
│   └── workflows/
│       └── deploy.yml           # CI build automation workflow
├── backend/
│   ├── src/
│   │   ├── middleware/
│   │   │   └── auth.ts          # Auth & Role restriction middleware
│   │   ├── routes/
│   │   │   ├── auth.ts          # Login & session profile route
│   │   │   ├── customers.ts     # Customer CRM CRUD + note append
│   │   │   ├── products.ts      # Product catalog, stock locking
│   │   │   ├── inventory.ts     # Stock adjustment and audit trail
│   │   │   └── challans.ts      # Transactional Challan workflow
│   │   ├── db.ts                # Connection pool & Transaction helper
│   │   ├── schema.sql           # Database Table structures
│   │   ├── seed.ts              # Seeding script
│   │   └── index.ts             # Express core entrypoint
│   ├── Dockerfile               # Multistage Node deployment build
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Portal components, PDF export logic
│   │   ├── index.css            # Light theme SaaS CSS variables & layout
│   │   └── main.tsx
│   ├── Dockerfile               # Static Nginx server build
│   ├── nginx.conf               # Nginx reverse proxy configuration
│   ├── package.json
│   └── vite.config.ts           # Configured with server API proxying
├── Postman/
│   └── Fundsroom_ERP_API.postman_collection.json # API Documentation
├── docker-compose.yml           # Runs Postgres, Backend, and Frontend Nginx proxy
├── .gitignore
├── package.json                 # Monorepo task manager script
└── README.md
```

---

## 🌟 Bonus Features Implemented

### 1. 🖨️ Export Invoice as PDF (Bonus #3)
Confirmed Challans can be exported as clean, commercial-format invoices. Inside the Challan detail modal, clicking **Download Invoice PDF** opens a formatted invoice template and triggers the browser's print/PDF download manager automatically.

### 2. 🐳 Multi-Container Docker Setup (Bonus #1)
You can spin up the entire stack (PostgreSQL database, Node backend, and Nginx frontend) with a single command. The Nginx container serves React build assets on port `80` and proxies `/api` requests seamlessly.

**Run via Docker Compose:**
```bash
docker-compose up --build
```
*   **Web App**: [http://localhost](http://localhost) (port 80)
*   **Backend Server**: [http://localhost:5000](http://localhost:5000)

### 3. 🔄 GitHub Actions CI/CD Pipeline (Bonus #2)
A Continuous Integration workflow is configured in [`.github/workflows/deploy.yml`](file:///d:/SoHub/.github/workflows/deploy.yml). Pushing to `main` or submitting a pull request triggers automatic monorepo compilation checks to ensure code stability.

---

## 📌 Assumptions & Limitations

1.  **Unique Emails**: Every customer must have a unique email address across the CRM.
2.  **No Direct Stock Edit**: Product stock levels cannot be modified via standard product PUT request; they must be altered via the inventory movements router, creating an immutable audit trail.
3.  **Draft Edits**: Challans are only editable when in `Draft` status. Once a Challan is `Confirmed`, its items cannot be updated (it must be cancelled to revert stock and a new challan issued).
4.  **Postgres Row Locks**: Using `SELECT ... FOR UPDATE` row locks ensures concurrency control in environments with multiple active sales personnel.

