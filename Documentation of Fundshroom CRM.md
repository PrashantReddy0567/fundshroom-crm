# PROJECT DOCUMENTATION: FUNDSHROOM CRM
**Full-Stack Mini ERP & CRM Operations Portal**

### 🌐 Live Deployment Links
*   **Live Web App (Frontend)**: [https://fundshroom-crm.vercel.app](https://fundshroom-crm.vercel.app)
*   **Live API Server (Backend)**: [https://fundshroom-backend.onrender.com](https://fundshroom-backend.onrender.com)
*   **API Health Status**: [https://fundshroom-backend.onrender.com/health](https://fundshroom-backend.onrender.com/health)

---

## 1. Executive Summary & Project Overview
Fundshroom CRM is a bespoke, full-stack Mini ERP and CRM operations portal engineered for wholesale and distribution businesses. In such operations, accuracy in inventory control, audit trails, and strict role-based access are critical to success. 

This portal acts as a central hub where:
*   **Sales teams** manage customer relations, log follow-ups, and generate transaction challans.
*   **Warehouse teams** track products, handle physical inventory check-ins, and inspect automatic stock movement logs.
*   **Accounts teams** review sales transactions, audit pricing, and execute cancellations to revert stock levels.
*   **Administrators** retain master permissions over all parameters.

The application leverages a decoupled monorepo structure with a React Vite client on the frontend and an Express Node.js API on the backend, communicating with a PostgreSQL database.

---

## 2. System Architecture & Technology Stack
The application employs a highly responsive, modern multi-tier architecture designed to be lightweight, performant, and secure.

```
                      ┌─────────────────────────┐
                      │   React + TypeScript    │  ◄── (Vite, Lucide icons, Responsive CSS)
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

### Technology Stack Details:
*   **Frontend**: 
    *   *React 18 & TypeScript*: For structured type-safe UI component trees.
    *   *Vite*: For fast development compile builds.
    *   *Vanilla CSS*: High contrast light SaaS styling using responsive design principles and variable CSS tokens.
*   **Backend**:
    *   *Node.js & Express*: High-performance asynchronous API framework.
    *   *TypeScript (`tsc`)*: Enforces static typing across models, routes, and database client layers.
    *   *node-postgres (`pg`)*: Manages low-latency connections to PostgreSQL using pool adapters.
*   **Database**:
    *   *PostgreSQL (Hosted on Neon.tech)*: Utilizes relational schema features, transactional rollbacks, enums, and row-level locks.
*   **Deployment**:
    *   *Vercel*: Hosts static frontend assets.
    *   *Render*: Hosts the containerized Node.js environment.
    *   *Neon*: Serverless cloud PostgreSQL hosting.

---

## 3. Database Schema Design & Seeding
The database contains 6 relational tables designed with cascades, check constraints, and custom enums.

### Entity Relationship & Tables
1.  **`users`**: Stores employee credentials, names, and access roles.
2.  **`customers`**: Holds CRM directory records, follow-up dates, and cumulative notes.
3.  **`products`**: Maintains the catalog, sku codes, unit pricing, location logs, and active stock counts.
4.  **`stock_movements`**: Logs every inventory transaction (`IN` or `OUT`) for audit compliance.
5.  **`challans`**: Tracks transactions, total items, statuses (`Draft`, `Confirmed`, `Cancelled`), and metadata.
6.  **`challan_items`**: Intersection table storing line-item snapshots (SKU, name, unit price at time of order).

### Schema SQL Script (`schema.sql`):
```sql
-- Role Enum
CREATE TYPE user_role AS ENUM ('ADMIN', 'SALES', 'WAREHOUSE', 'ACCOUNTS');

-- Customer Type Enum
CREATE TYPE customer_type AS ENUM ('Retail', 'Wholesale', 'Distributor');

-- Customer Status Enum
CREATE TYPE customer_status AS ENUM ('Lead', 'Active', 'Inactive');

-- Challan Status Enum
CREATE TYPE challan_status AS ENUM ('Draft', 'Confirmed', 'Cancelled');

-- Stock Movement Type Enum
CREATE TYPE movement_type AS ENUM ('IN', 'OUT');

-- Users Table
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role user_role NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Customers Table
CREATE TABLE customers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    mobile VARCHAR(20) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    business_name VARCHAR(255) NOT NULL,
    gst_number VARCHAR(15),
    type customer_type NOT NULL,
    address TEXT NOT NULL,
    status customer_status NOT NULL DEFAULT 'Lead',
    follow_up_date DATE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Products Table
CREATE TABLE products (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    sku VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(100) NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
    current_stock INT NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    min_stock_alert INT NOT NULL DEFAULT 10 CHECK (min_stock_alert >= 0),
    location VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Stock Movements Table (Audit Trail)
CREATE TABLE stock_movements (
    id SERIAL PRIMARY KEY,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    quantity INT NOT NULL CHECK (quantity > 0),
    type movement_type NOT NULL,
    reason TEXT NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Sales Challans Table
CREATE TABLE challans (
    id SERIAL PRIMARY KEY,
    challan_number VARCHAR(50) UNIQUE NOT NULL,
    customer_id INT REFERENCES customers(id) ON DELETE RESTRICT,
    total_quantity INT NOT NULL DEFAULT 0,
    status challan_status NOT NULL DEFAULT 'Draft',
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Challan Line Items (Pricing and details snapshotted at time of transaction)
CREATE TABLE challan_items (
    id SERIAL PRIMARY KEY,
    challan_id INT REFERENCES challans(id) ON DELETE CASCADE,
    product_id INT REFERENCES products(id) ON DELETE SET NULL,
    product_name VARCHAR(255) NOT NULL,
    sku VARCHAR(100) NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0)
);
```

---

## 4. Authentication & Security Permissions Matrix
The system implements strict Role-Based Access Control (RBAC) validated via standard JWT middleware. 

### Core RBAC Matrix:
*   **Admin**: Total system control. Has rights to create/edit customers, products, stock adjustments, and generate/confirm/cancel challans.
*   **Sales**: CRM lead directory CRUD rights. Can log client notes. Can build challans and mark them as `Draft` or `Confirmed`. Cannot edit products or adjust general inventory levels.
*   **Warehouse**: Catalog maintenance (CRUD products) and log movements (`IN` or `OUT` logs). Cannot view CRM folders, edit customer records, or read sales challans.
*   **Accounts**: Financial audit review. Has read-only permissions across CRM directory, products, and movements. Can cancel confirmed challans to reverse stock and refund items.

### Pre-seeded Demo Credentials:
| Employee Role | Email Address | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@test.com` | `Admin@123` |
| **Sales** | `sales@test.com` | `Sales@123` |
| **Warehouse** | `warehouse@test.com` | `Warehouse@123` |
| **Accounts** | `accounts@test.com` | `Accounts@123` |

---

## 5. REST API Documentation & Design
All backend endpoints expect and return JSON. Authenticated requests require the header: `Authorization: Bearer <JWT_TOKEN>`.

### Key API Routes:
1.  **Auth Route**:
    *   `POST /api/auth/login` - Authenticates credentials and returns a signed JWT.
    *   `GET /api/auth/me` - Resolves logged-in session user profile.
2.  **Customer Route**:
    *   `GET /api/customers` - Paginated customer leads database. Supports name search and type filters.
    *   `POST /api/customers` - Adds a customer lead record.
    *   `PUT /api/customers/:id` - Updates customer coordinates.
    *   `POST /api/customers/:id/notes` - Timeline timeline note logger. Prepends the username and timestamps.
3.  **Product Route**:
    *   `GET /api/products` - Returns catalog listings, alert tags, and stocks.
    *   `POST /api/products` - Adds catalog listings (Warehouse/Admin only).
    *   `PUT /api/products/:id` - Edits names, categories, and unit price (excludes direct stock edits).
4.  **Inventory Route**:
    *   `GET /api/inventory/movements` - Returns audit trail history.
    *   `POST /api/inventory/movements` - Log stock entries (e.g. Purchase order check-ins).
5.  **Challan Route**:
    *   `GET /api/challans` - Paginated transaction logs.
    *   `POST /api/challans` - Commits a draft or confirmed challan.
    *   `POST /api/challans/:id/confirm` - Confirms a draft challan. Triggers SQL transaction stock deduction.
    *   `POST /api/challans/:id/cancel` - Cancels transaction, restores product counts, logs compensating `IN` movements.

---

## 6. Critical Business Logic Implementation
To prove this portal is production-ready, several robust backend patterns were engineered:

### Concurrency Protection (Row Locking):
During Challan confirmation, a Postgres transaction is opened, and row-level locks are acquired using `SELECT ... FOR UPDATE` on the products table. This prevents race conditions where multiple sales members might attempt to confirm overlapping stock allocations simultaneously.

### Stock Negative Protection:
Stock quantities are database-constrained (`CHECK (current_stock >= 0)`). If any API transaction attempts to decrease stock below 0, the database throws an exception, rolling back the entire query and returning a structured `400 Bad Request` validation error.

### Transaction Snapshotting:
Product prices are volatile. To protect financial audit records, when a Challan is generated, product details (`sku`, `name`, `price`) are copied into the `challan_items` table. Future updates to the master products pricing do not modify previously compiled challans.

---

## 7. Deployment Configuration
The application is fully hosted online on free-tier platforms:
*   **Database (Neon)**: Hosted on Neon serverless PostgreSQL, utilizing SSL overrides (`sslmode=require`).
*   **Backend (Render)**: Hosted as a Node.js web service. Build command triggers TypeScript compilation (`tsc`) using development dependencies `--include=dev` flags.
*   **Frontend (Vercel)**: Hosted as static built Vite pages, configured with reverse proxy rewrites (`vercel.json`) to direct all `/api` routes straight to Render, preventing CORS blocks.

---

## 8. Setup & Development Environment Execution

### Running Locally:
1.  Install dependencies:
    ```bash
    npm install
    npm run install:all
    ```
2.  Configure `.env` files in `backend/` and `frontend/`:
    *   `DATABASE_URL` = *Your PostgreSQL connection string*
    *   `JWT_SECRET` = *A secret signature key*
3.  Initialize the database:
    ```bash
    npm run seed --prefix backend
    ```
4.  Start local development servers:
    ```bash
    npm run dev
    ```

### Docker Deployment:
Run the multi-container environment instantly:
```bash
docker-compose up --build
```
*   **UI Client Port**: `80` (accessible at `http://localhost`)
*   **API backend Port**: `5000` (accessible at `http://localhost:5000`)
*   **Postgres DB Port**: `5432`
