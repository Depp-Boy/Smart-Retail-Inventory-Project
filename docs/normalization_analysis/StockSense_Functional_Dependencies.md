# StockSense Functional Dependency (FD) Analysis

This document identifies all functional dependencies (FDs) across all 16 relational tables in the StockSense PostgreSQL schema. Each dependency is classified by its source of authority:
1. **[CONSTRAINT]**: Guaranteed by declared database constraints (Primary Key, Unique Constraint, or Unique Index).
2. **[BUSINESS RULE]**: Implied by documented business logic and domain lifecycle rules.
3. **[DOMAIN ASSUMPTION]**: Natural real-world domain dependencies that may warrant schema refactoring or verification.

---

## 1. `locations`
* **Schema**: `locations(location_id, location_name, location_type, address, parent_location_id)`
* **Candidate Keys**: `{location_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{location\_id} \rightarrow \text{location\_name, location\_type, address, parent\_location\_id}$$
    *Determinant*: `location_id` (Primary Key).
    *Dependencies*: Every location ID uniquely determines its name, classification, physical address, and parent warehouse.
* **Partial Dependencies**: None (candidate key is single attribute).
* **Transitive Dependencies**: None (no non-prime attribute determines any other non-prime attribute; `location_type` does not determine `address`).

---

## 2. `users`
* **Schema**: `users(user_id, name, email, password_hash, role, location_id, phone)`
* **Candidate Keys**: `{user_id}`, `{email}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{user\_id} \rightarrow \text{name, email, password\_hash, role, location\_id, phone}$$
    *Determinant*: `user_id` (Primary Key).
  * **FD2** [CONSTRAINT]:
    $$\text{email} \rightarrow \text{user\_id, name, password\_hash, role, location\_id, phone}$$
    *Determinant*: `email` (Enforced by `UNIQUE INDEX ix_users_email`).
* **Partial Dependencies**: None (all candidate keys are single attributes).
* **Transitive Dependencies**: None (determinants are both candidate superkeys).

---

## 3. `products`
* **Schema**: `products(product_id, product_name, category, unit, price, reorder_threshold, sku, cost_price, description, storage_conditions)`
* **Candidate Keys**: `{product_id}`, `{sku}` (when SKU is populated)
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{product\_id} \rightarrow \text{product\_name, category, unit, price, reorder\_threshold, sku, cost\_price, description, storage\_conditions}$$
    *Determinant*: `product_id` (Primary Key).
  * **FD2** [CONSTRAINT]:
    $$\text{sku} \rightarrow \text{product\_id, product\_name, category, unit, price, reorder\_threshold, cost\_price, description, storage\_conditions}$$
    *Determinant*: `sku` (Enforced by `UNIQUE INDEX ix_products_sku`).
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None (category is a descriptive tag; it does not functionally determine `storage_conditions` or `price`).

---

