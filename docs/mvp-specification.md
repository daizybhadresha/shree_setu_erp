# Shree Setu ERP — MVP Specification

## 1. Purpose

Shree Setu is a portable ERP for an embroidery job-work factory. It should replace manual stock and production records, make customer-owned sarees traceable, and show what has been received, ordered, allocated, processed, and dispatched.

The MVP prioritizes **customer orders and stock allocation**. Inward receipts are included because they establish the stock that can be allocated. Production, dispatch, and billing are introduced as later phases, while the initial data model should support them without treating customer goods as factory-owned inventory.

## 2. Goals and success criteria

- Record customer orders and allocate only eligible, available quantities.
- Trace received sarees to the customer, bale, and inward receipt.
- Support receipts whose party challan has not yet arrived and reconcile them later.
- Show party-wise received, allocated, unallocated, and dispatched quantities.
- Retain a history of stock changes and user actions; do not silently overwrite transaction history.
- Generate consistent identifiers for orders, receipts, and allocations.
- Keep the application and PostgreSQL database portable across hosting providers.

## 3. Users and access

The first release uses fixed application roles rather than customer-defined permissions.

| Role | MVP access |
|---|---|
| Admin | Manage users, masters, orders, receipts, allocations, and settings |
| Inventory | Manage inward receipts and view or perform allocations |
| Staff | Read-only access granted by the organization |

Every change to a business transaction records who made it and when. Deactivating a user or master record must not remove historical transactions.

## 4. MVP scope

### Included

1. **Organization and access**
   - One organization per customer account.
   - User accounts, fixed roles, and organization-scoped data.
   - Audit fields on important records.

2. **Masters**
   - Parties, with roles such as customer, supplier, manufacturer, and transporter.
   - Items and units of measure, including sarees and embroidery-related items.
   - Factories and legal entities where needed to identify the operating location and document issuer.
   - Party contacts and addresses as needed by transactions.

3. **Inward receipts**
   - Record factory, receipt date, identified party, item, bale/package reference, LR number, and quantity received.
   - Do not create a receipt until its owner is identified.
   - Record whether the party challan is pending or received; link its number and date later.
   - Record observed discrepancies and reconcile received quantities against the challan without erasing the original receipt.
   - Give each receipt a system-generated receipt number.

4. **Customer orders**
   - Create an order for a customer with order date, requested delivery date, priority, item, requested quantity, and notes.
   - Track requested, allocated, remaining-to-allocate, and order status.
   - Quantities are in saree pieces only.
   - Each order line is allocated from at most one bale, and each bale can be assigned to at most one order line.
   - Support partial allocation from the assigned bale.

5. **Stock availability and allocation**
   - Show eligible unallocated customer-owned stock by customer, item, bale, and factory.
   - Allocate stock to an order line, traceable to its source receipt and bale.
   - Prevent allocation beyond available quantity and prevent allocating another customer's goods.
   - Release an allocation with a reason so the stock becomes available again.
   - Keep an auditable stock movement and allocation history.

6. **Operational views**
   - Order list with status and requested, allocated, and remaining quantities.
   - Party stock view with received, allocated, and available quantities.
   - Receipt list with pending-challan and reconciliation indicators.

### Not included in the first release

- Payroll, attendance, employee payments, and statutory HR.
- Full general ledger, tax filing, bank reconciliation, and financial statements.
- Customer rates, job-work charges, billing calculations, and production costing.
- Automated GST advice or tax calculations without approved business rules.
- Purchasing workflows and supplier payments.
- Machine capacity planning, machine telemetry, or detailed embroidery design/program management.
- Barcode/QR scanning, mobile offline mode, or multi-factory stock transfers.
- Production costing, commission, and detailed thread/consumable consumption.
- Final delivery challan and tax invoice generation. These follow after the legal entity, billing profile, numbering, and tax requirements are confirmed.

## 5. Primary workflows

### 5.1 Receive goods and reconcile a pending challan

1. Inventory staff starts an inward receipt and selects the receiving factory.
2. Staff records the identified party, manufacturer, bale/package, LR, item, and physical quantity details.
3. The application creates a receipt number and marks the challan as pending if it is unavailable.
4. The receipt quantity is recorded as customer-owned stock, not factory-owned stock.
5. When the challan arrives, staff links its number and date and records the comparison.
6. Any difference is recorded as a reconciliation or adjustment with a reason and audit trail.

### 5.2 Create an order and allocate stock

1. Staff creates an order for a party and adds one or more requested item quantities.
2. The application shows eligible stock for that party and item, including the source receipt and bale.
3. Staff allocates all or part of the requested quantity from one eligible bale for that order line.
4. A bale can be assigned to only one order line. The application rejects allocations that exceed either the order's remaining quantity or the bale's available quantity.
5. Order and stock views update to show allocated and remaining quantities.
6. If an allocation is cancelled, staff supplies a reason; the allocation is released and remains in history.

### 5.3 Quantity definitions

- **Received:** Physical quantity recorded on an inward receipt, before subsequent adjustments.
- **Available:** Eligible received quantity plus/minus approved adjustments, less active allocations and dispatches.
- **Allocated:** Quantity reserved for an order but not yet dispatched. Allocation does not by itself mean the goods physically moved.
- **Dispatched:** Quantity confirmed as having left the factory, recorded in a later dispatch phase.
- **Pending order quantity:** Requested quantity less active allocations, never below zero. MVP quantities are saree pieces.

The system must distinguish physical stock movements from reservations. It must not infer that goods were dispatched or consumed merely because they were allocated.

## 6. Statuses

Status changes should be explicit and validated by the server.

