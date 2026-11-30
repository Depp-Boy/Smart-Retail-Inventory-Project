# StockSense Database Schema Inventory

This document provides a comprehensive, field-by-field inventory of all 16 relational tables in the StockSense PostgreSQL database, inspected directly from the SQLAlchemy 2.x models in `backend/app/models/`.

---

## Table of Contents
1. [`locations`](#1-locations)
2. [`users`](#2-users)
3. [`products`](#3-products)
4. [`inventory`](#4-inventory)
5. [`shop_warehouse`](#5-shop_warehouse)
6. [`orders`](#6-orders)
7. [`order_items`](#7-order_items)
8. [`order_allocations`](#8-order_allocations)
9. [`stock_reservations`](#9-stock_reservations)
10. [`dispatches`](#10-dispatches)
11. [`dispatch_items`](#11-dispatch_items)
12. [`worker_tasks`](#12-worker_tasks)
13. [`worker_task_items`](#13-worker_task_items)
14. [`stock_transfers`](#14-stock_transfers)
15. [`sales`](#15-sales)
16. [`sale_items`](#16-sale_items)
17. [`forecasts`](#17-forecasts)
18. [`alerts`](#18-alerts)

---

## 1. `locations`
* **Model File**: `backend/app/models/location.py`
* **Table Name**: `locations`
* **Purpose**: Primary anchor entity representing physical locations (central warehouses, sub-warehouses, retail shops).

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `location_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique identifier for location |
| `location_name` | `String(255)` | `VARCHAR(255)` | No | No | None | Human-readable location name |
| `location_type` | `String(50)` | `VARCHAR(50)` | No | No | None | `MAIN_WAREHOUSE`, `SUB_WAREHOUSE`, `SHOP` |
| `address` | `Text` | `TEXT` | No | No | None | Full physical street address |
| `parent_location_id` | `BigInteger` | `BIGINT` | Yes | No | None | Self-referencing FK for sub-warehouses |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (location_id)`
* **Foreign Keys**:
  * `parent_location_id REFERENCES locations(location_id)`
* **Unique Constraints / Indexes**: None declared at DB level.
* **Candidate Keys**: `{location_id}`

---

## 2. `users`
* **Model File**: `backend/app/models/user.py`
* **Table Name**: `users`
* **Purpose**: System user accounts across all four application roles.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `user_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique user identifier |
| `name` | `String(255)` | `VARCHAR(255)` | No | No | None | Full legal or display name |
| `email` | `String(255)` | `VARCHAR(255)` | No | No | None | Login email (unique identifier) |
| `password_hash` | `String(255)` | `VARCHAR(255)` | No | No | None | Bcrypt salted password hash |
| `role` | `String(50)` | `VARCHAR(50)` | No | No | None | `ADMIN`, `WAREHOUSE_MANAGER`, `WAREHOUSE_WORKER`, `SHOP_OWNER` |
| `location_id` | `BigInteger` | `BIGINT` | Yes | No | None | Assigned location foreign key |
| `phone` | `String(50)` | `VARCHAR(50)` | Yes | No | None | Contact mobile number |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (user_id)`
* **Foreign Keys**:
  * `location_id REFERENCES locations(location_id)`
* **Unique Constraints / Indexes**:
  * `UNIQUE INDEX ix_users_email (email)`
* **Candidate Keys**:
  * Key 1: `{user_id}`
  * Key 2: `{email}`

---

## 3. `products`
* **Model File**: `backend/app/models/product.py`
* **Table Name**: `products`
* **Purpose**: Master catalog of retail stock items.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `product_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique product identifier |
| `product_name` | `String(255)` | `VARCHAR(255)` | No | No | None | Retail item description/name |
| `category` | `String(100)` | `VARCHAR(100)` | Yes | No | None | Category (e.g. Grains, Dairy, Spices) |
| `unit` | `String(50)` | `VARCHAR(50)` | No | No | None | Measurement unit (Bag, Packet, Bottle) |
| `price` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Selling price (MRP) |
| `reorder_threshold`| `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Minimum stock safety threshold |
| `sku` | `String(100)` | `VARCHAR(100)` | Yes | No | None | Unique Stock Keeping Unit code |
| `cost_price` | `Numeric(12, 2)` | `NUMERIC(12,2)` | Yes | No | None | Cost of goods purchased |
| `description` | `Text` | `TEXT` | Yes | No | None | Detailed specifications |
| `storage_conditions`| `Text`| `TEXT` | Yes | No | None | Storage requirements (Dry, Cool, etc.) |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (product_id)`
* **Unique Constraints / Indexes**:
  * `UNIQUE INDEX ix_products_sku (sku)`
* **Candidate Keys**:
  * Key 1: `{product_id}`
  * Key 2: `{sku}`

---

## 4. `inventory`
* **Model File**: `backend/app/models/inventory.py`
* **Table Name**: `inventory`
* **Purpose**: Quantity of a specific product on hand and reserved at a specific location.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `inventory_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique inventory record ID |
| `location_id` | `BigInteger` | `BIGINT` | No | No | None | Location reference |
| `product_id` | `BigInteger` | `BIGINT` | No | No | None | Product reference |
| `quantity` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Total physical stock on hand |
| `reserved_quantity`| `Numeric(12, 2)`| `NUMERIC(12,2)` | No | No | `default=0` | Quantity allocated to orders |
| `last_updated` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Last modification timestamp |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (inventory_id)`
* **Foreign Keys**:
  * `location_id REFERENCES locations(location_id)`
  * `product_id REFERENCES products(product_id)`
* **Unique Constraints / Indexes**:
  * `UNIQUE CONSTRAINT uq_location_product (location_id, product_id)`
* **Candidate Keys**:
  * Key 1: `{inventory_id}`
  * Key 2: `{location_id, product_id}`

---

## 5. `shop_warehouse`
* **Model File**: `backend/app/models/shop_warehouse.py`
* **Table Name**: `shop_warehouse`
* **Purpose**: Mapping table linking retail shops to fulfillment warehouses with priority and preferred status.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `relationship_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique relationship ID |
| `shop_id` | `BigInteger` | `BIGINT` | No | No | None | Retail shop reference |
| `warehouse_id` | `BigInteger` | `BIGINT` | No | No | None | Warehouse reference |
| `is_preferred` | `Boolean` | `BOOLEAN` | No | No | `default=False` | True if primary warehouse for shop |
| `priority` | `Integer` | `INTEGER` | No | No | `default=1` | Fulfillment routing priority order |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (relationship_id)`
* **Foreign Keys**:
  * `shop_id REFERENCES locations(location_id)`
  * `warehouse_id REFERENCES locations(location_id)`
* **Candidate Keys**:
  * Key 1: `{relationship_id}`
  * Key 2: `{shop_id, warehouse_id}` (Enforced by business domain)

---

## 6. `orders`
* **Model File**: `backend/app/models/order.py`
* **Table Name**: `orders`
* **Purpose**: Replenishment orders placed by shops to restock goods.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `order_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique order number |
| `shop_id` | `BigInteger` | `BIGINT` | No | No | None | Destination shop location reference |
| `order_date` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Date/time order submitted |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="PENDING"` | `PENDING`, `PROCESSING`, `PARTIALLY_FULFILLED`, `FULFILLED`, `CANCELLED` |
| `total_amount` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Aggregate order cost |
| `expected_delivery`| `DateTime(timezone=True)` | `TIMESTAMPTZ` | Yes | No | None | Projected fulfillment date |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (order_id)`
* **Foreign Keys**:
  * `shop_id REFERENCES locations(location_id)`
* **Candidate Keys**: `{order_id}`

---

## 7. `order_items`
* **Model File**: `backend/app/models/order.py`
* **Table Name**: `order_items`
* **Purpose**: Line items requested within an order.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `order_item_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique order item ID |
| `order_id` | `BigInteger` | `BIGINT` | No | No | None | Parent order reference |
| `product_id` | `BigInteger` | `BIGINT` | No | No | None | Requested product reference |
| `quantity_requested`| `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Units requested by shop |
| `quantity_allocated`| `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Units allocated by warehouse |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (order_item_id)`
* **Foreign Keys**:
  * `order_id REFERENCES orders(order_id)`
  * `product_id REFERENCES products(product_id)`
* **Candidate Keys**:
  * Key 1: `{order_item_id}`
  * Key 2: `{order_id, product_id}` (Business uniqueness)

---

## 8. `order_allocations`
* **Model File**: `backend/app/models/allocation.py`
* **Table Name**: `order_allocations`
* **Purpose**: Assignment of warehouse stock to fulfill specific order items.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `allocation_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique allocation identifier |
| `order_item_id` | `BigInteger` | `BIGINT` | No | No | None | Order line item reference |
| `source_location_id`| `BigInteger` | `BIGINT` | No | No | None | Fulfilling warehouse location |
| `allocated_quantity`| `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Units allocated from warehouse |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="ALLOCATED"` | `ALLOCATED`, `RESERVED`, `DISPATCHED`, `DELIVERED`, `CANCELLED` |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (allocation_id)`
* **Foreign Keys**:
  * `order_item_id REFERENCES order_items(order_item_id)`
  * `source_location_id REFERENCES locations(location_id)`
* **Candidate Keys**: `{allocation_id}`

---

## 9. `stock_reservations`
* **Model File**: `backend/app/models/reservation.py`
* **Table Name**: `stock_reservations`
* **Purpose**: Holds reserved stock quantities against inventory until dispatched.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `reservation_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique reservation identifier |
| `allocation_id` | `BigInteger` | `BIGINT` | No | No | None | Allocation reference |
| `quantity_reserved`| `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Units placed on hold |
| `reserved_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Time hold placed |
| `expires_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | Yes | No | None | Hold expiration timestamp |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="ACTIVE"` | `ACTIVE`, `CONFIRMED`, `RELEASED`, `EXPIRED` |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (reservation_id)`
* **Foreign Keys**:
  * `allocation_id REFERENCES order_allocations(allocation_id)`
* **Candidate Keys**:
  * Key 1: `{reservation_id}`
  * Key 2: `{allocation_id}` (1-to-1 operational lifecycle)

---

## 10. `dispatches`
* **Model File**: `backend/app/models/dispatch.py`
* **Table Name**: `dispatches`
* **Purpose**: Shipment header for moving allocated goods from warehouse to destination shop.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `dispatch_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Internal dispatch identifier |
| `dispatch_code` | `String(100)` | `VARCHAR(100)` | No | No | None | Unique tracking manifest code |
| `order_id` | `BigInteger` | `BIGINT` | No | No | None | Order reference |
| `source_location_id`| `BigInteger` | `BIGINT` | No | No | None | Dispatching warehouse location |
| `created_by_user_id`| `BigInteger` | `BIGINT` | No | No | None | Manager/Worker initiating dispatch |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="PENDING"` | `PENDING`, `PACKING`, `READY`, `IN_TRANSIT`, `DELIVERED`, `CANCELLED` |
| `dispatch_date` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | Yes | No | None | Actual departure timestamp |
| `tracking_reference`| `String(255)` | `VARCHAR(255)` | Yes | No | None | Freight/carrier reference |
| `notes` | `Text` | `TEXT` | Yes | No | None | Driver or manifest instructions |
| `created_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Record creation timestamp |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (dispatch_id)`
* **Foreign Keys**:
  * `order_id REFERENCES orders(order_id)`
  * `source_location_id REFERENCES locations(location_id)`
  * `created_by_user_id REFERENCES users(user_id)`
* **Unique Constraints / Indexes**:
  * `UNIQUE INDEX ix_dispatches_dispatch_code (dispatch_code)`
* **Candidate Keys**:
  * Key 1: `{dispatch_id}`
  * Key 2: `{dispatch_code}`

---

## 11. `dispatch_items`
* **Model File**: `backend/app/models/dispatch.py`
* **Table Name**: `dispatch_items`
* **Purpose**: Individual product quantities included in a dispatch.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `dispatch_item_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique dispatch item identifier |
| `dispatch_id` | `BigInteger` | `BIGINT` | No | No | None | Parent dispatch reference |
| `allocation_id` | `BigInteger` | `BIGINT` | No | No | None | Allocation reference |
| `product_id` | `BigInteger` | `BIGINT` | No | No | None | Product reference (transitive to allocation) |
| `quantity` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Dispatched quantity |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (dispatch_item_id)`
* **Foreign Keys**:
  * `dispatch_id REFERENCES dispatches(dispatch_id)`
  * `allocation_id REFERENCES order_allocations(allocation_id)`
  * `product_id REFERENCES products(product_id)`
* **Candidate Keys**: `{dispatch_item_id}`

---

## 12. `worker_tasks`
* **Model File**: `backend/app/models/worker_task.py`
* **Table Name**: `worker_tasks`
* **Purpose**: Operational tasks assigned to warehouse workers.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `task_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Internal task ID |
| `task_code` | `String(100)` | `VARCHAR(100)` | No | No | None | Unique task reference code |
| `assigned_worker_id`| `BigInteger` | `BIGINT` | No | No | None | Assigned worker user FK |
| `assigned_by_user_id`| `BigInteger`| `BIGINT` | No | No | None | Assigning manager user FK |
| `allocation_id` | `BigInteger` | `BIGINT` | Yes | No | None | Associated order allocation FK |
| `dispatch_id` | `BigInteger` | `BIGINT` | Yes | No | None | Associated dispatch FK |
| `task_type` | `String(50)` | `VARCHAR(50)` | No | No | None | `PICKING`, `PACKING`, `DISPATCH` |
| `priority` | `String(50)` | `VARCHAR(50)` | No | No | `default="NORMAL"` | `LOW`, `NORMAL`, `HIGH` |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="PENDING"`| `PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED` |
| `due_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | Yes | No | None | Target completion timestamp |
| `instructions` | `Text` | `TEXT` | Yes | No | None | Special warehouse instructions |
| `created_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Task creation timestamp |
| `completed_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | Yes | No | None | Actual completion timestamp |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (task_id)`
* **Foreign Keys**:
  * `assigned_worker_id REFERENCES users(user_id)`
  * `assigned_by_user_id REFERENCES users(user_id)`
  * `allocation_id REFERENCES order_allocations(allocation_id)`
  * `dispatch_id REFERENCES dispatches(dispatch_id)`
* **Unique Constraints / Indexes**:
  * `UNIQUE INDEX ix_worker_tasks_task_code (task_code)`
* **Candidate Keys**:
  * Key 1: `{task_id}`
  * Key 2: `{task_code}`

---

## 13. `worker_task_items`
* **Model File**: `backend/app/models/worker_task.py`
* **Table Name**: `worker_task_items`
* **Purpose**: Product checklist items inside a worker task.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `task_item_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique task checklist item ID |
| `task_id` | `BigInteger` | `BIGINT` | No | No | None | Parent worker task FK |
| `product_id` | `BigInteger` | `BIGINT` | No | No | None | Target product to pick/pack |
| `quantity` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Target quantity |
| `completed_quantity`| `Numeric(12, 2)`| `NUMERIC(12,2)` | No | No | `default=0` | Quantity picked/packed so far |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (task_item_id)`
* **Foreign Keys**:
  * `task_id REFERENCES worker_tasks(task_id)`
  * `product_id REFERENCES products(product_id)`
* **Candidate Keys**:
  * Key 1: `{task_item_id}`
  * Key 2: `{task_id, product_id}` (Business uniqueness)

---

## 14. `stock_transfers`
* **Model File**: `backend/app/models/stock_transfer.py`
* **Table Name**: `stock_transfers`
* **Purpose**: Inter-warehouse inventory transfers.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `transfer_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique transfer identifier |
| `source_location_id` | `BigInteger` | `BIGINT` | No | No | None | Origin warehouse |
| `destination_location_id`| `BigInteger`| `BIGINT` | No | No | None | Receiving warehouse |
| `product_id` | `BigInteger` | `BIGINT` | No | No | None | Transferred product |
| `quantity` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Number of units moved |
| `transfer_date` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Transfer initiation timestamp |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="PENDING"`| `PENDING`, `IN_TRANSIT`, `COMPLETED`, `CANCELLED` |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (transfer_id)`
* **Foreign Keys**:
  * `source_location_id REFERENCES locations(location_id)`
  * `destination_location_id REFERENCES locations(location_id)`
  * `product_id REFERENCES products(product_id)`
* **Candidate Keys**: `{transfer_id}`

---

## 15. `sales`
* **Model File**: `backend/app/models/sale.py`
* **Table Name**: `sales`
* **Purpose**: Retail point-of-sale customer sales transactions.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `sale_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique sale receipt identifier |
| `shop_id` | `BigInteger` | `BIGINT` | No | No | None | Retail shop reference |
| `sale_date` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Transaction timestamp |
| `total_amount` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Final payable amount |
| `customer_name` | `String(255)` | `VARCHAR(255)` | Yes | No | None | Customer full name |
| `customer_phone` | `String(50)` | `VARCHAR(50)` | Yes | No | None | Customer mobile contact |
| `payment_method` | `String(50)` | `VARCHAR(50)` | Yes | No | None | `CASH`, `UPI`, `CARD`, `OTHER` |
| `subtotal` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Items gross subtotal |
| `tax_amount` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Tax collected |
| `discount_amount` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | `default=0` | Discount applied |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="COMPLETED"`| `COMPLETED`, `CANCELLED`, `REFUNDED` |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (sale_id)`
* **Foreign Keys**:
  * `shop_id REFERENCES locations(location_id)`
* **Candidate Keys**: `{sale_id}`

---

## 16. `sale_items`
* **Model File**: `backend/app/models/sale.py`
* **Table Name**: `sale_items`
* **Purpose**: Line items purchased in a customer sale.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `sale_item_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique sale item ID |
| `sale_id` | `BigInteger` | `BIGINT` | No | No | None | Sale receipt FK |
| `product_id` | `BigInteger` | `BIGINT` | No | No | None | Purchased product FK |
| `quantity` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Quantity purchased |
| `unit_price` | `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Snapshot unit price charged |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (sale_item_id)`
* **Foreign Keys**:
  * `sale_id REFERENCES sales(sale_id)`
  * `product_id REFERENCES products(product_id)`
* **Candidate Keys**:
  * Key 1: `{sale_item_id}`
  * Key 2: `{sale_id, product_id}` (Business uniqueness)

---

## 17. `forecasts`
* **Model File**: `backend/app/models/forecast.py`
* **Table Name**: `forecasts`
* **Purpose**: Demand forecasting predictions calculated per shop, product, and forecast horizon.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `forecast_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique forecast run ID |
| `shop_id` | `BigInteger` | `BIGINT` | No | No | None | Shop reference |
| `product_id` | `BigInteger` | `BIGINT` | No | No | None | Product reference |
| `forecasted_demand`| `Numeric(12, 2)` | `NUMERIC(12,2)` | No | No | None | Projected demand quantity |
| `forecast_period` | `Date` | `DATE` | No | No | None | Target monthly period date |
| `model_used` | `String(100)` | `VARCHAR(100)` | No | No | None | Algorithm name (SMA, WMA, EMA, AUTO) |
| `generated_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Calculation timestamp |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (forecast_id)`
* **Foreign Keys**:
  * `shop_id REFERENCES locations(location_id)`
  * `product_id REFERENCES products(product_id)`
* **Candidate Keys**:
  * Key 1: `{forecast_id}`
  * Key 2: `{shop_id, product_id, forecast_period}` (Domain uniqueness per target month)

---

## 18. `alerts`
* **Model File**: `backend/app/models/alert.py`
* **Table Name**: `alerts`
* **Purpose**: System-generated alerts for low stock, stockouts, overdue dispatches, or dead inventory.

### Columns
| Column Name | SQLAlchemy Type | DB Type | Nullable | PK | Default / Server Default | Description |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `alert_id` | `PK_TYPE` (`BigInteger`) | `BIGINT` | No | **PK** | Autoincrement | Unique alert identifier |
| `location_id` | `BigInteger` | `BIGINT` | No | No | None | Associated location |
| `product_id` | `BigInteger` | `BIGINT` | Yes | No | None | Associated product (if product-specific) |
| `alert_type` | `String(100)` | `VARCHAR(100)` | No | No | None | e.g. `LOW_STOCK`, `OUT_OF_STOCK`, `TASK_OVERDUE` |
| `message` | `Text` | `TEXT` | No | No | None | Human-readable alert notification |
| `created_at` | `DateTime(timezone=True)` | `TIMESTAMPTZ` | No | No | `server_default=now()` | Time triggered |
| `status` | `String(50)` | `VARCHAR(50)` | No | No | `default="UNREAD"` | `UNREAD`, `READ`, `DISMISSED` |
| `user_id` | `BigInteger` | `BIGINT` | Yes | No | None | Specific target user (optional) |

### Constraints & Keys
* **Primary Key**: `PRIMARY KEY (alert_id)`
* **Foreign Keys**:
  * `location_id REFERENCES locations(location_id)`
  * `product_id REFERENCES products(product_id)`
  * `user_id REFERENCES users(user_id)`
* **Candidate Keys**: `{alert_id}`

---

## Summary of Relationships and Cardinalities
* `locations (1) ----< (N) users`
* `locations (1) ----< (N) inventory`
* `products (1) ----< (N) inventory`
* `locations (1) ----< (N) orders`
* `orders (1) ----< (N) order_items`
* `products (1) ----< (N) order_items`
* `order_items (1) ----< (N) order_allocations`
* `locations (1) ----< (N) order_allocations` [source warehouse]
* `order_allocations (1) ---- (1) stock_reservations`
* `orders (1) ----< (N) dispatches`
* `dispatches (1) ----< (N) dispatch_items`
* `order_allocations (1) ----< (N) dispatch_items`
* `products (1) ----< (N) dispatch_items`
* `users (1) ----< (N) worker_tasks` [worker]
* `users (1) ----< (N) worker_tasks` [manager]
* `worker_tasks (1) ----< (N) worker_task_items`
* `products (1) ----< (N) worker_task_items`
* `locations (1) ----< (N) stock_transfers` [source]
* `locations (1) ----< (N) stock_transfers` [destination]
* `products (1) ----< (N) stock_transfers`
* `locations (1) ----< (N) sales`
* `sales (1) ----< (N) sale_items`
* `products (1) ----< (N) sale_items`
* `locations (1) ----< (N) forecasts`
* `products (1) ----< (N) forecasts`
* `locations (1) ----< (N) alerts`