## 4. `inventory`
* **Schema**: `inventory(inventory_id, location_id, product_id, quantity, reserved_quantity, last_updated)`
* **Candidate Keys**: `{inventory_id}`, `{location_id, product_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{inventory\_id} \rightarrow \text{location\_id, product\_id, quantity, reserved\_quantity, last\_updated}$$
    *Determinant*: `inventory_id` (Primary Key).
  * **FD2** [CONSTRAINT]:
    $$\text{(location\_id, product\_id)} \rightarrow \text{inventory\_id, quantity, reserved\_quantity, last\_updated}$$
    *Determinant*: `{location_id, product_id}` (Enforced by `UNIQUE CONSTRAINT uq_location_product`).
* **Partial Dependencies**: **NONE**!
  * Neither $\text{location\_id} \rightarrow \text{quantity}$ nor $\text{product\_id} \rightarrow \text{quantity}$ holds. The quantity and reserved quantity exist strictly at the intersection of a location and a product.
* **Transitive Dependencies**: None.

---

## 5. `shop_warehouse`
* **Schema**: `shop_warehouse(relationship_id, shop_id, warehouse_id, is_preferred, priority)`
* **Candidate Keys**: `{relationship_id}`, `{shop_id, warehouse_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{relationship\_id} \rightarrow \text{shop\_id, warehouse\_id, is\_preferred, priority}$$
    *Determinant*: `relationship_id` (Primary Key).
  * **FD2** [BUSINESS RULE]:
    $$\text{(shop\_id, warehouse\_id)} \rightarrow \text{relationship\_id, is\_preferred, priority}$$
    *Determinant*: `{shop_id, warehouse_id}`. A given shop and warehouse pair represents a unique association link in the distribution network.
* **Partial Dependencies**: None (priority and preferred status depend on the specific link between the shop and warehouse).
* **Transitive Dependencies**: None.

---

## 6. `orders`
* **Schema**: `orders(order_id, shop_id, order_date, status, total_amount, expected_delivery)`
* **Candidate Keys**: `{order_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{order\_id} \rightarrow \text{shop\_id, order\_date, status, total\_amount, expected\_delivery}$$
    *Determinant*: `order_id` (Primary Key).
* **Derived Dependency Consideration**:
  * `total_amount` is a derived financial attribute representing $\sum (\text{item.quantity\_requested} \times \text{item.price})$. However, within the `orders` relation itself, no non-key attribute functionally determines other attributes.
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 7. `order_items`
* **Schema**: `order_items(order_item_id, order_id, product_id, quantity_requested, quantity_allocated)`
* **Candidate Keys**: `{order_item_id}`, `{order_id, product_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{order\_item\_id} \rightarrow \text{order\_id, product\_id, quantity\_requested, quantity\_allocated}$$
    *Determinant*: `order_item_id` (Primary Key).
  * **FD2** [BUSINESS RULE]:
    $$\text{(order\_id, product\_id)} \rightarrow \text{order\_item\_id, quantity\_requested, quantity\_allocated}$$
    *Determinant*: `{order_id, product_id}` (An order contains a specific product at most once as a distinct line item).
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 8. `order_allocations`
* **Schema**: `order_allocations(allocation_id, order_item_id, source_location_id, allocated_quantity, status)`
* **Candidate Keys**: `{allocation_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{allocation\_id} \rightarrow \text{order\_item\_id, source\_location\_id, allocated\_quantity, status}$$
    *Determinant*: `allocation_id` (Primary Key).
  * **FD2** [BUSINESS RULE] (For non-split fulfillment):
    $$\text{order\_item\_id} \rightarrow \text{allocation\_id, source\_location\_id, allocated\_quantity, status}$$
    *Note*: In simple single-warehouse fulfillment, each order item has exactly one allocation. In split fulfillment scenarios, multiple warehouses may fulfill parts of an item, meaning `{order_item_id, source_location_id}` forms the operational key.
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 9. `stock_reservations`
* **Schema**: `stock_reservations(reservation_id, allocation_id, quantity_reserved, reserved_at, expires_at, status)`
* **Candidate Keys**: `{reservation_id}`, `{allocation_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{reservation\_id} \rightarrow \text{allocation\_id, quantity\_reserved, reserved\_at, expires\_at, status}$$
    *Determinant*: `reservation_id` (Primary Key).
  * **FD2** [BUSINESS RULE]:
    $$\text{allocation\_id} \rightarrow \text{reservation\_id, quantity\_reserved, reserved\_at, expires\_at, status}$$
    *Determinant*: `allocation_id`. In StockSense, an allocation has a 1-to-1 operational lifecycle with its active inventory hold.
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 10. `dispatches`
* **Schema**: `dispatches(dispatch_id, dispatch_code, order_id, source_location_id, created_by_user_id, status, dispatch_date, tracking_reference, notes, created_at)`
* **Candidate Keys**: `{dispatch_id}`, `{dispatch_code}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{dispatch\_id} \rightarrow \text{dispatch\_code, order\_id, source\_location\_id, created\_by\_user\_id, status, dispatch\_date, tracking\_reference, notes, created\_at}$$
    *Determinant*: `dispatch_id` (Primary Key).
  * **FD2** [CONSTRAINT]:
    $$\text{dispatch\_code} \rightarrow \text{dispatch\_id, order\_id, source\_location\_id, created\_by\_user\_id, status, dispatch\_date, tracking\_reference, notes, created\_at}$$
    *Determinant*: `dispatch_code` (Enforced by `UNIQUE INDEX ix_dispatches_dispatch_code`).
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 11. `dispatch_items` *(CRITICAL NORMALIZATION CASE)*
* **Schema**: `dispatch_items(dispatch_item_id, dispatch_id, allocation_id, product_id, quantity)`
* **Candidate Keys**: `{dispatch_item_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{dispatch\_item\_id} \rightarrow \text{dispatch\_id, allocation\_id, product\_id, quantity}$$
    *Determinant*: `dispatch_item_id` (Primary Key).
  * **FD2** [BUSINESS RULE & SCHEMA CHAIN]:
    $$\text{allocation\_id} \rightarrow \text{product\_id}$$
    *Determinant*: `allocation_id` (Non-key attribute).
    *Proof*: Every `allocation_id` references `order_allocations(allocation_id)`. Every allocation record references exactly one `order_item_id` in `order_items`, and every `order_item_id` is for exactly one `product_id`.
    Therefore, the mapping from `allocation_id` to `product_id` is functional and invariant.
* **Partial Dependencies**: None (primary key is single attribute `dispatch_item_id`).
* **Transitive Dependencies**: **YES! (3NF Violation)**
  $$\text{dispatch\_item\_id} \rightarrow \text{allocation\_id} \rightarrow \text{product\_id}$$
  Here, non-prime attribute `allocation_id` functionally determines another non-prime attribute `product_id`, while `allocation_id` is NOT a superkey of `dispatch_items`.
  *Anomalies*: Redundant storage of `product_id`, risk of update/insert anomalies where `dispatch_items.product_id` contradicts `order_items.product_id`.

---

## 12. `worker_tasks`
* **Schema**: `worker_tasks(task_id, task_code, assigned_worker_id, assigned_by_user_id, allocation_id, dispatch_id, task_type, priority, status, due_at, instructions, created_at, completed_at)`
* **Candidate Keys**: `{task_id}`, `{task_code}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{task\_id} \rightarrow \text{task\_code, assigned\_worker\_id, assigned\_by\_user\_id, allocation\_id, dispatch\_id, task\_type, priority, status, due\_at, instructions, created\_at, completed\_at}$$
    *Determinant*: `task_id` (Primary Key).
  * **FD2** [CONSTRAINT]:
    $$\text{task\_code} \rightarrow \text{task\_id, assigned\_worker\_id, assigned\_by\_user\_id, allocation\_id, dispatch\_id, task\_type, priority, status, due\_at, instructions, created\_at, completed\_at}$$
    *Determinant*: `task_code` (Enforced by `UNIQUE INDEX ix_worker_tasks_task_code`).
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 13. `worker_task_items`
* **Schema**: `worker_task_items(task_item_id, task_id, product_id, quantity, completed_quantity)`
* **Candidate Keys**: `{task_item_id}`, `{task_id, product_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{task\_item\_id} \rightarrow \text{task\_id, product\_id, quantity, completed\_quantity}$$
    *Determinant*: `task_item_id` (Primary Key).
  * **FD2** [BUSINESS RULE]:
    $$\text{(task\_id, product\_id)} \rightarrow \text{task\_item\_id, quantity, completed\_quantity}$$
    *Determinant*: `{task_id, product_id}`.
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 14. `stock_transfers`
* **Schema**: `stock_transfers(transfer_id, source_location_id, destination_location_id, product_id, quantity, transfer_date, status)`
* **Candidate Keys**: `{transfer_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{transfer\_id} \rightarrow \text{source\_location\_id, destination\_location\_id, product\_id, quantity, transfer\_date, status}$$
    *Determinant*: `transfer_id` (Primary Key).
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 15. `sales` *(CUSTOMER DENORMALIZATION CASE)*
* **Schema**: `sales(sale_id, shop_id, sale_date, total_amount, customer_name, customer_phone, payment_method, subtotal, tax_amount, discount_amount, status)`
* **Candidate Keys**: `{sale_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{sale\_id} \rightarrow \text{shop\_id, sale\_date, total\_amount, customer\_name, customer\_phone, payment\_method, subtotal, tax\_amount, discount\_amount, status}$$
    *Determinant*: `sale_id` (Primary Key).
  * **FD2** [DOMAIN ASSUMPTION]:
    $$\text{customer\_phone} \rightarrow \text{customer\_name}$$
    *Determinant*: `customer_phone` (Non-key attribute).
    *Context*: In retail point-of-sale systems, if customer phone number uniquely identifies the customer entity, storing `customer_name` directly in `sales` causes a transitive dependency:
    $$\text{sale\_id} \rightarrow \text{customer\_phone} \rightarrow \text{customer\_name}$$
  * **FD3** [CALCULATED CONSTRAINT]:
    $$\text{(subtotal, tax\_amount, discount\_amount)} \rightarrow \text{total\_amount}$$
    $$\text{where } \text{total\_amount} = \text{subtotal} + \text{tax\_amount} - \text{discount\_amount}$$
* **Partial Dependencies**: None.
* **Transitive Dependencies**: `sale_id → customer_phone → customer_name` (Violates 3NF if customer phone is treated as a unique customer identifier).

---

## 16. `sale_items`
* **Schema**: `sale_items(sale_item_id, sale_id, product_id, quantity, unit_price)`
* **Candidate Keys**: `{sale_item_id}`, `{sale_id, product_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{sale\_item\_id} \rightarrow \text{sale\_id, product\_id, quantity, unit\_price}$$
    *Determinant*: `sale_item_id` (Primary Key).
  * **FD2** [BUSINESS RULE]:
    $$\text{(sale\_id, product\_id)} \rightarrow \text{sale\_item\_id, quantity, unit\_price}$$
    *Determinant*: `{sale_id, product_id}`.
* **Note on Unit Price**: Does $\text{product\_id} \rightarrow \text{unit\_price}$? **NO!** `unit_price` in `sale_items` is an immutable historical price snapshot at the moment of sale. The catalog price in `products.price` changes over time.
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 17. `forecasts`
* **Schema**: `forecasts(forecast_id, shop_id, product_id, forecasted_demand, forecast_period, model_used, generated_at)`
* **Candidate Keys**: `{forecast_id}`, `{shop_id, product_id, forecast_period}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{forecast\_id} \rightarrow \text{shop\_id, product\_id, forecasted\_demand, forecast\_period, model\_used, generated\_at}$$
    *Determinant*: `forecast_id` (Primary Key).
  * **FD2** [BUSINESS RULE]:
    $$\text{(shop\_id, product\_id, forecast\_period)} \rightarrow \text{forecast\_id, forecasted\_demand, model\_used, generated\_at}$$
    *Determinant*: `{shop_id, product_id, forecast_period}`. For a given retail shop, product, and target monthly period, exactly one active forecast prediction exists.
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## 18. `alerts`
* **Schema**: `alerts(alert_id, location_id, product_id, alert_type, message, created_at, status, user_id)`
* **Candidate Keys**: `{alert_id}`
* **Functional Dependencies**:
  * **FD1** [CONSTRAINT]:
    $$\text{alert\_id} \rightarrow \text{location\_id, product\_id, alert\_type, message, created\_at, status, user\_id}$$
    *Determinant*: `alert_id` (Primary Key).
* **Partial Dependencies**: None.
* **Transitive Dependencies**: None.

---

## Summary of Functional Dependency Classifications

| Table | Primary FD (FD1) | Secondary FD (FD2) | Tertiary FD (FD3) | Type of Candidate Key |
| :--- | :--- | :--- | :--- | :--- |
| `locations` | `location_id → all` | — | — | Single |
| `users` | `user_id → all` | `email → all` | — | Single (Dual) |
| `products` | `product_id → all` | `sku → all` | — | Single (Dual) |
| `inventory` | `inventory_id → all` | `(location_id, product_id) → all` | — | Single & Composite |
| `shop_warehouse` | `relationship_id → all` | `(shop_id, warehouse_id) → all` | — | Single & Composite |
| `orders` | `order_id → all` | — | — | Single |
| `order_items` | `order_item_id → all` | `(order_id, product_id) → all` | — | Single & Composite |
| `order_allocations` | `allocation_id → all` | `order_item_id → all` (single WH) | — | Single |
| `stock_reservations`| `reservation_id → all`| `allocation_id → all` | — | Single (Dual) |
| `dispatches` | `dispatch_id → all` | `dispatch_code → all` | — | Single (Dual) |
| `dispatch_items` | `dispatch_item_id → all` | `allocation_id → product_id` *(Violation)* | — | Single (Transitive FD) |
| `worker_tasks` | `task_id → all` | `task_code → all` | — | Single (Dual) |
| `worker_task_items`| `task_item_id → all`| `(task_id, product_id) → all` | — | Single & Composite |
| `stock_transfers` | `transfer_id → all` | — | — | Single |
| `sales` | `sale_id → all` | `customer_phone → customer_name` *(Violation)* | `(subtotal, tax, disc) → total` | Single (Transitive FD) |
| `sale_items` | `sale_item_id → all` | `(sale_id, product_id) → all` | — | Single & Composite |
| `forecasts` | `forecast_id → all` | `(shop_id, product_id, period) → all` | — | Single & Composite |
| `alerts` | `alert_id → all` | — | — | Single |
