# StockSense Database Normalization Analysis & Decomposition Report

This document delivers a formal normalization assessment (1NF, 2NF, 3NF, BCNF) for every relational table in the StockSense database, identifies normalization violations, provides formal lossless-join decompositions, and presents a complete normalization summary matrix.

---

## 1. Normalization Fundamentals & Definitions
* **First Normal Form (1NF)**: A relation is in 1NF if and only if all domain values are atomic (scalar values, no multi-valued attributes) and there are no repeating groups.
* **Second Normal Form (2NF)**: A relation is in 2NF if and only if it is in 1NF and every non-prime attribute is fully functionally dependent on every candidate key (i.e. no partial dependencies on proper subsets of any candidate key). Relations with single-column candidate keys are automatically in 2NF.
* **Third Normal Form (3NF)**: A relation is in 3NF if and only if it is in 2NF and for every functional dependency $X \rightarrow A$, either $X$ is a superkey or $A$ is a prime attribute (i.e. no non-prime attribute is transitively dependent on a candidate key).
* **Boyce-Codd Normal Form (BCNF)**: A relation is in BCNF if and only if for every non-trivial functional dependency $X \rightarrow A$, $X$ is a superkey (strictly eliminates all determinant anomalies, even for overlapping candidate keys).

---

## 2. Table-by-Table Normalization Assessment

### 2.1 `locations`
* **Attributes**: `location_id`, `location_name`, `location_type`, `address`, `parent_location_id`
* **Candidate Keys**: `{location_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied. Every column contains atomic scalar values.
  * **2NF**: ✓ Satisfied. Primary key is a single attribute (`location_id`); no partial dependencies can exist.
  * **3NF**: ✓ Satisfied. No non-prime attribute transitively determines another non-prime attribute.
  * **BCNF**: ✓ Satisfied. The only determinant is `location_id`, which is a superkey.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.2 `users`
* **Attributes**: `user_id`, `name`, `email`, `password_hash`, `role`, `location_id`, `phone`
* **Candidate Keys**: `{user_id}`, `{email}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied. Both candidate keys are single attributes; no partial dependencies.
  * **3NF**: ✓ Satisfied. In both FD1 (`user_id → all`) and FD2 (`email → all`), the determinant is a candidate key.
  * **BCNF**: ✓ Satisfied. Every determinant is a superkey.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.3 `products`
