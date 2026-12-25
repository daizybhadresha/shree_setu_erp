# MVP Tech Stack Notes

## What each technology does

- **Python** is the programming language used to write the backend.
- **FastAPI** receives requests from the web app, such as creating a receipt, and returns responses.
- **Pydantic** validates request data, such as required fields and positive whole-number quantities.
- **SQLAlchemy** lets the Python backend read and write database records.
- **PostgreSQL** stores ERP data such as parties, receipts, orders, and stock.
- **Psycopg** connects the Python backend to PostgreSQL.
- **Alembic** applies and tracks database structure changes as the application evolves.
- **JWT** provides a signed token for authenticated API requests after login.
- **Argon2** hashes passwords so the original passwords are not stored.
- **pytest** runs automated tests to check backend behavior.
- **Angular and TypeScript** provide the browser-based user interface.

In short: **Angular is the user interface; FastAPI is the server; PostgreSQL stores the data.** The other tools help validate, connect, secure, migrate, or test those parts.

## What `schemas.py` does

The backend's `schemas.py` file defines the shapes of data the API accepts and returns. It validates data, but it does not save data; API routes and database code handle that.

### Shared types and setup

- `Role` limits user roles to `admin`, `inventory`, or `staff`.
- `PartyRoleName` limits party types to customer, supplier, manufacturer, or transporter.
- `APIModel` lets Pydantic build a response from a database object's attributes, which is useful for output schemas.

### Login and users

- `LoginRequest` describes login information: organization slug, email, and password.
- `UserCreate` describes the information needed to add a user. It requires a password of at least 12 characters.
- `UserOut` describes user information returned by the API; it deliberately leaves out the password and password hash.
- `TokenOut` describes a successful login response: the access token and user details.

### Parties, factories, and items

- `PartyCreate` describes a new party. It requires at least one role and rejects duplicate roles.
- `PartyOut` describes party details returned by the API.
- `FactoryCreate` and `FactoryOut` describe factory creation and response data.
- `ItemCreate` and `ItemOut` describe items. The unit defaults to `piece`.

### Receipts and challan reconciliation

- `ReceiptLineCreate` describes one bale on a new receipt: its item, bale number, and positive piece quantity.
- `ReceiptCreate` describes a receipt: factory, customer, date, optional LR/challan details, notes, and one or more bale lines. It rejects a challan date without a challan number.
- `ReceiptLineOut` and `ReceiptOut` describe receipt information returned by the API.
- `DiscrepancyCreate` describes a quantity correction for a receipt line, including the reason. The change can be positive or negative, but not zero.
- `ReceiptReconcileRequest` describes linking the challan and optionally recording discrepancies. It rejects listing the same receipt line twice in one reconciliation.
- `ReceiptReconcileOut` describes the result of that operation.

### Orders and allocations

- `OrderLineCreate` describes one item and requested quantity on an order.
- `OrderCreate` describes the customer order, delivery date, priority, notes, and one or more lines.
- `OrderLineOut` and `OrderOut` describe order data returned by the API, including requested, allocated, and remaining quantities.
- `AllocationCreate` describes reserving a positive quantity from a bale for an order line.
- `AllocationRelease` describes releasing an allocation. If quantity is omitted, the API can release the full amount; a reason is required.
- `AllocationOut` describes the result of an allocation or release.

### Stock views

- `StockAvailabilityOut` describes available stock for a particular bale, including its customer, item, factory, and quantities.
- `PartyStockOut` describes stock totals grouped by customer and item.

### Python and Pydantic details

- `str | None` means a text value is optional; `None` represents “not provided.”
- `Literal[...]` restricts a value to the listed choices.
- `Field(gt=0)` means “must be greater than zero”; `min_length` and `max_length` constrain text or list sizes.
- `@model_validator` checks rules involving multiple fields or list entries.

For example, the receipt schema requires a customer and factory, at least one bale line, and positive quantities; the route then checks that those IDs exist and belong to the user's organization.


