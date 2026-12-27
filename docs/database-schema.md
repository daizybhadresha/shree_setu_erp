# Database schema

This guide documents the PostgreSQL tables after migration `c5d6e7f8a9b0`. It describes the physical database schema, including
columns retained from the earlier ERP version.

The business workflows include inward receipts, legal entities, supplier
invoices, and bale-tracked delivery challans. `alembic_version` is
included in the table list for completeness, but it is migration metadata, not
business data.

## Shared conventions

- IDs are PostgreSQL `uuid` values.
- `created_at` and `updated_at` use `timestamp with time zone`. The database
  sets their initial value to the current time. Application updates refresh
  `updated_at`.
- `is_active` marks a master record as available for new inward entries;
  inactive records remain stored for historical references.
- `organisation_id` scopes business records to a workspace.

Admins can deactivate and reactivate parties, brokers, legal entities, item
categories, and items. Inactive records remain available for historical views;
reactivate parties, brokers, legal entities, and items before using them in new
transactions or recording broker payments. Deactivating a category prevents
assigning it to new items but does not deactivate its existing items. A master
record can be deleted only when it has no dependent records.

## Tables

### `organisations`

One tenant/workspace in the application.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the organisation. |
| `name` | `varchar(160)` | No | Human-readable organisation name. |
| `slug` | `varchar(80)` | No | Unique sign-in identifier, such as `kankai-setu`. |
| `created_at` | `timestamptz` | No | Time the organisation was created. |
| `updated_at` | `timestamptz` | No | Time the organisation was last updated. |

**Constraints:** `id` is the primary key; `slug` is unique.

### `users`

Login accounts belonging to one organisation.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the user. |
| `organisation_id` | `uuid` | No | Organisation that owns the account; references `organisations.id`. |
| `email` | `varchar(254)` | No | Sign-in email address. Unique within its organisation. |
| `display_name` | `varchar(160)` | No | Name shown in the application. |
| `password_hash` | `varchar(512)` | No | Password hash; never store the plain-text password here. |
| `role` | `varchar(20)` | No | Access role: `admin`, `inventory`, or `staff`. |
| `is_active` | `boolean` | No | Whether the account may sign in. |
| `created_at` | `timestamptz` | No | Time the account was created. |
| `updated_at` | `timestamptz` | No | Time the account was last updated. |

**Constraints:** `id` is the primary key; `(organisation_id, email)` and
`(organisation_id, id)` are unique; `role` is limited to the three listed
values.

### `parties`

Customer or supplier names associated with receipts. The database retains
optional contact columns from the earlier application version; the current
inward flow primarily needs the party name.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the party. |
| `organisation_id` | `uuid` | No | Owning organisation; references `organisations.id`. |
| `name` | `varchar(200)` | No | Party name; unique within its organisation. |
| `phone` | `varchar(40)` | Yes | Optional contact phone retained in the database. |
| `email` | `varchar(254)` | Yes | Optional contact email retained in the database. |
| `address` | `text` | Yes | Optional postal address retained in the database. |
| `gst_number` | `varchar(15)` | Yes | Optional GSTIN entered for the business party. |
| `is_active` | `boolean` | No | Whether the party can be selected for new receipts. |
| `created_at` | `timestamptz` | No | Time the party was created. |
| `updated_at` | `timestamptz` | No | Time the party was last updated. |

**Constraints:** `id` is the primary key; `(organisation_id, name)` and
`(organisation_id, id)` are unique.

### `factories`

Receiving locations available to the organisation.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the factory. |
| `organisation_id` | `uuid` | No | Owning organisation; references `organisations.id`. |
| `name` | `varchar(160)` | No | Factory/location name; unique within its organisation. |
| `address` | `text` | Yes | Optional postal or street address for the factory. |
| `is_active` | `boolean` | No | Whether the factory can be selected for new receipts. |
| `created_at` | `timestamptz` | No | Time the factory was created. |
| `updated_at` | `timestamptz` | No | Time the factory was last updated. |

**Constraints:** `id` is the primary key; `(organisation_id, name)` and
`(organisation_id, id)` are unique.