- **Receipt:** Draft → Received; challan status is independently Pending → Linked/Reconciled.
- **Order:** Draft → Open → Partially Allocated → Allocated → In Production → Ready → Partially Dispatched → Dispatched/Closed.
- **Allocation:** Active → Released, or Active → Dispatched in the later dispatch phase.

The first release may expose only the statuses relevant to receipt and allocation. Later-phase statuses must not be presented as complete functionality before those workflows exist.

## 7. Core data concepts

Use PostgreSQL UUID primary keys and organization-scoped records. The initial schema should contain:

- `organisations` and `users`, with each user assigned one of the fixed MVP roles: Admin, Inventory, or Staff.
- `factories`, belonging to an organisation. The schema supports multiple factories even if the initial deployment uses one.
- `parties` and `party_roles`, so one party can be a customer, supplier, manufacturer, or transporter without duplicate party records. Include contacts and addresses only as needed by transactions.
- `items`, including the unit of measure used for each item.
- `inward_receipts` and `inward_receipt_lines`. A receipt belongs to one identified party and factory; each line identifies an item, one parcel/bale reference, and its originally recorded piece quantity. Enforce bale-number uniqueness within an organisation.
- `customer_orders` and `customer_order_lines`, with the customer and requested piece quantity.
- `stock_movements`, recording the initial receipt and later approved quantity adjustments against a receipt line/bale. Preserve the original receipt quantity; do not edit or delete posted movements to correct history.
- `stock_lot_assignments` and `stock_allocation_events`. An active assignment links one order line to one receipt line/bale; enforce at most one active assignment per order line and per bale. Allocation and release events record quantity, actor, time, and release reason. Released assignments and events remain in history.
- `audit_events` or equivalent history for important changes.

Use exact integer quantities for saree pieces; do not use floating-point values. Keep physical stock movements separate from allocation reservations. Compute availability from eligible posted stock movements less active allocation quantities (and later dispatches), rather than recording an allocation as a physical movement.

Enforce organization consistency for cross-table references with composite foreign keys or equivalent database constraints, in addition to API validation. Index common organization-scoped lookups, including party/item stock, receipt status/date, and order status/date. Allocation transactions must lock the relevant order line and bale (or use an equivalent serializable strategy) while checking both remaining order quantity and available stock, so concurrent requests cannot over-allocate.

## 8. Key business rules

1. A party can hold multiple roles; do not create duplicate party records for each role.
2. Customer-owned goods must remain associated with their owner throughout receipt, allocation, production, and dispatch.
3. A receipt cannot be created until its owner is identified. A bale number identifies one parcel and cannot be assigned to more than one order line.
4. A pending challan does not prevent recording an otherwise identifiable physical receipt.
5. Linking a challan or reconciling a quantity must preserve the original receipt details and who made each change.
6. Allocation must be atomic: simultaneous requests must not reserve more than the available quantity.
7. Cancelled or released allocations remain auditable and do not count as active reservations.
8. Referenced parties, items, users, receipts, and orders are deactivated or cancelled rather than hard-deleted.
9. All data access is scoped to the user's organization; authorization is enforced by the API, not only by the UI.
10. Document numbers and tax details must follow rules approved by the business and its accountant; the ERP must not guess statutory requirements.

## 9. Technical direction

- **Frontend:** Angular + TypeScript responsive web application.
- **Backend:** Python + FastAPI API; enforce business rules and authorization server-side.
- **Database:** PostgreSQL with version-controlled schema migrations.
- **Files:** Store scanned challans and other uploads in file/object storage, separate from database records; retain metadata and references in PostgreSQL.
- **Authentication:** Use a secure authentication solution; do not store plaintext passwords.
- **Deployment:** Keep application, database, and file storage replaceable. Document configuration, migration, backup, restore, and application recovery steps.
- **Operations:** Automated backups, tested restoration, TLS, least-privilege access, and environment-based secrets.

## 10. Acceptance criteria for the first usable release

- An authorized user can create a party, item, inward receipt, order, and order line.
- A receipt can be saved with a pending challan and later linked to its challan without losing its original receipt data.
- The party stock view shows the correct available quantity after receipts, approved adjustments, and active allocations.
- An order line can be partially allocated from one bale belonging to the same party; a bale cannot be assigned to multiple order lines.
- The API rejects attempts to allocate more than the available stock or order balance, including concurrent attempts.
- Releasing an allocation restores availability and retains the reason and history.
- Users cannot read or change another organization's records by changing a request identifier.
- Key actions record the authenticated user and timestamp.
- Database migrations can build a clean database, and backup/restore instructions are verified before production use.

## 11. Suggested implementation sequence

1. Confirm the open business rules in section 12 and finalize the MVP workflow.
2. Design PostgreSQL migrations for organizations, users, parties, items, receipts, orders, stock movements, and allocations.
3. Implement API authorization, validations, stock availability, and atomic allocation.
4. Build Angular master, inward, order, allocation, and stock screens.
5. Test reconciliation, partial allocation, release, concurrency, and organization isolation.
6. Pilot with sample or copied historical data; reconcile totals against the factory's manual records.
7. Add production tracking, quality/rework, dispatch, and document generation in subsequent increments.

## 12. Confirmed MVP decisions and remaining questions

Confirmed:

- Receipts cannot be created until the owner is identified.
- A bale number identifies one parcel. An order line can use at most one bale, and a bale can be assigned to at most one order line.
- Allocation quantities are saree pieces only.
- Stock is tracked by factory, without internal factory locations.
- MVP roles are Admin, Inventory, and read-only Staff.
- Rates, job-work charges, billing, and statutory document rules are deferred to later phases.

Still to confirm before production use:

- Is the initial deployment for one factory or multiple factories?
- How are rework, wastage, and damaged goods agreed and recorded?

