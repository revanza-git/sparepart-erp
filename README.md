# PartFlow ERP

PartFlow ERP is a modern inventory, procurement, and finance workflow platform designed to streamline purchasing, warehousing, deliveries, and accounting operations.

**Made by [Revanza](https://revanza.vercel.app)**

## Highlights
- End-to-end procurement flow: requisition → purchase order → delivery → invoicing → payments
- Inventory visibility with reservations, adjustments, and transaction logs
- Finance tracking with chart of accounts, journal entries, and cashflow
- Role-based access control and secure JWT authentication
- Docker-ready development environment

## Preview

![Dashboard Overview](public/preview/1.png)
![Inventory Management](public/preview/2.png)
![Procurement & Finance](public/preview/3.png)

## Tech Stack

| Layer | Tech |
| --- | --- |
| Frontend | React, TypeScript, Vite, TanStack Query, Tailwind CSS |
| Backend | NestJS, Prisma, PostgreSQL |
| Auth | JWT, bcrypt |
| DevOps | Docker, Docker Compose, Nginx |

## System Architecture

```mermaid
flowchart LR
    UI[React Frontend] -->|REST API| API[NestJS API]
    API --> DB[(PostgreSQL)]
    API --> Prisma[Prisma ORM]
    subgraph Modules
        Items
        Customers
        Suppliers
        Warehouses
        PurchaseOrders
        DeliveryOrders
        Invoices
        Payments
        Reports
    end
    API --> Modules
```

## Core Modules

```mermaid
mindmap
  root((PartFlow ERP))
    Inventory
      Items
      Warehouses
      Stock Adjustments
      Reservations
    Procurement
      Purchase Orders
      Goods Receipts
      Delivery Orders
    Finance
      Chart of Accounts
      Invoices
      Payments
      Cashflow
    Master Data
      Customers
      Suppliers
      Tax Codes
      Users
```

## Business Flow (End-to-End)

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant API
    participant DB
    User->>Frontend: Create Purchase Order
    Frontend->>API: POST /purchase-orders
    API->>DB: Save PO
    User->>Frontend: Process Delivery
    Frontend->>API: POST /delivery-orders/:id/process
    API->>DB: Inventory Tx + Journal Entry + Status Updates
    User->>Frontend: Generate Invoice
    Frontend->>API: POST /invoices
    API->>DB: Persist Invoice + Payment
```

## Architecture Map

```
├── apps/
│   └── api/                 # NestJS Backend API
│       ├── src/
│       │   ├── auth/        # Authentication module (JWT, guards, strategies)
│       │   ├── prisma/      # Prisma service
│       │   ├── items/       # Items CRUD module
│       │   ├── customers/   # Customers CRUD module
│       │   ├── suppliers/   # Suppliers CRUD module
│       │   ├── warehouses/  # Warehouses CRUD module
│       │   ├── purchase-orders/   # Purchase Orders module
│       │   └── delivery-orders/   # Delivery Orders module (with processDelivery)
│       └── prisma/
│           └── schema.prisma
├── src/                     # React Frontend
│   ├── components/
│   ├── hooks/               # TanStack Query hooks (useItems, usePurchaseOrders, etc.)
│   ├── lib/
│   │   └── api.ts           # Axios API client
│   └── pages/
└── docker/
    └── db/
        └── init/            # PostgreSQL init scripts
```

## Getting Started

### Prerequisites
- Node.js 20+
- Docker & Docker Compose
- npm or bun

### Development Setup

#### 1. Start the Database
```bash
docker-compose -f docker-compose.dev.yml up db -d
```

#### 2. Setup Backend API
```bash
cd apps/api
npm install
cp .env.example .env  # Configure your .env if needed
npx prisma db pull    # Introspect the database schema
npx prisma generate   # Generate Prisma client
npm run start:dev     # Start NestJS in development mode
```

The API will be available at `http://localhost:3001`

#### 3. Setup Frontend
```bash
# From project root
npm install
npm run dev
```

The frontend will be available at `http://localhost:5173`

### Full Docker Development
```bash
docker-compose -f docker-compose.dev.yml up --build
```

This starts:
- PostgreSQL on port 5432
- NestJS API on port 3001
- Vite dev server on port 5173

If the web container exits due to Rollup native deps, rebuild after clearing volumes:
```bash
docker-compose -f docker-compose.dev.yml down -v
```

Then re-run the command above.

### Production Docker
```bash
docker-compose -f docker-compose.prod.yml up --build
```

This starts:
- PostgreSQL on port 5432
- NestJS API on port 3001
- Nginx serving the frontend on port 8080

Open `http://localhost:8080` in the browser.

## API Endpoints (Summary)

### Authentication
- `POST /api/auth/login` - Login with email/password
- `POST /api/auth/register` - Register new user
- `GET /api/auth/me` - Get current user profile

### Items
- `GET /api/items` - List all items
- `GET /api/items/:id` - Get item by ID
- `POST /api/items` - Create item
- `PUT /api/items/:id` - Update item
- `DELETE /api/items/:id` - Delete item

### Purchase Orders
- `GET /api/purchase-orders` - List all POs
- `GET /api/purchase-orders/:id` - Get PO by ID
- `POST /api/purchase-orders` - Create PO with lines
- `PUT /api/purchase-orders/:id` - Update PO
- `PUT /api/purchase-orders/:id/status` - Update PO status
- `POST /api/purchase-orders/:id/reserve` - Reserve stock for PO
- `DELETE /api/purchase-orders/:id` - Soft delete PO

### Delivery Orders
- `GET /api/delivery-orders` - List all DOs
- `GET /api/delivery-orders/:id` - Get DO by ID
- `POST /api/delivery-orders` - Create DO
- `PUT /api/delivery-orders/:id` - Update DO
- `POST /api/delivery-orders/:id/process` - **Process delivery** (stock out, journal entries, status updates)
- `DELETE /api/delivery-orders/:id` - Delete DO

### Other Endpoints
- `/api/customers` - Customer CRUD
- `/api/suppliers` - Supplier CRUD
- `/api/warehouses` - Warehouse CRUD
- `/api/invoices` - Invoice CRUD
- `/api/payments` - Payment CRUD
- `/api/reservations` - Stock reservations
- `/api/reports` - Reports and PDF export

## Environment Variables

### Backend (apps/api/.env)
```env
DATABASE_URL=postgresql://partflow:partflow@localhost:5432/partflow?schema=public
JWT_ACCESS_SECRET=your-access-secret
JWT_REFRESH_SECRET=your-refresh-secret
CORS_ORIGINS=http://localhost:5173,http://localhost:8080
```

### Frontend (.env.local)
```env
VITE_API_URL=http://localhost:3001/api
```

## User Roles
- `admin` - Full access
- `procurement` - Can create/manage POs and DOs
- `warehouse` - Can process deliveries
- `finance` - Can manage invoices and payments
- `viewer` - Read-only access

## Business Logic: Process Delivery
When a delivery is processed via `POST /api/delivery-orders/:id/process`:
1. Creates inventory transactions (SHIP_PO with negative qty)
2. Releases stock reservations
3. Creates auto journal entry (DR: COGS, CR: Inventory)
4. Updates delivery order status to "delivered"
5. Updates purchase order status (partial_delivery or delivered)

## License
MIT