Admins can delete factories only when no inward receipts reference them.
Deactivated factories remain available on existing receipts, but cannot be
selected for new receipts; admins can reactivate them.

### `item_categories`

Organisation-managed categories used by the Item Master, such as Sarees,
Thread, Raw Materials, Accessories, and Packaging.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the category. |
| `organisation_id` | `uuid` | No | Owning organisation; references `organisations.id`. |
| `name` | `varchar(100)` | No | Category name, unique without regard to case within its organisation. |
| `is_active` | `boolean` | No | Whether the category can be selected for new items. |
| `created_at` | `timestamptz` | No | Time the category was created. |
| `updated_at` | `timestamptz` | No | Time the category was last updated. |

**Constraints:** `id` is the primary key; `(organisation_id, id)` is unique.
An organisation-scoped case-insensitive unique index prevents duplicate
category names.

### `items`

Products or materials recorded on receipt lines.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the item. |
| `organisation_id` | `uuid` | No | Owning organisation; references `organisations.id`. |
| `parent_item_id` | `uuid` | Yes | Optional parent item for legacy named variants. |
| `name` | `varchar(160)` | No | Item name; unique within its organisation. |
| `category_id` | `uuid` | No | Category; references `item_categories` in the same organisation. |
| `description` | `text` | Yes | Optional item description. |
| `base_uom` | `varchar(20)` | No | Base unit of measure, such as `PCS`. |
| `default_rate` | `numeric(14,2)` | Yes | Default program rate, used when the party has no active rate. Items are the Program Types master. |
| `is_active` | `boolean` | No | Whether the item can be selected for new receipts. |
| `created_at` | `timestamptz` | No | Time the item was created. |
| `updated_at` | `timestamptz` | No | Time the item was last updated. |

**Constraints:** `id` is the primary key; `(organisation_id, name)` and
`(organisation_id, id)` are unique. Category and legacy variant parent
references must belong to the same organisation. Base UOM is selected from the
fixed supported list: `PCS`, `MTR`, `KG`, `G`, `LTR`, `ML`, `CONE`, `SET`,
`DOZEN`, `ROLL`, `BOX`, `PAIR`, and `BUNDLE`.

### `inward_receipts`

Receipt header: who sent the goods, where they were received, when they arrived,
and their transport/challan references.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the receipt. |
| `organisation_id` | `uuid` | No | Owning organisation. |
| `factory_id` | `uuid` | No | Receiving factory; references a factory in the same organisation. |
| `party_id` | `uuid` | Yes | Customer/supplier; references a party in the same organisation. Parcels without a party cannot be invoiced or dispatched. |
| `receipt_number` | `varchar(40)` | No | Generated receipt identifier, unique within the organisation. |
| `receipt_date` | `date` | No | Date the goods were received. |
| `lr_number` | `varchar(100)` | Yes | Lorry receipt / transport document number. It is nullable in the existing database; the current API requires it when creating a receipt. |
| `lr_date` | `date` | Yes | Lorry receipt date. Required by the inward form; null on older records. |
| `saree_description` | `varchar(500)` | Yes | Optional description of the received sarees. |
| `challan_number` | `varchar(100)` | Yes | Optional supplier/customer challan number. |
| `challan_date` | `date` | Yes | Optional date printed on the challan. |
| `total_item_quantity` | `bigint` | Yes | Optional total quantity stated on the receipt. |
| `notes` | `text` | Yes | Optional receipt notes. |
| `created_by` | `uuid` | No | User who recorded the receipt; must belong to the same organisation. |
| `created_at` | `timestamptz` | No | Time the receipt was created. |
| `updated_at` | `timestamptz` | No | Time the receipt was last updated. |

**Constraints:** `id` is the primary key; `(organisation_id, id)` and
`(organisation_id, receipt_number)` are unique. Factory, party, and creator
foreign keys are organisation-scoped. An index on
`(organisation_id, receipt_date)` supports tenant/date receipt lookups.

### `inward_receipt_lines`