* **Attributes**: `product_id`, `product_name`, `category`, `unit`, `price`, `reorder_threshold`, `sku`, `cost_price`, `description`, `storage_conditions`
* **Candidate Keys**: `{product_id}`, `{sku}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied. All candidate keys are single-column.
  * **3NF**: ✓ Satisfied. Determinants (`product_id`, `sku`) are superkeys.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.4 `inventory`
* **Attributes**: `inventory_id`, `location_id`, `product_id`, `quantity`, `reserved_quantity`, `last_updated`
* **Candidate Keys**:
  * $K_1 = \{\text{inventory\_id}\}$
  * $K_2 = \{\text{location\_id, product\_id}\}$ (Composite candidate key)
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied. For $K_2 = \{\text{location\_id, product\_id}\}$, neither $\text{location\_id} \rightarrow \text{quantity}$ nor $\text{product\_id} \rightarrow \text{quantity}$ holds. Stock exists only for the combination of location and product. Hence, full functional dependency is maintained.
  * **3NF**: ✓ Satisfied. Both determinants are superkeys.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.5 `shop_warehouse`
* **Attributes**: `relationship_id`, `shop_id`, `warehouse_id`, `is_preferred`, `priority`
* **Candidate Keys**: $K_1 = \{\text{relationship\_id}\}$, $K_2 = \{\text{shop\_id, warehouse\_id}\}$
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.6 `orders`
* **Attributes**: `order_id`, `shop_id`, `order_date`, `status`, `total_amount`, `expected_delivery`
* **Candidate Keys**: `{order_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.7 `order_items`
* **Attributes**: `order_item_id`, `order_id`, `product_id`, `quantity_requested`, `quantity_allocated`
* **Candidate Keys**: $K_1 = \{\text{order\_item\_id}\}$, $K_2 = \{\text{order\_id, product\_id}\}$
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied. Both requested and allocated quantities depend on the specific product within the order.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.8 `order_allocations`
* **Attributes**: `allocation_id`, `order_item_id`, `source_location_id`, `allocated_quantity`, `status`
* **Candidate Keys**: `{allocation_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.9 `stock_reservations`
* **Attributes**: `reservation_id`, `allocation_id`, `quantity_reserved`, `reserved_at`, `expires_at`, `status`
* **Candidate Keys**: `{reservation_id}`, `{allocation_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.10 `dispatches`
* **Attributes**: `dispatch_id`, `dispatch_code`, `order_id`, `source_location_id`, `created_by_user_id`, `status`, `dispatch_date`, `tracking_reference`, `notes`, `created_at`
* **Candidate Keys**: `{dispatch_id}`, `{dispatch_code}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.11 `dispatch_items` *(NORMALIZATION VIOLATION IDENTIFIED)*
* **Attributes**: `dispatch_item_id`, `dispatch_id`, `allocation_id`, `product_id`, `quantity`
* **Candidate Keys**: `{dispatch_item_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied. All attribute values are atomic.
  * **2NF**: ✓ Satisfied. The primary key is single-attribute (`dispatch_item_id`), so no partial dependencies exist.
  * **3NF**: **✗ VIOLATED**.
    * *Violation Reason*: There is a transitive dependency:
      $$\text{dispatch\_item\_id} \rightarrow \text{allocation\_id} \rightarrow \text{product\_id}$$
    * The attribute `allocation_id` is a non-prime attribute that functionally determines another non-prime attribute `product_id` ($\text{allocation\_id} \rightarrow \text{product\_id}$).
    * `allocation_id` is NOT a superkey of `dispatch_items`.
  * **BCNF**: **✗ VIOLATED**. The determinant `allocation_id` is not a superkey.
* **Decomposition**:
  * **Original Relation**: `dispatch_items(dispatch_item_id, dispatch_id, allocation_id, product_id, quantity)`
  * **Violating Dependency**: $\text{allocation\_id} \rightarrow \text{product\_id}$
  * **Decomposed Relations**:
    1. `dispatch_items_normalized(dispatch_item_id, dispatch_id, allocation_id, quantity)`
       * Primary Key: `dispatch_item_id`
       * Foreign Keys: `dispatch_id REFERENCES dispatches(dispatch_id)`, `allocation_id REFERENCES order_allocations(allocation_id)`
    2. `allocation_product_lookup` (Already satisfied by existing `order_allocations` $\bowtie$ `order_items`):
       * `order_allocations(allocation_id, order_item_id, ...)`
       * `order_items(order_item_id, product_id, ...)`
  * **Achieved Normal Form**: **BCNF** (Lossless-join decomposition, removes redundancy of `product_id` in `dispatch_items`).

---

### 2.12 `worker_tasks`
* **Attributes**: `task_id`, `task_code`, `assigned_worker_id`, `assigned_by_user_id`, `allocation_id`, `dispatch_id`, `task_type`, `priority`, `status`, `due_at`, `instructions`, `created_at`, `completed_at`
* **Candidate Keys**: `{task_id}`, `{task_code}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.13 `worker_task_items`
* **Attributes**: `task_item_id`, `task_id`, `product_id`, `quantity`, `completed_quantity`
* **Candidate Keys**: $K_1 = \{\text{task\_item\_id}\}$, $K_2 = \{\text{task\_id, product\_id}\}$
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.14 `stock_transfers`
* **Attributes**: `transfer_id`, `source_location_id`, `destination_location_id`, `product_id`, `quantity`, `transfer_date`, `status`
* **Candidate Keys**: `{transfer_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.15 `sales` *(CUSTOMER DENORMALIZATION CASE)*
* **Attributes**: `sale_id`, `shop_id`, `sale_date`, `total_amount`, `customer_name`, `customer_phone`, `payment_method`, `subtotal`, `tax_amount`, `discount_amount`, `status`
* **Candidate Keys**: `{sale_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: **✗ VIOLATED** (Under customer entity semantics).
    * *Violation Reason*: In retail sales management, if customer telephone number uniquely identifies a customer:
      $$\text{customer\_phone} \rightarrow \text{customer\_name}$$
    * There is a transitive dependency:
      $$\text{sale\_id} \rightarrow \text{customer\_phone} \rightarrow \text{customer\_name}$$
    * Non-prime attribute `customer_phone` determines non-prime attribute `customer_name`, and `customer_phone` is not a superkey of `sales`.
    * This causes update anomalies (if a customer updates their name, multiple sale records must be updated) and insertion anomalies (cannot store a customer without a sale).
  * **BCNF**: **✗ VIOLATED**.
* **Decomposition**:
  * **Original Relation**: `sales(sale_id, shop_id, sale_date, total_amount, customer_name, customer_phone, payment_method, subtotal, tax_amount, discount_amount, status)`
  * **Violating Dependency**: $\text{customer\_phone} \rightarrow \text{customer\_name}$
  * **Decomposed Relations**:
    1. `sales_normalized(sale_id, shop_id, sale_date, total_amount, customer_phone, payment_method, subtotal, tax_amount, discount_amount, status)`
       * Primary Key: `sale_id`
       * Foreign Key: `customer_phone REFERENCES customers(customer_phone)`
    2. `customers(customer_phone, customer_name)`
       * Primary Key: `customer_phone`
  * **Achieved Normal Form**: **BCNF** (Lossless-join, dependency-preserving decomposition).

---

### 2.16 `sale_items`
* **Attributes**: `sale_item_id`, `sale_id`, `product_id`, `quantity`, `unit_price`
* **Candidate Keys**: $K_1 = \{\text{sale\_item\_id}\}$, $K_2 = \{\text{sale\_id, product\_id}\}$
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied. (Note: `unit_price` is an immutable historical snapshot, not functionally determined by `product_id`).
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.17 `forecasts`
* **Attributes**: `forecast_id`, `shop_id`, `product_id`, `forecasted_demand`, `forecast_period`, `model_used`, `generated_at`
* **Candidate Keys**: $K_1 = \{\text{forecast\_id}\}$, $K_2 = \{\text{shop\_id, product\_id, forecast\_period}\}$
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

### 2.18 `alerts`
* **Attributes**: `alert_id`, `location_id`, `product_id`, `alert_type`, `message`, `created_at`, `status`, `user_id`
* **Candidate Keys**: `{alert_id}`
* **Assessment**:
  * **1NF**: ✓ Satisfied.
  * **2NF**: ✓ Satisfied.
  * **3NF**: ✓ Satisfied.
  * **BCNF**: ✓ Satisfied.
* **Decomposition**: None required. Relation is in BCNF.

---

## 3. Academic Canonical Normalization Case: The Replenishment Order Universal Relation (UNF $\rightarrow$ 1NF $\rightarrow$ 2NF $\rightarrow$ 3NF $\rightarrow$ BCNF)

To demonstrate the full stepwise normalization trajectory (1NF and 2NF partial dependency elimination) as taught in academic DBMS curricula:

### 3.1 Un-normalized Form (UNF)
Consider a consolidated replenishment order document with repeating item groups:
```
UNF_REPLENISHMENT_ORDER (
    order_id, 
    shop_id, 
    shop_name, 
    shop_address, 
    order_date, 
    { product_id, product_name, category, unit, unit_price, quantity_requested, quantity_allocated }
)
```

---

### 3.2 Conversion to First Normal Form (1NF)
Eliminate repeating groups by expanding tuples so every attribute is atomic, creating a composite primary key:
$$\text{ORDER\_1NF}(\underline{\text{order\_id}}, \underline{\text{product\_id}}, \text{shop\_id}, \text{shop\_name}, \text{shop\_address}, \text{order\_date}, \text{product\_name}, \text{category}, \text{unit}, \text{unit\_price}, \text{quantity\_requested}, \text{quantity\_allocated})$$

#### Functional Dependencies in 1NF:
* **FD1** (Full Key Dependency):
  $$\{\text{order\_id, product\_id}\} \rightarrow \{\text{quantity\_requested, quantity\_allocated}\}$$
* **FD2** (Partial Dependency on `order_id`):
  $$\text{order\_id} \rightarrow \{\text{shop\_id, shop\_name, shop\_address, order\_date}\}$$
* **FD3** (Partial Dependency on `product_id`):
  $$\text{product\_id} \rightarrow \{\text{product\_name, category, unit, unit\_price}\}$$
* **FD4** (Transitive Dependency):
  $$\text{shop\_id} \rightarrow \{\text{shop\_name, shop\_address}\}$$

> **1NF Assessment**: Violates 2NF because non-prime attributes depend on proper subsets of the primary key (`order_id` alone and `product_id` alone).

---

### 3.3 Conversion to Second Normal Form (2NF)
Remove partial dependencies by decomposing into relations where each non-prime attribute is fully dependent on its primary key:

1. **`ORDERS_2NF`** (from FD2):
   $$\underline{\text{order\_id}} \rightarrow \{\text{shop\_id}, \text{shop\_name}, \text{shop\_address}, \text{order\_date}\}$$
   *PK*: `order_id`
2. **`PRODUCTS_2NF`** (from FD3):
   $$\underline{\text{product\_id}} \rightarrow \{\text{product\_name}, \text{category}, \text{unit}, \text{unit\_price}\}$$
   *PK*: `product_id`
3. **`ORDER_ITEMS_2NF`** (from FD1):
   $$\{\underline{\text{order\_id}}, \underline{\text{product\_id}}\} \rightarrow \{\text{quantity\_requested}, \text{quantity\_allocated}\}$$
   *PK*: `(order_id, product_id)`
   *FKs*: `order_id REFERENCES orders(order_id)`, `product_id REFERENCES products(product_id)`

> **2NF Assessment**: `ORDER_ITEMS_2NF` and `PRODUCTS_2NF` are in 3NF. However, `ORDERS_2NF` violates 3NF due to the transitive dependency: $\text{order\_id} \rightarrow \text{shop\_id} \rightarrow \{\text{shop\_name, shop\_address}\}$.

---

### 3.4 Conversion to Third Normal Form (3NF) & BCNF
Remove the transitive dependency $\text{shop\_id} \rightarrow \{\text{shop\_name, shop\_address}\}$ from `ORDERS_2NF`:

1. **`orders`**:
   $$\underline{\text{order\_id}} \rightarrow \text{shop\_id, order\_date}$$
   *PK*: `order_id` | *FK*: `shop_id REFERENCES locations(location_id)`
2. **`locations` (Shops)**:
   $$\underline{\text{shop\_id}} \rightarrow \text{shop\_name, shop\_address}$$
   *PK*: `shop_id`
3. **`products`**:
   $$\underline{\text{product\_id}} \rightarrow \text{product\_name, category, unit, unit\_price}$$
   *PK*: `product_id`
4. **`order_items`**:
   $$\{\underline{\text{order\_id}}, \underline{\text{product\_id}}\} \rightarrow \text{quantity\_requested, quantity\_allocated}$$
   *PK*: `(order_id, product_id)`

> **Result**: Decomposed relations achieve **3NF** and **BCNF**. This matches the production schema of StockSense!

---

## 4. Final Normalization Matrix

The following matrix summarizes the compliance status of every PostgreSQL table in StockSense:

| # | Relation Name | 1NF | 2NF | 3NF | BCNF | Normalization Status & Remarks |
| :-: | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | **`locations`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Single PK determinant. |
| 2 | **`users`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Both `user_id` and `email` are superkeys. |
| 3 | **`products`** | ✓ | ✓ | ✓ | ✓ | In BCNF. `product_id` and `sku` are candidate superkeys. |
| 4 | **`inventory`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Full dependency on `(location_id, product_id)`. |
| 5 | **`shop_warehouse`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Dual candidate keys (`relationship_id`, `{shop_id, warehouse_id}`). |
| 6 | **`orders`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Normalized header relation. |
| 7 | **`order_items`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Full dependency on `(order_id, product_id)`. |
| 8 | **`order_allocations`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Single PK determinant. |
| 9 | **`stock_reservations`** | ✓ | ✓ | ✓ | ✓ | In BCNF. 1-to-1 operational lifecycle with allocation. |
| 10 | **`dispatches`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Both `dispatch_id` and `dispatch_code` are superkeys. |
| 11 | **`dispatch_items`** | ✓ | ✓ | **✗** | **✗** | **Violates 3NF/BCNF** due to transitive FD: `allocation_id → product_id`. Decomposing removes `product_id`. |
| 12 | **`worker_tasks`** | ✓ | ✓ | ✓ | ✓ | In BCNF. `task_id` and `task_code` are superkeys. |
| 13 | **`worker_task_items`**| ✓ | ✓ | ✓ | ✓ | In BCNF. Full dependency on `(task_id, product_id)`. |
| 14 | **`stock_transfers`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Single PK determinant. |
| 15 | **`sales`** | ✓ | ✓ | **✗** | **✗** | **Violates 3NF/BCNF** if `customer_phone → customer_name` holds. Decomposes into `sales` + `customers`. |
| 16 | **`sale_items`** | ✓ | ✓ | ✓ | ✓ | In BCNF. `unit_price` is a historical snapshot, not catalog FD. |
| 17 | **`forecasts`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Full dependency on `(shop_id, product_id, forecast_period)`. |
| 18 | **`alerts`** | ✓ | ✓ | ✓ | ✓ | In BCNF. Single PK determinant. |

* **Matrix Legend**:
  * ✓ = Satisfies normal form
  * ✗ = Violates normal form
  * N/A = Not applicable
  * ? = Insufficient evidence
