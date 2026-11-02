# Project Direction — Discrete Manufacturing ERP

Governance version: 4.0.6-r3  
Project ID: `discrete-manufacturing-erp`  
Repository: `d:/MM`  
Status: STAGED adoption candidate (Mode: `MID_PROJECT_UNGOVERNED`)

---

## 1. Intent and Boundaries

The **Discrete Manufacturing ERP** is a multi-site enterprise cloud platform designed for forging and machining manufacturing operations. Its core objective is to deliver unified, auditable management of plant masters, multi-stage inventory control, production cutting and conversion processes, vendor lifecycle management, and maintenance workflows across geographically distributed plant sites.

### Key Outcomes:
- Strict multi-tenant site scoping (`site_id` tenant isolation) preventing cross-site data leakage.
- Race-safe, double-entry style stock ledger maintaining complete audit trails of all material movements.
- Atomic material transactions preventing inventory inflation or negative balances.
- Role-based operational permissions and signed session authentication.

### Non-Goals & Boundaries:
- Real-time IoT streaming from machine telemetry is out-of-scope for the web layer (handled by dedicated edge collectors).
- External SMS gateway integration for shop-floor OTP is currently stubbed.
- Production database deletion via web endpoints is strictly forbidden.

---

## 2. Delegated Source Map

| Source Path | Scope & Role | Ownership & Authority |
|---|---|---|
| [`AGENTS.md`](file:///d:/MM/AGENTS.md) | Database Indexing & Performance Rules | Global performance and index integrity constraint |
| [`MM_Development_Document.md`](file:///d:/MM/MM_Development_Document.md) | Masters Module Product Specification (v2.0) | Complete functional spec for Sites, Employees, Shifts, Machines |
| [`docs/INVENTORY_PHASE1.md`](file:///d:/MM/docs/INVENTORY_PHASE1.md) | Inventory Phase 1 Architecture | Stock ledger, adjustments, warehouse transfers, scrypt auth |
| [`docs/INVENTORY_PHASE2.md`](file:///d:/MM/docs/INVENTORY_PHASE2.md) | Inventory Phase 2 Architecture | Returns, conversions, cutting plans, reservations, reorder |
| [`prisma/schema.prisma`](file:///d:/MM/prisma/schema.prisma) | Data Model & Relational Schema | Single source of truth for MySQL database schema |
| [`tests/`](file:///d:/MM/tests/) | Automated Test Suite | 50 unit tests validating atomic stock movements, reservations, security |

---

## 3. Capability Contracts

### 3.1 Masters Module (`CAP-MASTERS`)
- **`CAP-MASTERS-SITES`**: Parent/child site hierarchy, global inheritance (`is_global`), timezone and multi-site configuration.
- **`CAP-MASTERS-EMPLOYEES`**: Department, role-based permission sets, employee shifts, rosters, and leave management.
- **`CAP-MASTERS-MACHINES`**: Recursive machine tree structure (`parentMachineId`, `level`, `path`), production parameters, and shift assignments.
- **`CAP-MASTERS-SHIFTS`**: Multi-shift operational calendars, break durations, overnight shifts, and plant holiday overrides.

### 3.2 Inventory & Stock Control Module (`CAP-INV`)
- **`CAP-INV-LIVE`**: Live inventory tracking per item, warehouse, and stage (`RM`, `WIP`, `FG`, `REJECTED`). Computes `currentStock`, `booked` (reservations), and `available` (`currentStock - booked`).
- **`CAP-INV-LEDGER`**: Immutable append-only audit ledger (`StockLedger`) capturing every quantity delta with balance-after and caller tracking.
- **`CAP-INV-TRANSFERS`**: Multi-line atomic warehouse-to-warehouse transfers (`StockTransfer`, `StockTransferLine`) with rollback on stock shortage.
- **`CAP-INV-ADJUSTMENTS`**: Reasoned manual corrections (`StockAdjustment`) supporting `SET` (target level) and `DELTA` (signed delta) modes with mandatory reason.
- **`CAP-INV-RESERVATIONS`**: Stock reservation management (`StockReservation`) linked to sales order references with optional `STOCK_HONOR_RESERVATIONS` enforcement.
- **`CAP-INV-REORDER`**: Automated inventory reorder calculations previewing shortfall below reorder levels and generating draft purchase indents with cron secret authentication.
- **`CAP-INV-POSTINGS`**: Idempotent stock execution for:
  - **Vendor Returns**: Approving return notes deducts stock; rejects and returns transition status.
  - **Material Conversions**: Moves stock between stages (`from_stage` to `to_stage`) or converts raw material into alternative output items.
  - **Cutting Plans**: Consumes stock and credits reusable offcuts back to live inventory.

### 3.3 Authentication & Security (`CAP-AUTH`)
- Scrypt password hashing with constant-time verification.
- HS256 signed session tokens stored in `mm_session` HTTP-only cookies.
- Next.js Edge Middleware enforcing session headers and authentication checks (`AUTH_ENFORCE`).

---

## 4. Architecture & Integrations

- **Presentation Tier**: Next.js 14 App Router, React 18, Tailwind CSS, Lucide icons, responsive tables and modals.
- **Application Tier**: Next.js Server Components and API route handlers (`/api/v1/*`), stateless, running Node.js runtime with Edge middleware.
- **Data Tier**: Prisma ORM 5.22 talking to MySQL relational database with mapped composite and foreign-key indexes.
- **Authentication Boundary**: Edge middleware strips client-supplied `x-user-*` headers and populates verified user claims from signed JWTs.

---

## 5. Roadmap & Decisions

1. **Phase 1 (Complete)**: Stock ledger, transfers, reasoned adjustments, scrypt authentication, atomic transaction approval.
2. **Phase 2 (Complete)**: Vendor returns, material conversions, cutting plan consumption, stock reservations, auto-reordering.
3. **Phase 3 (Next Objective)**: Frontend UI screens and action triggers for Phase 2 operations:
   - "Approve Vendor Return" action modal in Vendor Returns view.
   - "Post Conversion" modal in Material Conversions view.
   - "Consume Plan" action modal in Cutting Plans view.
   - "Stock Reservations" management tab in Live Inventory.
   - "Reorder Suggestions" review and batch indent generator drawer.

---

## 6. Update Rule

Update this document whenever architecture, domain capabilities, or roadmap contracts evolve. Live status, task execution, and test results are recorded in `PROJECT_STATE.yaml`, not here.
