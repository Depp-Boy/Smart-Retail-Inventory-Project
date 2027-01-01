import api from './api';

function getCurrentWarehouseId() {
  try {
    const saved = localStorage.getItem('stocksense_user');
    if (saved) {
      const u = JSON.parse(saved);
      return Number(u.locationId) || 1;
    }
  } catch {
    // fallback
  }
  return 1;
}

function formatOrderNumber(orderId) {
  if (orderId === undefined || orderId === null) return 'RO-000';
  return `RO-${String(orderId).padStart(3, '0')}`;
}

function formatProductLabel(productId, productName) {
  const cleanName = productName && !/^Product\s*[#-]/i.test(productName)
    ? productName
    : null;
  if (productId && cleanName) return `#${productId} — ${cleanName}`;
  if (cleanName) return cleanName;
  if (productId) return `#${productId} — Catalog Item`;
  return 'Catalog Item';
}

function safeFormatDate(val) {
  if (!val) return null;
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

function mapOrderStatusToUi(raw) {
  const s = (raw || 'PENDING').toUpperCase();
  if (['FULFILLED', 'DELIVERED', 'COMPLETED'].includes(s)) return 'Delivered';
  if (['DISPATCHED', 'SHIPPED', 'IN_TRANSIT'].includes(s)) return 'Dispatched';
  if (['PARTIALLY_ALLOCATED', 'PARTIALLY_FULFILLED'].includes(s)) return 'Partially Allocated';
  if (['ACCEPTED', 'ALLOCATED', 'PROCESSING', 'PACKING', 'PACKED'].includes(s)) return 'Accepted';
  if (s === 'CANCELLED') return 'Rejected';
  if (s === 'REJECTED') return 'Rejected';
  return 'Pending';
}

function mapDispatchStatusToUi(raw) {
  const s = (raw || 'PACKING').toUpperCase();
  if (s === 'READY') return 'Ready for Dispatch';
  if (s === 'IN_TRANSIT') return 'In Transit';
  if (s === 'DELIVERED') return 'Delivered';
  return 'Staged';
}

const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#6366f1'];

export const warehouseService = {
  // --- Dashboard ---
  async getDashboardSummary() {
    const whId = getCurrentWarehouseId();

    const [summaryRes, inventoryRes, ordersRes, dispatchesRes, locRes, productsRes] = await Promise.allSettled([
      api.inventory.getSummary(whId),
      api.inventory.listByLocation(whId, { limit: 100 }),
      api.orders.list({ limit: 100 }),
      api.dispatches.list({ warehouse_id: whId, limit: 100 }),
      api.locations.getById(whId),
      api.products.list({ limit: 100 }),
    ]);

    const summary = summaryRes.status === 'fulfilled' ? summaryRes.value : null;
    const inventory = inventoryRes.status === 'fulfilled' && Array.isArray(inventoryRes.value)
      ? inventoryRes.value
      : [];
    const orders = ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value)
      ? ordersRes.value
      : [];
    const dispatches = dispatchesRes.status === 'fulfilled' && Array.isArray(dispatchesRes.value)
      ? dispatchesRes.value
      : [];
    const location = locRes.status === 'fulfilled' ? locRes.value : null;
    const products = productsRes.status === 'fulfilled' && Array.isArray(productsRes.value)
      ? productsRes.value
      : [];

    const prodMap = new Map(products.map((p) => [Number(p.product_id), p]));

    const totalProducts = summary?.total_products_count ?? inventory.length;
    const totalStock = summary?.total_physical_quantity !== undefined && summary?.total_physical_quantity !== null
      ? Number(summary.total_physical_quantity)
      : inventory.reduce((s, i) => s + Number(i.quantity || 0), 0);
    const reservedStock = summary?.total_reserved_quantity !== undefined && summary?.total_reserved_quantity !== null
      ? Number(summary.total_reserved_quantity)
      : inventory.reduce((s, i) => s + Number(i.reserved_quantity || 0), 0);
    const availableStock = summary?.total_available_quantity !== undefined && summary?.total_available_quantity !== null
      ? Number(summary.total_available_quantity)
      : Math.max(0, totalStock - reservedStock);

    const incomingRequests = orders.filter((o) =>
      ['PENDING', 'PARTIALLY_ALLOCATED', 'PROCESSING'].includes((o.status || '').toUpperCase())
    );
    const incomingRequestsCount = orders.filter((o) => (o.status || '').toUpperCase() === 'PENDING').length;
    const pendingDispatchesCount = dispatches.filter((d) =>
      ['READY', 'PENDING', 'PACKING'].includes((d.status || '').toUpperCase())
    ).length;

    // Build dynamic inventory distribution by category
    const catTotals = new Map();
    for (const item of inventory) {
      const prod = item.product || prodMap.get(Number(item.product_id));
      const cat = prod?.category || 'General';
      catTotals.set(cat, (catTotals.get(cat) || 0) + Number(item.quantity || 0));
    }
    const inventoryDistribution = Array.from(catTotals.entries())
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name, value], idx) => ({
        name,
        value: Number(value),
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }));

    // Build dynamic 6-month stock movement from actual orders (inbound requests) and dispatches (outbound)
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const stockMovementChart = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const targetYear = d.getFullYear();
      const targetMonth = d.getMonth();

      const requestedUnits = orders.reduce((acc, o) => {
        const dt = new Date(o.order_date || o.created_at);
        if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === targetYear && dt.getMonth() === targetMonth) {
          return acc + (o.items || []).reduce((s, it) => s + Number(it.quantity_requested || 0), 0);
        }
        return acc;
      }, 0);

      const dispatchedUnits = dispatches.reduce((acc, disp) => {
        const dt = new Date(disp.dispatch_date || disp.created_at);
        if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === targetYear && dt.getMonth() === targetMonth) {
          return acc + (disp.items || []).reduce((s, it) => s + Number(it.quantity || 0), 0);
        }
        return acc;
      }, 0);

      stockMovementChart.push({
        month: monthNames[targetMonth],
        inbound: requestedUnits,
        outbound: dispatchedUnits,
      });
    }

    const formattedRequests = incomingRequests.slice(0, 6).map((o) => {
      const createdDate = safeFormatDate(o.order_date) || '—';
      return {
        id: o.order_id,
        orderNumber: formatOrderNumber(o.order_id),
        shopName: o.shop_name || `Shop #${o.shop_id}`,
        orderDate: createdDate,
        requestDate: createdDate,
        status: mapOrderStatusToUi(o.status),
        totalRequestedUnits: (o.items || []).reduce((s, it) => s + Number(it.quantity_requested || 0), 0),
        priority: 'Normal',
        items: (o.items || []).map((it) => {
          const p = prodMap.get(Number(it.product_id));
          const rawName = it.product_name || p?.product_name;
          return {
            id: it.order_item_id,
            orderItemId: it.order_item_id,
            productId: it.product_id,
            productName: formatProductLabel(it.product_id, rawName),
            sku: it.sku || p?.sku || `SKU-${it.product_id}`,
            requestedQuantity: Number(it.quantity_requested || 0),
            allocatedQuantity: Number(it.quantity_allocated || 0),
          };
        }),
      };
    });

    const formattedDispatches = dispatches.slice(0, 5).map((d) => ({
      id: `DSP-${String(d.dispatch_id).padStart(4, '0')}`,
      dispatchId: d.dispatch_id,
      orderNumber: formatOrderNumber(d.order_id),
      shopName: d.shop_name || `Order ${formatOrderNumber(d.order_id)}`,
      carrierName: d.tracking_reference ? 'Tracked Carrier' : 'Warehouse Fleet',
      status: mapDispatchStatusToUi(d.status),
      trackingNumber: d.tracking_reference || `TRK-${String(d.dispatch_id).padStart(4, '0')}`,
      destination: d.shop_address || d.shop_name || 'Retail Store',
    }));

    const lowStock = inventory
      .filter((i) => {
        const prod = i.product || prodMap.get(Number(i.product_id));
        const threshold = Number(prod?.reorder_threshold || 50);
        return Number(i.available_quantity || 0) <= threshold;
      })
      .slice(0, 8)
      .map((i) => {
        const prod = i.product || prodMap.get(Number(i.product_id));
        return {
          id: i.inventory_id,
          productId: i.product_id,
          productName: formatProductLabel(i.product_id, prod?.product_name),
          sku: prod?.sku || `SKU-${i.product_id}`,
          unit: prod?.unit || 'Units',
          availableQuantity: Number(i.available_quantity || 0),
          threshold: Number(prod?.reorder_threshold || 50),
        };
      });

    return {
      warehouseId: whId,
      warehouseName: location?.location_name || `Warehouse #${whId}`,
      warehouseAddress: location?.address || '',
      totalProducts,
      totalStock,
      availableStock,
      reservedStock,
      incomingRequestsCount,
      pendingDispatchesCount,
      inventoryDistribution,
      stockMovementChart,
      recentRequests: formattedRequests,
      recentDispatches: formattedDispatches,
      lowStockProducts: lowStock,
    };
  },

  // --- Warehouse Inventory ---
  async getInventory() {
    const whId = getCurrentWarehouseId();
    const list = await api.inventory.listByLocation(whId, { limit: 100 });
    return (list || []).map((item) => {
      const total = Number(item.quantity || 0);
      const reserved = Number(item.reserved_quantity || 0);
      const available = Number(item.available_quantity ?? Math.max(0, total - reserved));
      const threshold = Number(item.product?.reorder_threshold || 50);
      let status = 'In Stock';
      if (available <= 0) status = 'Out of Stock';
      else if (available <= threshold) status = 'Low Stock';

      return {
        id: item.inventory_id,
        inventoryId: item.inventory_id,
        productId: item.product_id,
        warehouseId: item.location_id,
        productName: item.product?.product_name || `Product #${item.product_id}`,
        sku: item.product?.sku || `SKU-${item.product_id}`,
        category: item.product?.category || 'General',
        totalQuantity: total,
        reservedQuantity: reserved,
        availableQuantity: available,
        unit: item.product?.unit || 'Units',
        aisleLocation: `Aisle ${(item.product_id % 10) + 1}-Bay ${(item.product_id % 4) + 1}`,
        status,
        lastAuditDate: item.last_updated ? new Date(item.last_updated).toISOString().substring(0, 10) : '—',
      };
    });
  },

  async updateStock(id, updateData) {
    const whId = getCurrentWarehouseId();
    const productId = Number(updateData.productId);
    if (!productId) {
      throw new Error('Product ID is required to adjust warehouse stock.');
    }

    let delta = 0;
    if (updateData.delta !== undefined && updateData.delta !== '') {
      delta = Number(updateData.delta);
    } else if (updateData.totalQuantity !== undefined) {
      const prev = Number(updateData.previousQuantity ?? 0);
      delta = Number(updateData.totalQuantity) - prev;
    }

    if (delta !== 0) {
      await api.inventory.adjustStock(whId, {
        product_id: productId,
        delta,
      });
    }

    const updatedList = await this.getInventory();
    return updatedList.find((i) => Number(i.productId) === productId || Number(i.id) === Number(id)) || updatedList[0];
  },

  async addStockEntry(newEntry) {
    const whId = getCurrentWarehouseId();
    const productId = Number(newEntry.productId);
    const qty = Number(newEntry.totalQuantity || newEntry.quantity || 0);
    if (!productId || qty <= 0) {
      throw new Error('Please select a valid product and positive quantity.');
    }
    await api.inventory.adjustStock(whId, {
      product_id: productId,
      delta: qty,
    });
    const updatedList = await this.getInventory();
    return updatedList.find((i) => Number(i.productId) === productId) || updatedList[0];
  },

  // --- Products ---
  async getProducts() {
    const list = await api.products.list({ limit: 100 });
    return (list || []).map((p) => ({
      id: p.product_id,
      productId: p.product_id,
      name: p.product_name,
      productName: p.product_name,
      sku: p.sku || `SKU-${p.product_id}`,
      category: p.category || 'General',
      unit: p.unit || 'Units',
      basePrice: Number(p.price || 0),
      mrp: Number((Number(p.price || 0) * 1.15).toFixed(2)),
      costPrice: Number(p.cost_price || Number(p.price || 0) * 0.8),
      minThreshold: Number(p.reorder_threshold || 50),
      reorderThreshold: Number(p.reorder_threshold || 50),
      description: p.description || '',
    }));
  },

  async addProduct(newProduct) {
    const created = await api.products.create({
      product_name: newProduct.name || newProduct.productName,
      unit: newProduct.unit || 'Units',
      price: Number(newProduct.basePrice || newProduct.price || 0),
      category: newProduct.category || null,
      reorder_threshold: Number(newProduct.minThreshold || 50),
      sku: newProduct.sku || null,
      cost_price: newProduct.costPrice ? Number(newProduct.costPrice) : null,
      description: newProduct.description || null,
    });
    return {
      id: created.product_id,
      productId: created.product_id,
      name: created.product_name,
      productName: created.product_name,
      sku: created.sku || `SKU-${created.product_id}`,
      category: created.category || 'General',
      unit: created.unit || 'Units',
      basePrice: Number(created.price || 0),
      mrp: Number((Number(created.price || 0) * 1.15).toFixed(2)),
      costPrice: Number(created.cost_price || Number(created.price || 0) * 0.8),
      minThreshold: Number(created.reorder_threshold || 50),
      description: created.description || '',
    };
  },

  async updateProduct(productId, productData) {
    const updated = await api.products.update(Number(productId), {
      product_name: productData.name || productData.productName,
      unit: productData.unit || undefined,
      price: productData.basePrice !== undefined && productData.basePrice !== '' ? Number(productData.basePrice) : undefined,
      category: productData.category || undefined,
      sku: productData.sku || undefined,
      description: productData.description ?? undefined,
    });
    return {
      id: updated.product_id,
      productId: updated.product_id,
      name: updated.product_name,
      productName: updated.product_name,
      sku: updated.sku || `SKU-${updated.product_id}`,
      category: updated.category || 'General',
      unit: updated.unit || 'Units',
      basePrice: Number(updated.price || 0),
      mrp: Number((Number(updated.price || 0) * 1.15).toFixed(2)),
      costPrice: Number(updated.cost_price || Number(updated.price || 0) * 0.8),
      minThreshold: Number(updated.reorder_threshold || 50),
      description: updated.description || '',
    };
  },

  // --- Incoming Requests ---
  async getIncomingRequests() {
    const [orders, products] = await Promise.all([
      api.orders.list({ limit: 100 }),
      api.products.list({ limit: 100 }).catch(() => []),
    ]);
    const prodMap = new Map((products || []).map((p) => [Number(p.product_id), p]));

    return (orders || [])
      .map((o) => {
        const uiStatus = mapOrderStatusToUi(o.status);
        const orderCreatedDate = safeFormatDate(o.order_date) || safeFormatDate(o.created_at) || 'Not Recorded';
        const expectedDeliveryDate = safeFormatDate(o.expected_delivery);

        const items = (o.items || []).map((it) => {
          const p = prodMap.get(Number(it.product_id));
          const rawName = it.product_name || p?.product_name || null;
          return {
            id: it.order_item_id,
            orderItemId: it.order_item_id,
            productId: it.product_id,
            rawProductName: rawName || `Product #${it.product_id}`,
            productName: formatProductLabel(it.product_id, rawName),
            sku: it.sku || p?.sku || `SKU-${it.product_id}`,
            requestedQuantity: Number(it.quantity_requested || 0),
            allocatedQuantity: Number(it.quantity_allocated || 0),
            unit: it.unit || p?.unit || 'Units',
          };
        });

        const totalRequested = items.reduce((s, it) => s + it.requestedQuantity, 0);
        const totalAllocated = items.reduce((s, it) => s + it.allocatedQuantity, 0);

        const timeline = [
          {
            status: 'Pending',
            date: orderCreatedDate,
            note: `Order ${formatOrderNumber(o.order_id)} received from ${o.shop_name || `Shop #${o.shop_id}`}.`,
          },
        ];
        if (['Partially Allocated', 'Accepted', 'Dispatched', 'Delivered'].includes(uiStatus)) {
          timeline.push({
            status: uiStatus === 'Partially Allocated' ? 'Partially Allocated' : 'Accepted',
            date: orderCreatedDate,
            note: `Allocated ${totalAllocated} of ${totalRequested} requested units.`,
          });
        }
        if (['Dispatched', 'Delivered'].includes(uiStatus)) {
          timeline.push({
            status: 'Dispatched',
            date: expectedDeliveryDate || orderCreatedDate,
            note: 'Order loaded and dispatched to destination shop.',
          });
        }
        if (uiStatus === 'Delivered') {
          timeline.push({
            status: 'Delivered',
            date: expectedDeliveryDate || orderCreatedDate,
            note: 'Delivery confirmed at destination shop.',
          });
        }
        if (uiStatus === 'Rejected') {
          timeline.push({
            status: 'Rejected',
            date: orderCreatedDate,
            note: 'Order rejected or cancelled.',
          });
        }

        return {
          id: o.order_id,
          orderId: o.order_id,
          orderNumber: formatOrderNumber(o.order_id),
          shopId: o.shop_id,
          shopName: o.shop_name || `Shop #${o.shop_id}`,
          shopAddress: o.shop_address || 'Registered Retail Store',
          orderDate: orderCreatedDate,
          requestDate: orderCreatedDate,
          rawOrderDate: o.order_date || null,
          status: uiStatus,
          rawStatus: o.status,
          priority: totalRequested >= 100 ? 'High' : 'Normal',
          items,
          totalRequestedUnits: totalRequested,
          totalAllocatedUnits: totalAllocated,
          totalAmount: Number(o.total_amount || 0),
          timeline,
        };
      })
      .sort((a, b) => b.orderId - a.orderId);
  },

  async acceptRequest(orderId, allocationDetails) {
    const whId = getCurrentWarehouseId();
    const itemsToAllocate = (allocationDetails?.items || []).filter(
      (it) => Number(it.allocatedQuantity) > 0
    );

    if (itemsToAllocate.length === 0) {
      throw new Error('Please allocate a quantity greater than 0 for at least one item.');
    }

    for (const item of itemsToAllocate) {
      await api.allocations.allocate({
        order_item_id: Number(item.orderItemId || item.id),
        source_location_id: whId,
        allocated_quantity: Number(item.allocatedQuantity),
        auto_reserve: true,
      });
    }

    const requests = await this.getIncomingRequests();
    return requests.find((r) => Number(r.id) === Number(orderId)) || { id: Number(orderId), status: 'Accepted' };
  },

  async rejectRequest(orderId) {
    await api.orders.cancel(Number(orderId));
    const requests = await this.getIncomingRequests();
    return requests.find((r) => Number(r.id) === Number(orderId)) || { id: Number(orderId), status: 'Rejected' };
  },

  // --- Orders ---
  async getOrders() {
    return this.getIncomingRequests();
  },

  async updateOrderStatus(orderId, newStatus) {
    if (newStatus === 'Cancelled' || newStatus === 'CANCELLED' || newStatus === 'Rejected') {
      await api.orders.cancel(Number(orderId));
    }
    const orders = await this.getOrders();
    return orders.find((o) => Number(o.id) === Number(orderId)) || { id: Number(orderId), status: newStatus };
  },

  // --- Stock Allocation ---
  async getAllocations() {
    const whId = getCurrentWarehouseId();
    const [allocList, ordersList, productsList, inventory] = await Promise.all([
      api.allocations.listByWarehouse(whId).catch(() => []),
      api.orders.list({ limit: 100 }).catch(() => []),
      api.products.list({ limit: 100 }).catch(() => []),
      this.getInventory().catch(() => []),
    ]);

    const orderMap = new Map((ordersList || []).map((o) => [Number(o.order_id), o]));
    const prodMap = new Map((productsList || []).map((p) => [Number(p.product_id), p]));

    // Flat list of individual warehouse allocation records (used for Task Assignment / Dispatch Creation)
    const rawAllocations = (allocList || []).map((a) => {
      const p = prodMap.get(Number(a.product_id));
      const rawName = a.product_name || p?.product_name || null;
      return {
        id: a.allocation_id,
        allocationId: a.allocation_id,
        orderId: a.order_id,
        orderNumber: formatOrderNumber(a.order_id),
        orderItemId: a.order_item_id,
        productId: a.product_id,
        productName: formatProductLabel(a.product_id, rawName),
        rawProductName: rawName || `Product #${a.product_id}`,
        sku: a.sku || p?.sku || `SKU-${a.product_id}`,
        unit: p?.unit || 'Units',
        shopName: a.shop_name || orderMap.get(Number(a.order_id))?.shop_name || `Shop #${orderMap.get(Number(a.order_id))?.shop_id || ''}`,
        requestedQuantity: Number(a.requested_quantity ?? a.allocated_quantity ?? 0),
        allocatedQuantity: Number(a.allocated_quantity ?? 0),
        sourceLocationId: a.source_location_id,
        sourceLocationName: a.source_location_name || `Warehouse #${a.source_location_id}`,
        status: a.status,
        items: [
          {
            productId: a.product_id,
            productName: formatProductLabel(a.product_id, rawName),
            sku: a.sku || p?.sku || `SKU-${a.product_id}`,
            quantity: Number(a.allocated_quantity ?? 0),
            unit: p?.unit || 'Units',
          },
        ],
      };
    });

    // Group allocations by order_id so multi-item and multi-warehouse orders render cleanly
    const groupedByOrder = new Map();

    for (const a of allocList || []) {
      const orderId = Number(a.order_id || a.order_item_id);
      if (!groupedByOrder.has(orderId)) {
        const orderObj = orderMap.get(orderId);
        groupedByOrder.set(orderId, {
          orderId,
          orderObj,
          allocRows: [],
        });
      }
      groupedByOrder.get(orderId).allocRows.push(a);
    }

    const activeAllocations = Array.from(groupedByOrder.values())
      .map(({ orderId, orderObj, allocRows }) => {
        const shopName =
          orderObj?.shop_name ||
          allocRows[0]?.shop_name ||
          `Shop #${orderObj?.shop_id || orderId}`;
        const orderDate = safeFormatDate(orderObj?.order_date) || '—';

        // Build per-item breakdown combining order_items + allocations
        const itemMap = new Map();
        if (orderObj?.items?.length) {
          for (const oi of orderObj.items) {
            const p = prodMap.get(Number(oi.product_id));
            const rawName = oi.product_name || p?.product_name || null;
            itemMap.set(Number(oi.order_item_id), {
              orderItemId: oi.order_item_id,
              productId: oi.product_id,
              rawProductName: rawName || `Product #${oi.product_id}`,
              productName: formatProductLabel(oi.product_id, rawName),
              sku: oi.sku || p?.sku || `SKU-${oi.product_id}`,
              unit: oi.unit || p?.unit || 'Units',
              requestedQuantity: Number(oi.quantity_requested || 0),
              allocatedQuantity: Number(oi.quantity_allocated || 0),
            });
          }
        }

        for (const a of allocRows) {
          const oiId = Number(a.order_item_id);
          const p = prodMap.get(Number(a.product_id));
          const rawName = a.product_name || p?.product_name || null;
          if (!itemMap.has(oiId)) {
            itemMap.set(oiId, {
              orderItemId: oiId,
              productId: a.product_id,
              rawProductName: rawName || `Product #${a.product_id}`,
              productName: formatProductLabel(a.product_id, rawName),
              sku: a.sku || p?.sku || `SKU-${a.product_id}`,
              unit: p?.unit || 'Units',
              requestedQuantity: Number(a.requested_quantity ?? a.allocated_quantity ?? 0),
              allocatedQuantity: Number(a.allocated_quantity ?? 0),
            });
          } else {
            const existing = itemMap.get(oiId);
            if (existing.allocatedQuantity === 0) {
              existing.allocatedQuantity += Number(a.allocated_quantity || 0);
            }
          }
        }

        const items = Array.from(itemMap.values()).map((it) => {
          const remainingQuantity = Math.max(0, it.requestedQuantity - it.allocatedQuantity);
          const progressPct = it.requestedQuantity > 0
            ? Math.min(100, Math.round((it.allocatedQuantity / it.requestedQuantity) * 100))
            : 100;
          return {
            ...it,
            remainingQuantity,
            progressPct,
            quantity: it.allocatedQuantity,
          };
        });

        const totalRequested = items.reduce((s, it) => s + it.requestedQuantity, 0);
        const totalAllocated = items.reduce((s, it) => s + it.allocatedQuantity, 0);
        const progressPct = totalRequested > 0
          ? Math.min(100, Math.round((totalAllocated / totalRequested) * 100))
          : 100;

        // Build per-warehouse allocation breakdown for AllocationBreakdown component
        const whMap = new Map();
        for (const a of allocRows) {
          const srcId = Number(a.source_location_id);
          const p = prodMap.get(Number(a.product_id));
          const rawName = a.product_name || p?.product_name || null;
          if (!whMap.has(srcId)) {
            whMap.set(srcId, {
              warehouseId: srcId,
              warehouseName: a.source_location_name || `Warehouse #${srcId}`,
              isPreferred: srcId === whId,
              items: [],
            });
          }
          whMap.get(srcId).items.push({
            allocationId: a.allocation_id,
            productId: a.product_id,
            productName: formatProductLabel(a.product_id, rawName),
            sku: a.sku || p?.sku || `SKU-${a.product_id}`,
            quantity: Number(a.allocated_quantity || 0),
            unit: p?.unit || 'Units',
            status: a.status,
          });
        }

        const unallocatedItems = items
          .filter((it) => it.remainingQuantity > 0)
          .map((it) => ({
            productName: it.productName,
            sku: it.sku,
            pending: it.remainingQuantity,
            unit: it.unit,
          }));

        let uiStatus = orderObj ? mapOrderStatusToUi(orderObj.status) : 'Accepted';
        if (uiStatus === 'Pending' && totalAllocated > 0) {
          uiStatus = totalAllocated >= totalRequested ? 'Accepted' : 'Partially Allocated';
        }

        return {
          id: allocRows[0]?.allocation_id || orderId,
          allocationId: allocRows[0]?.allocation_id || orderId,
          orderId,
          orderNumber: formatOrderNumber(orderId),
          shopName,
          orderDate,
          status: uiStatus,
          totalRequestedUnits: totalRequested,
          totalAllocatedUnits: totalAllocated,
          requestedQuantity: totalRequested,
          allocatedQuantity: totalAllocated,
          progressPct,
          productName: items[0]?.productName || 'Catalog Item',
          sku: items[0]?.sku || '—',
          unit: items[0]?.unit || 'Units',
          items,
          allocations: Array.from(whMap.values()),
          unallocatedItems,
        };
      })
      .sort((a, b) => b.orderId - a.orderId);

    return { activeAllocations, rawAllocations, inventory };
  },

  // --- Dispatches ---
  async getDispatches() {
    const whId = getCurrentWarehouseId();
    const [list, products] = await Promise.all([
      api.dispatches.list({ warehouse_id: whId, limit: 100 }),
      api.products.list({ limit: 100 }).catch(() => []),
    ]);
    const prodMap = new Map((products || []).map((p) => [Number(p.product_id), p]));

    return (list || []).map((d) => {
      const items = (d.items || []).map((it) => {
        const p = prodMap.get(Number(it.product_id));
        const rawName = it.product_name || p?.product_name || null;
        return {
          dispatchItemId: it.dispatch_item_id,
          allocationId: it.allocation_id,
          productId: it.product_id,
          rawProductName: rawName || `Product #${it.product_id}`,
          productName: formatProductLabel(it.product_id, rawName),
          sku: it.sku || p?.sku || `SKU-${it.product_id}`,
          quantity: Number(it.quantity || 0),
          unit: it.unit || p?.unit || 'Units',
        };
      });

      const totalItemsCount = items.reduce((s, it) => s + it.quantity, 0);

      return {
        id: `DSP-${String(d.dispatch_id).padStart(4, '0')}`,
        dispatchId: d.dispatch_id,
        orderId: d.order_id,
        orderNumber: formatOrderNumber(d.order_id),
        shopName: d.shop_name || `Order ${formatOrderNumber(d.order_id)}`,
        destinationAddress: d.shop_address || 'Registered Retail Store',
        sourceLocationName: d.source_location_name || `Warehouse #${d.source_location_id}`,
        status: mapDispatchStatusToUi(d.status),
        rawStatus: d.status,
        carrierName: d.tracking_reference ? 'Tracked Carrier' : 'Warehouse Fleet',
        carrier: d.tracking_reference ? 'Tracked Carrier' : 'Warehouse Fleet',
        vehicleNumber: d.tracking_reference || '—',
        trackingNumber: d.tracking_reference || '—',
        dispatchedAt: safeFormatDate(d.dispatch_date) || 'Pending Pickup',
        deliveredAt: safeFormatDate(d.delivery_date) || null,
        totalItemsCount,
        totalWeightKg: totalItemsCount,
        notes: d.notes || '',
        items,
      };
    });
  },

  async createDispatch(dispatchData) {
    const whId = getCurrentWarehouseId();
    const orderId = Number(dispatchData.orderId);
    const allocationId = Number(dispatchData.allocationId);
    const productId = Number(dispatchData.productId);
    const quantity = Number(dispatchData.totalItemsCount || dispatchData.quantity || 0);

    if (!orderId || !allocationId || !productId || quantity <= 0) {
      throw new Error('Please select a valid order allocation and quantity to create a dispatch.');
    }

    const result = await api.dispatches.create({
      order_id: orderId,
      source_location_id: whId,
      tracking_reference: dispatchData.vehicleNumber || dispatchData.trackingNumber || `TRK-${Date.now() % 100000}`,
      items: [
        {
          allocation_id: allocationId,
          product_id: productId,
          quantity,
        },
      ],
      notes: dispatchData.notes || (dispatchData.carrierName ? `Carrier: ${dispatchData.carrierName}` : null),
    });

    const dispatches = await this.getDispatches();
    return dispatches.find((d) => Number(d.dispatchId) === Number(result.dispatch_id))
      || dispatches[0]
      || { id: `DSP-${String(result.dispatch_id).padStart(4, '0')}`, status: 'Staged' };
  },

  async updateDispatchStatus(dispatchId, nextStatus) {
    const rawId = typeof dispatchId === 'string' && dispatchId.includes('-')
      ? Number(dispatchId.split('-').pop())
      : Number(dispatchId);

    const backendStatusMap = {
      'Staged': 'PACKING',
      'Ready for Dispatch': 'READY',
      'In Transit': 'IN_TRANSIT',
      'Delivered': 'DELIVERED',
    };
    const bStatus = backendStatusMap[nextStatus] || nextStatus.toUpperCase();

    // Respect backend state machine: PENDING -> PACKING -> READY
    if (bStatus === 'READY') {
      const currentDispatches = await this.getDispatches().catch(() => []);
      const curr = currentDispatches.find((d) => Number(d.dispatchId) === rawId || d.id === dispatchId);
      if (curr?.rawStatus === 'PENDING') {
        await api.dispatches.updateStatus(rawId, { status: 'PACKING' });
      }
    }

    await api.dispatches.updateStatus(rawId, { status: bStatus });
    const dispatches = await this.getDispatches();
    return dispatches.find((d) => Number(d.dispatchId) === rawId || d.id === dispatchId)
      || { id: dispatchId, status: nextStatus };
  },

  // --- Workers & Tasks ---
  async getWorkers() {
    const whId = getCurrentWarehouseId();
    const [list, warehouseTasks] = await Promise.all([
      api.workers.list({ warehouse_id: whId }),
      api.workers.listWarehouseTasks(whId).catch(() => []),
    ]);

    const taskStatsByWorker = new Map();
    for (const t of warehouseTasks || []) {
      const wId = Number(t.assigned_worker_id);
      if (!taskStatsByWorker.has(wId)) {
        taskStatsByWorker.set(wId, { active: 0, completed: 0, total: 0 });
      }
      const stat = taskStatsByWorker.get(wId);
      stat.total += 1;
      const st = (t.status || '').toUpperCase();
      if (st === 'COMPLETED') stat.completed += 1;
      else if (st === 'PENDING' || st === 'IN_PROGRESS') stat.active += 1;
    }

    const zones = [
      'Zone A — Bulk Storage',
      'Zone B — Fast-Moving SKUs',
      'Zone C — Cold & Packaged Goods',
      'Zone D — Outbound Staging',
    ];
    const shifts = [
      'Morning Shift (06:00 AM - 02:30 PM)',
      'General Shift (09:00 AM - 05:30 PM)',
      'Evening Shift (02:00 PM - 10:30 PM)',
    ];

    return (list || []).map((w) => {
      const stats = taskStatsByWorker.get(Number(w.user_id)) || { active: 0, completed: 0, total: 0 };
      const code = `EMP-W-${String(w.user_id).padStart(3, '0')}`;
      const rating = stats.total > 0
        ? Number((4.0 + (stats.completed / stats.total)).toFixed(1))
        : '—';

      return {
        id: String(w.user_id),
        workerId: w.user_id,
        name: w.name,
        email: w.email,
        phone: w.phone || '',
        locationId: w.location_id,
        employeeCode: code,
        workerCode: code,
        role: 'Warehouse Associate',
        assignedZone: zones[Number(w.user_id) % zones.length],
        shift: shifts[Number(w.user_id) % shifts.length],
        status: 'On Duty',
        activeTasksCount: stats.active,
        completedTasksCount: stats.completed,
        completedToday: stats.completed,
        totalTasksCount: stats.total,
        rating,
      };
    });
  },

  async addWorker(workerForm) {
    if (!workerForm?.password || workerForm.password.length < 6) {
      throw new Error('A password of at least 6 characters is required to create a worker.');
    }
    const res = await api.workers.create({
      name: workerForm.name.trim(),
      email: workerForm.email.trim(),
      password: workerForm.password,
      phone: workerForm.phone?.trim() || null,
    });
    const code = `EMP-W-${String(res.user_id).padStart(3, '0')}`;
    return {
      id: String(res.user_id),
      workerId: res.user_id,
      name: res.name,
      email: res.email,
      phone: res.phone || '',
      locationId: res.location_id,
      employeeCode: code,
      workerCode: code,
      role: workerForm.role?.trim() || 'Warehouse Associate',
      assignedZone: workerForm.assignedZone || 'Zone A — Bulk Storage',
      shift: workerForm.shift || 'General Shift (09:00 AM - 05:30 PM)',
      status: 'On Duty',
      activeTasksCount: 0,
      completedToday: 0,
      completedTasksCount: 0,
      totalTasksCount: 0,
      rating: '—',
    };
  },

  async updateWorker(workerId, workerData) {
    const res = await api.workers.update(Number(workerId), {
      name: workerData.name?.trim(),
      email: workerData.email?.trim(),
      phone: workerData.phone !== undefined ? (workerData.phone.trim() || null) : undefined,
    });
    return {
      id: String(res.user_id),
      workerId: res.user_id,
      name: res.name,
      email: res.email,
      phone: res.phone || '',
      locationId: res.location_id,
    };
  },

  async deleteWorker(workerId) {
    return api.workers.delete(Number(workerId));
  },

  async assignTask(taskForm) {
    const whId = getCurrentWarehouseId();
    const workerId = Number(taskForm.assignedToWorkerId);

    let taskType = 'PICKING';
    const tt = (taskForm.taskType || '').toUpperCase();
    if (tt.includes('PACK')) taskType = 'PACKING';
    else if (tt.includes('DISPATCH') || tt.includes('LOAD')) taskType = 'DISPATCH';
    else taskType = 'PICKING';

    const p = (taskForm.priority || 'NORMAL').toUpperCase();
    const priority = ['LOW', 'NORMAL', 'HIGH'].includes(p) ? p : 'NORMAL';

    let allocationId = taskForm.allocationId ? Number(taskForm.allocationId) : null;
    let items = [];

    if (Array.isArray(taskForm.items) && taskForm.items.length > 0) {
      items = taskForm.items
        .filter((it) => it && (it.productId || it.product_id))
        .map((it) => ({
          product_id: Number(it.productId || it.product_id),
          quantity: Number(it.quantity || it.requestedQuantity || 1),
        }));
    }

    if (!allocationId || items.length === 0) {
      const allocations = await api.allocations.listByWarehouse(whId);
      const activeAllocations = (allocations || []).filter(
        (a) => ['ALLOCATED', 'RESERVED', 'PENDING'].includes((a.status || '').toUpperCase())
      );
      const targetAlloc = allocationId
        ? activeAllocations.find((a) => Number(a.allocation_id) === allocationId)
          || allocations?.find((a) => Number(a.allocation_id) === allocationId)
        : activeAllocations[0] || allocations?.[0];

      if (!targetAlloc) {
        throw new Error('No active warehouse allocations found. Accept a shop request first before assigning a task.');
      }

      allocationId = targetAlloc.allocation_id;
      if (items.length === 0 && targetAlloc.product_id) {
        items = [
          {
            product_id: Number(targetAlloc.product_id),
            quantity: Number(targetAlloc.allocated_quantity || 1),
          },
        ];
      }
    }

    const payload = {
      assigned_worker_id: workerId,
      task_type: taskType,
      priority,
      allocation_id: allocationId,
      instructions: taskForm.notes || taskForm.instructions || 'Standard processing order.',
      items,
    };

    if (taskForm.dueDate) {
      payload.due_at = new Date(taskForm.dueDate).toISOString();
    }

    const result = await api.workers.createTask(payload);
    return {
      id: `TSK-${String(result.task_id).padStart(3, '0')}`,
      taskId: result.task_id,
      ...taskForm,
      status: 'Pending',
      items: result.items || [],
    };
  },

  // --- Analytics ---
  async getAnalytics() {
    const whId = getCurrentWarehouseId();
    const [ordersRes, dispatchesRes, summaryRes] = await Promise.allSettled([
      api.orders.list({ limit: 100 }),
      api.dispatches.list({ warehouse_id: whId, limit: 100 }),
      api.inventory.getSummary(whId),
    ]);

    const allFailed = [ordersRes, dispatchesRes, summaryRes].every((r) => r.status === 'rejected');
    if (allFailed) {
      const firstErr = ordersRes.reason || dispatchesRes.reason || summaryRes.reason;
      throw new Error(firstErr?.detail || firstErr?.message || 'Unable to load warehouse analytics from backend.');
    }

    const orders = ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value) ? ordersRes.value : [];
    const dispatches = dispatchesRes.status === 'fulfilled' && Array.isArray(dispatchesRes.value) ? dispatchesRes.value : [];
    const summary = summaryRes.status === 'fulfilled' && summaryRes.value ? summaryRes.value : null;

    const totalOrdersReceived = orders.length;
    const fulfilledOrders = orders.filter((o) =>
      ['DELIVERED', 'SHIPPED', 'COMPLETED', 'DISPATCHED', 'FULFILLED'].includes((o.status || '').toUpperCase())
    ).length;
    const rejectedRequests = orders.filter((o) =>
      ['REJECTED', 'CANCELLED'].includes((o.status || '').toUpperCase())
    ).length;

    const fulfillmentRate = totalOrdersReceived > 0
      ? Number(((fulfilledOrders / totalOrdersReceived) * 100).toFixed(1))
      : 0;

    let turnaroundTotalHours = 0;
    let turnaroundCount = 0;
    for (const d of dispatches) {
      const endTimestamp = d.delivery_date || d.dispatched_at || d.updated_at;
      const startTimestamp = d.dispatch_date || d.created_at;
      if (endTimestamp && startTimestamp) {
        const diffMs = new Date(endTimestamp) - new Date(startTimestamp);
        if (Number.isFinite(diffMs) && diffMs > 0) {
          turnaroundTotalHours += diffMs / (1000 * 60 * 60);
          turnaroundCount += 1;
        }
      }
    }
    const avgTurnaroundHours = turnaroundCount > 0
      ? Number((turnaroundTotalHours / turnaroundCount).toFixed(1))
      : 0;

    const storageUtilizationMessage =
      'Storage capacity metric requires maximum cubic volume or pallet capacity in the locations schema. The current database schema tracks physical item stock without facility volumetric limits.';

    // Anchor 6-month window to the latest order date if no orders exist in the last 6 calendar months
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let anchorDate = new Date();
    const validOrderDates = orders
      .map((o) => new Date(o.order_date || o.created_at))
      .filter((dt) => !Number.isNaN(dt.getTime()))
      .sort((a, b) => b.getTime() - a.getTime());

    const sixMonthsAgo = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 5, 1);
    const hasRecentOrders = validOrderDates.some((dt) => dt >= sixMonthsAgo);
    if (!hasRecentOrders && validOrderDates.length > 0) {
      anchorDate = validOrderDates[0];
    }

    const monthlyThroughput = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - i, 1);
      const targetYear = d.getFullYear();
      const targetMonth = d.getMonth();
      const mName = monthNames[targetMonth];
      const mOrders = orders.filter((o) => {
        const dt = new Date(o.order_date || o.created_at);
        return !Number.isNaN(dt.getTime()) && dt.getFullYear() === targetYear && dt.getMonth() === targetMonth;
      });
      const mReceived = mOrders.length;
      const mFulfilled = mOrders.filter((o) =>
        ['DELIVERED', 'SHIPPED', 'COMPLETED', 'DISPATCHED', 'FULFILLED'].includes((o.status || '').toUpperCase())
      ).length;
      monthlyThroughput.push({
        month: mName,
        received: mReceived,
        fulfilled: mFulfilled,
        turnaroundHrs: mFulfilled > 0 ? avgTurnaroundHours : 0,
      });
    }

    const rejectionReasons = rejectedRequests > 0
      ? [{ reason: 'Cancelled / Rejected Requests', count: rejectedRequests, percentage: 100 }]
      : [{ reason: 'Zero Rejections', count: 0, percentage: 0 }];

    const skuCount = summary?.total_products_count ?? summary?.total_skus ?? 0;

    return {
      fulfillmentRate,
      avgDispatchHours: avgTurnaroundHours,
      storageUtilization: 'Not Configured (Requires Facility Capacity Schema)',
      metrics: {
        totalOrdersReceived,
        fulfilledOrders,
        fulfillmentRate,
        rejectedRequests,
        avgTurnaroundHours,
        activeCatalogCount: `${skuCount} SKUs`,
        inventoryTurnoverRate: `${skuCount} Active SKUs · ${Number(summary?.total_available_quantity || 0).toLocaleString()} Available Units`,
        storageUtilizationMessage,
      },
      monthlyThroughput,
      rejectionReasons,
    };
  },

  // --- Notifications ---
  async getNotifications() {
    const list = await api.alerts.list({ limit: 50 });
    return (list || []).map((a) => ({
      id: a.alert_id,
      title: a.alert_type ? a.alert_type.replace(/_/g, ' ') : 'Warehouse Alert',
      message: a.message,
      type: a.alert_type === 'LOW_STOCK' ? 'warning' : 'info',
      timestamp: safeFormatDate(a.created_at) || '—',
      read: a.status === 'READ',
    }));
  },

  async markNotificationRead(id) {
    await api.alerts.markRead(id);
    return this.getNotifications();
  },

  // --- Stock Transfers ---
  async getStockTransfers(params = {}) {
    const whId = getCurrentWarehouseId();
    const [transfers, locations, products] = await Promise.all([
      api.stockTransfers.list(params).catch(() => []),
      api.locations.list({ limit: 100 }).catch(() => []),
      api.products.list({ limit: 100 }).catch(() => []),
    ]);

    const locMap = new Map();
    for (const l of locations || []) locMap.set(Number(l.location_id), l);

    const prodMap = new Map();
    for (const p of products || []) prodMap.set(Number(p.product_id), p);

    return (transfers || []).map((t) => {
      const src = locMap.get(Number(t.source_location_id));
      const dst = locMap.get(Number(t.destination_location_id));
      const prod = prodMap.get(Number(t.product_id));

      return {
        id: t.transfer_id,
        transferId: t.transfer_id,
        sourceLocationId: t.source_location_id,
        sourceLocationName: src ? src.location_name : `Facility #${t.source_location_id}`,
        sourceLocationType: src?.location_type || 'WAREHOUSE',
        destinationLocationId: t.destination_location_id,
        destinationLocationName: dst ? dst.location_name : `Facility #${t.destination_location_id}`,
        destinationLocationType: dst?.location_type || 'WAREHOUSE',
        productId: t.product_id,
        productName: formatProductLabel(t.product_id, prod?.product_name),
        sku: prod?.sku || `SKU-${t.product_id}`,
        unit: prod?.unit || 'Units',
        quantity: Number(t.quantity || 0),
        status: (t.status || 'PENDING').toUpperCase(),
        transferDate: safeFormatDate(t.transfer_date) || '—',
        isCurrentWarehouseSource: Number(t.source_location_id) === whId,
        isCurrentWarehouseDestination: Number(t.destination_location_id) === whId,
      };
    });
  },

  async createStockTransfer(transferPayload) {
    return api.stockTransfers.create({
      source_location_id: Number(transferPayload.sourceLocationId),
      destination_location_id: Number(transferPayload.destinationLocationId),
      product_id: Number(transferPayload.productId),
      quantity: Number(transferPayload.quantity),
    });
  },

  async dispatchStockTransfer(transferId) {
    return api.stockTransfers.updateStatus(transferId, 'IN_TRANSIT');
  },

  async receiveStockTransfer(transferId) {
    return api.stockTransfers.updateStatus(transferId, 'COMPLETED');
  },

  async cancelStockTransfer(transferId) {
    return api.stockTransfers.updateStatus(transferId, 'CANCELLED');
  },

  // --- Settings ---
  async getSettings() {
    const whId = getCurrentWarehouseId();
    const [profile, location] = await Promise.all([
      api.auth.getMe().catch(() => null),
      whId ? api.locations.getById(whId).catch(() => null) : null,
    ]);

    let savedLocal = {};
    try {
      savedLocal = JSON.parse(localStorage.getItem(`stocksense_wh_settings_${whId}`) || '{}') || {};
    } catch {
      savedLocal = {};
    }

    return {
      warehouseId: whId,
      warehouseName: location?.location_name || `Warehouse #${whId}`,
      code: `WH-${String(whId).padStart(2, '0')}`,
      managerName: profile?.name || 'Warehouse Manager',
      phone: profile?.phone || '',
      email: profile?.email || '',
      operatingHours: savedLocal.operatingHours || '24/7 Operations',
      address: location?.address || '',
      city: savedLocal.city || '',
      state: savedLocal.state || '',
      pincode: savedLocal.pincode || '',
      totalCapacitySqFt: savedLocal.totalCapacitySqFt || 45000,
      maxPalletsCapacity: savedLocal.maxPalletsCapacity || 1200,
      autoNotifyManagers: savedLocal.autoNotifyManagers ?? true,
      partialAllocationAllowed: savedLocal.partialAllocationAllowed ?? true,
    };
  },

  async updateSettings(settings) {
    const whId = getCurrentWarehouseId();
    if (settings.managerName || settings.phone !== undefined) {
      await api.auth.updateProfile({
        name: settings.managerName?.trim(),
        phone: settings.phone?.trim() || null,
      });
    }

    localStorage.setItem(`stocksense_wh_settings_${whId}`, JSON.stringify(settings));
    return settings;
  },
};