One bale/parcel and its received quantity. A receipt can contain multiple lines.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the receipt line. |
| `organisation_id` | `uuid` | No | Organisation scope; must match the referenced receipt and item. |
| `receipt_id` | `uuid` | No | Parent receipt; references a receipt in the same organisation. |
| `item_id` | `uuid` | No | Received item; references an item in the same organisation. |
| `bale_number` | `varchar(100)` | No | Bale/parcel identifier; unique within its organisation. |
| `quantity_received` | `bigint` | No | Positive quantity received for this bale/parcel. |

**Constraints:** `id` is the primary key; `(organisation_id, id)` and
`(organisation_id, bale_number)` are unique. `quantity_received` must be greater
than zero. Foreign keys to receipt and item include `organisation_id`, ensuring
both records belong to the same organisation. An index on
`(organisation_id, item_id)` supports item-based receipt lookups.

### `legal_entities`

Legal identities owned by an organisation and selectable on outward documents.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the legal entity. |
| `organisation_id` | `uuid` | No | Owning organisation; references `organisations.id`. |
| `legal_name` | `varchar(200)` | No | Registered legal name. |
| `address` | `text` | Yes | Address printed on delivery challans. |
| `mobile_number` | `varchar(40)` | Yes | Contact mobile printed on delivery challans. |
| `pan` | `varchar(10)` | No | Uppercase PAN; unique within the organisation. |
| `gstin` | `varchar(15)` | Yes | Optional uppercase GSTIN; unique within the organisation and must contain this entity's PAN. |
| `entity_type` | `varchar(80)` | No | Entity classification, such as `PRIVATE_LIMITED_COMPANY` or `PROPRIETORSHIP`. |
| `status` | `varchar(20)` | No | `ACTIVE` entities can be used on new documents; `INACTIVE` entities remain for history. |
| `created_at` | `timestamptz` | No | Time the entity was created. |
| `updated_at` | `timestamptz` | No | Time the entity was last updated. |

**Constraints:** `id` is the primary key; `(organisation_id, id)` and
`(organisation_id, pan)` and `(organisation_id, gstin)` are unique. PAN uses
the `ABCDE1234F` format. A supplied GSTIN must be a valid 15-character
identifier whose embedded PAN matches the entity's PAN.

### `party_item_rates`

Current agreed unit rates for party-item pairs. For Sarees, the item is the
named Saree variant, so each party can have a different rate for each type.
There is one saved rate per party and item; changing a rate replaces the
current value rather than keeping historical rate versions. Saving an invoice
also updates this default to the unit rate used on that invoice.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the rate. |
| `organisation_id` | `uuid` | No | Owning organisation. |
| `party_id` | `uuid` | No | Party this agreed rate applies to. |
| `item_id` | `uuid` | No | Item this agreed rate applies to. |
| `agreed_rate` | `numeric(14,2)` | No | Current default unit rate in INR. |
| `effective_from` | `date` | No | Date the current rate is effective from. |
| `is_active` | `boolean` | No | Whether the rate is available to prefill on new invoices. |
| `created_at`, `updated_at` | `timestamptz` | No | Rate creation and last update timestamps. |

**Constraints:** `(organisation_id, id)` and
`(organisation_id, party_id, item_id)` are unique. Party and item references
are organisation-scoped.

### `outward_documents`

