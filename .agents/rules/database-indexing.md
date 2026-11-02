---
name: database-indexing
description: Guidelines and standards for relational database indexing, composite tenant scoping, and query optimization.
---

# Database Indexing & Query Performance Standards

## Index Design Principles
1. **Multi-Tenant Composite Keys**: Ensure `[site_id, is_deleted]` and `[site_id, status]` composite indexes exist on all site-scoped tables.
2. **Foreign Key Relations**: Guarantee that every single relational foreign key is covered by a database index.
3. **Workflow & Ledger Queries**: Ensure `status`, `stage`, `type`, and timestamp range columns (`txn_date`, `created_at`, `issue_date`) are properly indexed for rapid lookups and aggregation.
