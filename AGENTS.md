# Antigravity Global Database & Performance Engineering Rules

This rule document establishes standards and best practices for database indexing, schema design, and query optimization across the Manufacturing ERP platform.

---

## 1. Database Indexing Standards

### 1.1 Multi-Tenant Isolation & Site Scoping
- **Compound Scoping**: Every table containing `site_id` must have a composite index on `(site_id, is_deleted)` or `(site_id, status)` to ensure that multi-tenant tenant-isolation filters never cause full-table scans.
- **Cross-Site & Global Queries**: For tables supporting global inheritance (e.g. `is_global`), maintain a dedicated index on `is_global` to facilitate quick union queries.

### 1.2 Foreign Key Indexing (Relational Joins)
- **Join Coverage**: Every foreign key column (`warehouse_id`, `department_id`, `role_id`, `machine_id`, `item_id`, `vendor_id`, `po_id`, `indent_id`, `parent_machine_id`) must have an active B-Tree index to optimize nested relational joins, cascades, and prevent table locking.
- **Junction & Association Tables**: Association tables with compound primary keys (e.g. `(employee_id, site_id)`) must maintain a reverse index on the secondary column (`site_id`) for reverse relation traversal.

### 1.3 State, Lifecycle & Soft-Delete Filters
- **Status & Lifecycle**: Frequent workflow filter columns (`status`, `stage`, `type`, `direction`) must be indexed, ideally as part of composite indexes matching the most frequent API query filters (e.g., `(direction, status)` in transaction ledgers).
- **Soft Deletion**: The `is_deleted` flag should be indexed in conjunction with tenant scoping to optimize active-record retrievals (`WHERE site_id = ? AND is_deleted = false`).

### 1.4 Chronological & Temporal Ledgers
- **Timestamp Ranges**: Date and timestamp columns frequently queried with range filters (`txn_date`, `issue_date`, `return_date`, `scheduled_date`, `created_at`, `start_date`, `end_date`) must have B-Tree indexes to enable efficient index range scans.

### 1.5 Hierarchy & Tree Queries
- **Recursive Machine & Section Trees**: Tree nodes must index `parent_machine_id` and depth `level` to accelerate recursive CTE queries, sub-tree expansions, and path lookups.

---

## 2. Prisma & RDBMS Migration Discipline
- **Mapping Alignment**: Explicitly declare `map:` on relation indexes to match underlying RDBMS foreign key constraint names and avoid destructive index redefinition during migrations.
- **Pre-Commit Verification**: Run `npx prisma validate` and `npx tsc --noEmit` on every schema modification before deploying or applying to live environments.