Supplier invoices and delivery challans created under a legal entity. Party and
entity details are snapshotted for stable document reprints.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the document. |
| `organisation_id` | `uuid` | No | Owning organisation. |
| `entity_id` | `uuid` | No | Required legal entity; must belong to this organisation. |
| `party_id` | `uuid` | No | Supplier or consignee; must belong to this organisation. |
| `document_type` | `varchar(30)` | No | `SUPPLIER_INVOICE` or `DELIVERY_CHALLAN`. |
| `document_number` | `varchar(50)` | No | Invoice and delivery-challan sequences are independent per legal entity and calendar year. |
| `document_date` | `date` | No | Invoice or challan date. |
| `due_date` | `date` | Yes | Retained for compatibility with older invoices; no longer entered in the application. |
| `entity_name` | `varchar(200)` | No | Legal name snapshot for printing. |
| `entity_address` | `text` | Yes | Legal-entity address snapshot. |
| `entity_mobile_number` | `varchar(40)` | Yes | Legal-entity mobile snapshot. |
| `entity_pan` | `varchar(10)` | No | PAN snapshot for printing. |
| `entity_gstin` | `varchar(15)` | Yes | GSTIN snapshot for printing. |
| `entity_type` | `varchar(80)` | No | Entity type snapshot for printing. |
| `delivery_challan_number` | `varchar(50)` | Yes | Generated delivery-challan number linked to the invoice. |
| `party_name` | `varchar(200)` | No | Party name snapshot for printing. |
| `party_address` | `text` | Yes | Party address snapshot. |
| `party_phone` | `varchar(40)` | Yes | Party contact snapshot. |
| `party_gst_number` | `varchar(15)` | Yes | Party GSTIN snapshot. |
| `subtotal`, `tax_total`, `grand_total` | `numeric(14,2)` | No | Calculated invoice amounts; zero for delivery challans. |
| `notes` | `text` | Yes | Optional document notes. |
| `created_by` | `uuid` | No | User who created the document. |
| `deleted_at` | `timestamptz` | Yes | Soft-deletion time; deleted documents retain their numbers and lines. |
| `created_at`, `updated_at` | `timestamptz` | No | Document creation and update timestamps. |

**Constraints:** `(organisation_id, id)` and
`(organisation_id, entity_id, document_number)` are unique. Entity and party references
are organisation-scoped. An index on `(organisation_id, document_date)`
supports date-ordered document lists.

Deleting either linked document deletes both and releases their quantities.
Restoring them requires that their original parcel and item quantities remain
available. Unlinked older documents are deleted and restored individually.

### `outward_document_lines`

Supplier invoice item rows or quantities dispatched from received bales.
Reject-return rows appear on both linked documents and carry no price.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `id` | `uuid` | No | Primary key for the line. |
| `organisation_id` | `uuid` | No | Organisation scope. |
| `document_id` | `uuid` | No | Parent outward document in this organisation. |
| `item_id` | `uuid` | Yes | Item in this organisation; null for reject-return rows and older itemless bales. |
| `receipt_line_id` | `uuid` | Yes | Source inward bale for delivery challans; null for supplier invoices. |
| `item_name` | `varchar(160)` | No | Item name snapshot for printing. |
| `bale_number` | `varchar(100)` | Yes | Bale number snapshot for delivery challans. |
| `source_challan_number` | `varchar(100)` | Yes | Inward challan snapshot. |
| `is_reject_return` | `boolean` | No | Marks a zero-price return quantity on a delivery challan. |
| `quantity` | `bigint` | No | Positive quantity invoiced or dispatched. |
| `unit_rate` | `numeric(14,2)` | No | Supplier invoice unit rate; zero for delivery challans. |
| `tax_rate` | `numeric(5,2)` | No | Invoice tax percentage; zero for delivery challans. |
| `line_subtotal`, `tax_amount`, `line_total` | `numeric(14,2)` | No | Calculated line amounts. |

**Constraints:** Each line references a document and item in the same
organisation. A non-null source bale references its inward receipt line in the
same organisation. `quantity` must be greater than zero. The
`(organisation_id, receipt_line_id)` index supports available-stock
calculations; delivery-challan quantities, including reject returns, reduce
dispatch availability. Reject returns are excluded from invoice quantities.

### `alembic_version`

Alembic's internal migration tracking table.

| Field | PostgreSQL type | Nullable | Description |
|---|---|---:|---|
| `version_num` | `varchar(32)` | No | Current migration revision identifier; primary key. |

This table is maintained by Alembic. Application code should not add or edit
rows in it directly.

## Schema and application notes

- This guide describes the live PostgreSQL schema. Some database columns from
  the previous application version remain for compatibility with existing data.
- `inward_receipts.challan_status` was removed by migration
  `b2c3d4e5f6a7`. `parties.email` remains an optional legacy database column,
  even though it is not part of the current application model. Treat migrations
  and the live schema as authoritative when changing these tables.
- Do not drop or rename retained columns until a migration has explicitly
  handled existing data and the application models/API have been updated.
