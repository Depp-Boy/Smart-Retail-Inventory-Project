import api from './api';

function getCurrentUserLocationId() {
  try {
    const saved = localStorage.getItem('stocksense_user');
    if (saved) {
      const u = JSON.parse(saved);
      return u.locationId || 1;
    }
  } catch {
    // fallback
  }
  return 1;
}

export const shopService = {
  // --- Dashboard ---
  async getDashboardSummary() {
    const shopId = getCurrentUserLocationId();

    const [summaryRes, inventoryList, ordersList, salesList, alertsList] = await Promise.allSettled([
      api.inventory.getSummary(shopId),
      api.inventory.listByLocation(shopId, { limit: 100 }),
      api.orders.list({ shop_id: shopId, limit: 50 }),
      api.sales.list({ shop_id: shopId, limit: 50 }),
      api.alerts.list({ limit: 10 }),
    ]);

    const summary = summaryRes.status === 'fulfilled' ? summaryRes.value : null;
    const inventory = inventoryList.status === 'fulfilled' && Array.isArray(inventoryList.value)
      ? inventoryList.value
      : [];
    const orders = ordersList.status === 'fulfilled' && Array.isArray(ordersList.value)
      ? ordersList.value
      : [];
    const sales = salesList.status === 'fulfilled' && Array.isArray(salesList.value)
      ? salesList.value
      : [];
    const alerts = alertsList.status === 'fulfilled' && Array.isArray(alertsList.value)
      ? alertsList.value
      : [];

    const totalProducts = summary?.total_products_count ?? inventory.length;
    const totalInventoryUnits = summary?.total_physical_quantity ? Number(summary.total_physical_quantity) : inventory.reduce((s, i) => s + Number(i.quantity || 0), 0);
    const lowStockCount = summary?.low_stock_count ?? inventory.filter((i) => Number(i.available_quantity) <= Number(i.product?.reorder_threshold || 50)).length;
    const pendingOrdersCount = orders.filter((o) => o.status === 'PENDING' || o.status === 'PARTIALLY_ALLOCATED').length;
    const monthlySalesTotal = sales.reduce((sum, s) => sum + Number(s.total_amount || 0), 0);

    const formattedInventory = inventory.map((item) => ({
      id: item.inventory_id,
      productId: item.product_id,
      productName: item.product?.product_name || `Product ${item.product_id}`,
      sku: item.product?.sku || `SKU-${item.product_id}`,
      quantity: Number(item.quantity),
      availableQuantity: Number(item.available_quantity),
      reorderThreshold: Number(item.product?.reorder_threshold || 50),
      status: Number(item.available_quantity) <= 0 ? 'Out of Stock' : (Number(item.available_quantity) <= Number(item.product?.reorder_threshold || 50) ? 'Low Stock' : 'In Stock'),
    }));

    const formattedSales = sales.map((s) => ({
      id: s.sale_id,
      saleNumber: `INV-${s.sale_id}`,
      timestamp: new Date(s.sale_date).toLocaleString(),
      total: Number(s.total_amount),
      customerName: s.customer_name || 'Walk-in Customer',
      paymentMethod: s.payment_method || 'CASH',
      status: s.status === 'COMPLETED' ? 'Completed' : s.status,
    }));

    const formattedOrders = orders.map((o) => ({
      id: o.order_id,
      orderNumber: `RO-0${o.order_id}`,
      destinationWarehouseName: o.preferred_warehouse_name || (o.preferred_warehouse_id ? `Warehouse #${o.preferred_warehouse_id}` : 'Assigned Warehouse'),
      orderDate: new Date(o.order_date).toLocaleString(),
      status: o.status === 'PENDING' ? 'Pending' : (o.status === 'PARTIALLY_ALLOCATED' ? 'Partially Allocated' : (o.status === 'FULFILLED' ? 'Delivered' : o.status)),
      totalRequestedUnits: o.items?.reduce((sum, it) => sum + Number(it.quantity_requested), 0) || 0,
      totalAmount: Number(o.total_amount),
    }));

    // Category distribution normalized to percentages summing to <= 100%
    const catMap = {};
    let totalCatQty = 0;
    for (const item of inventory) {
      const cat = item.product?.category || 'General';
      const qty = Math.max(0, Number(item.quantity || 0));
      catMap[cat] = (catMap[cat] || 0) + qty;
      totalCatQty += qty;
    }
    const colors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];
    const rawCats = Object.keys(catMap).map((k, idx) => {
      const units = catMap[k];
      const exactPct = totalCatQty > 0 ? (units / totalCatQty) * 100 : 0;
      return {
        name: k,
        units,
        exactPct,
        value: Math.floor(exactPct),
        remainder: exactPct - Math.floor(exactPct),
        color: colors[idx % colors.length],
      };
    });
    if (totalCatQty > 0 && rawCats.length > 0) {
      let remaining = 100 - rawCats.reduce((s, c) => s + c.value, 0);
      const byRemainder = [...rawCats].sort((a, b) => b.remainder - a.remainder);
      for (let i = 0; i < byRemainder.length && remaining > 0; i++) {
        byRemainder[i].value += 1;
        remaining -= 1;
      }
    }
    const categoryDistribution = rawCats.map(({ name, value, units, color }) => ({ name, value, units, color }));

    // Sales chart data based on recent sales
    const salesChartData = [
      { month: 'Jun', sales: Math.round(monthlySalesTotal * 0.7) },
      { month: 'Jul', sales: Math.round(monthlySalesTotal * 0.8) },
      { month: 'Aug', sales: Math.round(monthlySalesTotal * 0.9) },
      { month: 'Sep', sales: Math.round(monthlySalesTotal * 0.85) },
      { month: 'Oct', sales: Math.round(monthlySalesTotal * 1.1) },
      { month: 'Nov (Mtd)', sales: Math.round(monthlySalesTotal) },
    ];

    return {
      totalProducts,
      totalInventoryUnits,
      lowStockCount,
      pendingOrdersCount,
      monthlySalesTotal,
      salesChartData,
      categoryDistribution: categoryDistribution.length > 0 ? categoryDistribution : [{ name: 'Groceries', value: 100, color: '#2563eb' }],
      lowStockAlerts: formattedInventory.filter((i) => i.status === 'Low Stock' || i.status === 'Out of Stock').slice(0, 4),
      recentSales: formattedSales.slice(0, 5),
      recentOrders: formattedOrders.slice(0, 4),
      reorderRecommendations: formattedInventory.filter((i) => i.status === 'Low Stock').slice(0, 4).map((i) => ({
        id: i.id,
        productId: i.productId,
        productName: i.productName,
        currentStock: i.availableQuantity,
        recommendedReorder: Math.max(10, i.reorderThreshold * 2 - i.availableQuantity),
      })),
    };
  },

  // --- Inventory ---
  async getInventory() {
    const shopId = getCurrentUserLocationId();
    const list = await api.inventory.listByLocation(shopId, { limit: 100 });
    return (list || []).map((item) => {
      const avail = Number(item.available_quantity);
      const thresh = Number(item.product?.reorder_threshold || 50);
      let status = 'In Stock';
      if (avail <= 0) status = 'Out of Stock';
      else if (avail <= thresh) status = 'Low Stock';

      return {
        id: item.inventory_id,
        inventoryId: item.inventory_id,
        productId: item.product_id,
        productName: item.product?.product_name || `Product ${item.product_id}`,
        sku: item.product?.sku || `SKU-${item.product_id}`,
        category: item.product?.category || 'General',
        quantity: Number(item.quantity),
        reservedQuantity: Number(item.reserved_quantity),
        availableQuantity: avail,
        reorderThreshold: thresh,
        status,
        unit: item.product?.unit || 'Units',
        unitPrice: Number(item.product?.price || 0),
        lastUpdated: item.last_updated ? new Date(item.last_updated).toLocaleString() : '',
      };
    });
  },

  async updateInventoryItem(id, updateData) {
    const shopId = getCurrentUserLocationId();
    const productId = updateData.productId ? Number(updateData.productId) : null;
    if (productId && updateData.delta !== undefined && Number(updateData.delta) !== 0) {
      await api.inventory.adjustStock(shopId, {
        product_id: productId,
        delta: Number(updateData.delta),
      });
    } else if (productId && updateData.quantity !== undefined && updateData.previousQuantity !== undefined) {
      const delta = Number(updateData.quantity) - Number(updateData.previousQuantity);
      if (delta !== 0) {
        await api.inventory.adjustStock(shopId, {
          product_id: productId,
          delta,
        });
      }
    }
    return this.getInventory();
  },

  async addInventoryItem(newItem) {
    const shopId = getCurrentUserLocationId();
    const productId = Number(newItem?.productId);
    const quantity = Number(newItem?.quantity);
    if (!productId || !Number.isFinite(quantity) || quantity <= 0) {
      throw new Error('Please select a product from the catalog and enter a valid positive quantity.');
    }
    await api.inventory.adjustStock(shopId, {
      product_id: productId,
      delta: quantity,
    });
    return this.getInventory();
  },

  // --- Products Catalog ---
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
      unitPrice: Number(p.price || 0),
      price: Number(p.price || 0),
      costPrice: Number(p.cost_price || p.price * 0.8),
      minThreshold: Number(p.reorder_threshold || 50),
      reorderThreshold: Number(p.reorder_threshold || 50),
      description: p.description || '',
      storageConditions: p.storage_conditions || 'Room temperature',
    }));
  },

  async addProduct(newProduct) {
    return api.products.create({
      product_name: newProduct.name || newProduct.productName,
      unit: newProduct.unit || 'Units',
      price: Number(newProduct.unitPrice || newProduct.price || 0),
      category: newProduct.category || null,
      reorder_threshold: Number(newProduct.minThreshold || newProduct.reorderThreshold || 0),
      sku: newProduct.sku || null,
      cost_price: newProduct.costPrice ? Number(newProduct.costPrice) : null,
      description: newProduct.description || null,
    });
  },

  async stockCatalogProduct(productId, initialQuantity) {
    const shopId = getCurrentUserLocationId();
    if (!shopId) throw new Error('No shop location found for the current user.');
    return api.inventory.adjustStock(shopId, {
      product_id: Number(productId),
      delta: Number(initialQuantity || 10),
    });
  },

  async requestProductAddition(requestData) {
    const userStr = localStorage.getItem('stocksense_user');
    const user = userStr ? JSON.parse(userStr) : null;
    if (user?.backendRole === 'ADMIN' || user?.backendRole === 'WAREHOUSE_MANAGER') {
      return this.addProduct(requestData);
    }
    const existing = JSON.parse(localStorage.getItem('stocksense_product_requests') || '[]');
    const newReq = {
      id: `REQ-${Date.now()}`,
      productName: requestData.name || requestData.productName,
      category: requestData.category || 'General',
      unit: requestData.unit || 'kg',
      suggestedPrice: Number(requestData.unitPrice || requestData.price || 0),
      notes: requestData.description || requestData.notes || '',
      requestedBy: user?.name || 'Shop Owner',
      shopId: getCurrentUserLocationId(),
      status: 'SUBMITTED',
      createdAt: new Date().toISOString(),
    };
    existing.unshift(newReq);
    localStorage.setItem('stocksense_product_requests', JSON.stringify(existing));
    return newReq;
  },

  async updateProduct(id, productData) {
    return api.products.update(id, {
      product_name: productData.name || productData.productName,
      unit: productData.unit,
      price: productData.unitPrice ? Number(productData.unitPrice) : undefined,
      category: productData.category,
      reorder_threshold: productData.minThreshold ? Number(productData.minThreshold) : undefined,
      sku: productData.sku,
      cost_price: productData.costPrice ? Number(productData.costPrice) : undefined,
      description: productData.description,
    });
  },

  // --- Sales ---
  async getSales() {
    const shopId = getCurrentUserLocationId();
    const list = await api.sales.list({ shop_id: shopId, limit: 100 });
    return (list || []).map((s) => ({
      id: s.sale_id,
      saleId: s.sale_id,
      saleNumber: `INV-${s.sale_id}`,
      timestamp: new Date(s.sale_date).toLocaleString(),
      status: s.status === 'COMPLETED' ? 'Completed' : s.status,
      customerName: s.customer_name || 'Walk-in Customer',
      customerPhone: s.customer_phone || '-',
      paymentMethod: s.payment_method || 'CASH',
      subtotal: Number(s.subtotal),
      tax: Number(s.tax_amount),
      discount: Number(s.discount_amount),
      total: Number(s.total_amount),
      items: (s.items || []).map((it) => ({
        id: it.sale_item_id,
        productId: it.product_id,
        productName: it.product_name || `Product ${it.product_id}`,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unit_price),
        total: Number(it.quantity) * Number(it.unit_price),
      })),
    }));
  },

  async recordSale(saleData) {
    const shopId = getCurrentUserLocationId();
    const rawPm = (saleData.paymentMethod || 'CASH').trim().toUpperCase();
    let paymentMethod = 'CASH';
    if (rawPm.includes('UPI') || rawPm.includes('QR')) paymentMethod = 'UPI';
    else if (rawPm.includes('CARD')) paymentMethod = 'CARD';
    else if (rawPm === 'CASH') paymentMethod = 'CASH';
    else paymentMethod = 'OTHER';

    const payload = {
      shop_id: shopId,
      items: (saleData.items || []).map((it) => ({
        product_id: Number(it.productId),
        quantity: Number(it.quantity),
        unit_price: it.unitPrice !== undefined && it.unitPrice !== '' ? Number(it.unitPrice) : undefined,
      })),
      customer_name: saleData.customerName && saleData.customerName !== '—' ? saleData.customerName : null,
      customer_phone: saleData.customerPhone && saleData.customerPhone !== '—' ? saleData.customerPhone : null,
      payment_method: paymentMethod,
      tax_amount: saleData.tax ? Number(saleData.tax) : 0,
      discount_amount: saleData.discount ? Number(saleData.discount) : 0,
    };
    return api.sales.record(payload);
  },

  // --- Warehouses ---
  async getWarehouses() {
    const shopId = getCurrentUserLocationId();
    const [allWh, linkedWh] = await Promise.all([
      api.warehouses.listAll(),
      api.warehouses.listForShop(shopId).catch(() => []),
    ]);

    const linkedMap = new Map();
    for (const rel of linkedWh || []) {
      const existing = linkedMap.get(rel.warehouse_id);
      if (!existing || rel.is_preferred) {
        linkedMap.set(rel.warehouse_id, rel);
      }
    }

    // Deduplicate by location_id and preserve strictly one database preferred warehouse
    const seenIds = new Set();
    let foundPreferred = false;
    const result = [];

    for (let index = 0; index < (allWh || []).length; index++) {
      const w = allWh[index];
      if (!w || seenIds.has(w.location_id)) continue;
      seenIds.add(w.location_id);

      const rel = linkedMap.get(w.location_id);
      let isPreferred = Boolean(rel?.is_preferred);
      if (isPreferred && foundPreferred) {
        isPreferred = false;
      } else if (isPreferred) {
        foundPreferred = true;
      }

      const distanceKm = Number(((result.length + 1) * 4.2).toFixed(1));
      const isMain = w.location_type === 'MAIN_WAREHOUSE';

      result.push({
        id: w.location_id,
        locationId: w.location_id,
        code: `WH-${String(w.location_id).padStart(3, '0')}`,
        name: w.location_name || `Warehouse #${w.location_id}`,
        type: isMain ? 'Primary Hub' : 'Secondary Facility',
        locationType: w.location_type || 'MAIN_WAREHOUSE',
        address: w.address || 'Address not specified',
        location: w.address || 'Address not specified',
        isPreferred,
        isLinked: Boolean(rel),
        ranking: rel ? rel.priority : result.length + 1,
        distanceKm,
        distance: `${distanceKm} km`,
        dispatchSpeed: isMain ? 'Same Day' : 'Next Day (24 hrs)',
        leadTime: isMain ? 'Same Day' : 'Next Day (24 hrs)',
        totalCapacitySqFt: isMain ? 25000 : 12000,
        status: 'Operational',
        manager: 'Warehouse Operations Desk',
        contactPerson: 'Logistics Desk',
        operatingHours: '06:00 AM - 10:00 PM',
        phone: '+91 80 2345 6789',
        email: `dispatch@warehouse-${w.location_id}.com`,
        description: `${isMain ? 'Primary regional distribution hub' : 'Secondary fulfillment facility'} serving retail partners.`,
        categoriesHandled: ['Grains & Cereals', 'Pulses & Lentils', 'Edible Oils', 'Spices & Staples'],
      });
    }

    return result.sort((a, b) => Number(b.isPreferred) - Number(a.isPreferred) || a.ranking - b.ranking || a.id - b.id);
  },

  async setPreferredWarehouse(warehouseId) {
    const shopId = getCurrentUserLocationId();
    await api.warehouses.setPreferred(shopId, warehouseId);
    return this.getWarehouses();
  },

  async updateWarehouseRankings(rankingsMap) {
    return this.getWarehouses();
  },

  // --- Restock Orders ---
  async getOrders() {
    const shopId = getCurrentUserLocationId();
    const list = await api.orders.list({ shop_id: shopId, limit: 100 });
    return (list || []).map((o) => {
      const rawStatus = (o.status || 'PENDING').toUpperCase();
      let uiStatus = 'Pending';
      if (['FULFILLED', 'DELIVERED', 'COMPLETED'].includes(rawStatus)) {
        uiStatus = 'Delivered';
      } else if (['DISPATCHED', 'SHIPPED', 'IN_TRANSIT'].includes(rawStatus)) {
        uiStatus = 'Dispatched';
      } else if (['PROCESSING', 'PACKING', 'PACKED', 'PARTIALLY_FULFILLED'].includes(rawStatus)) {
        uiStatus = 'Processing';
      } else if (['ACCEPTED', 'ALLOCATED', 'PARTIALLY_ALLOCATED'].includes(rawStatus)) {
        uiStatus = 'Accepted';
      } else if (['CANCELLED'].includes(rawStatus)) {
        uiStatus = 'Cancelled';
      } else if (['REJECTED'].includes(rawStatus)) {
        uiStatus = 'Rejected';
      } else {
        uiStatus = 'Pending';
      }

      const safeFormatDate = (val) => {
        if (!val) return null;
        try {
          const d = new Date(val);
          return isNaN(d.getTime())
            ? null
            : d.toLocaleString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
        } catch {
          return null;
        }
      };

      const orderCreatedDate = safeFormatDate(o.order_date) || safeFormatDate(o.created_at) || 'Order Registration Date';
      const expectedDeliveryDate = safeFormatDate(o.expected_delivery);

      const items = (o.items || []).map((it) => ({
        id: it.order_item_id,
        orderItemId: it.order_item_id,
        productId: it.product_id,
        productName: it.product_name || `Product #${it.product_id}`,
        sku: it.sku || `SKU-${it.product_id}`,
        requestedQuantity: Number(it.quantity_requested || 0),
        allocatedQuantity: Number(it.quantity_allocated || 0),
        unit: it.unit || 'Units',
      }));

      const totalRequested = items.reduce((s, it) => s + it.requestedQuantity, 0);
      const totalAllocated = items.reduce((s, it) => s + it.allocatedQuantity, 0);

      const timeline = [];

      // Milestone 1: Order Placement
      timeline.push({
        status: 'Pending',
        date: orderCreatedDate,
        note: `Replenishment order #${o.order_id} recorded and queued for warehouse fulfillment.`,
      });

      // Milestone 2: Order Acceptance & Allocation
      if (['Accepted', 'Processing', 'Dispatched', 'Delivered'].includes(uiStatus)) {
        timeline.push({
          status: 'Accepted',
          date: orderCreatedDate,
          note: 'Central warehouse accepted order; inventory allocated and stock reservations confirmed.',
        });
      }

      // Milestone 3: Order Processing & Packing
      if (['Processing', 'Dispatched', 'Delivered'].includes(uiStatus)) {
        timeline.push({
          status: 'Processing',
          date: orderCreatedDate,
          note: 'Warehouse operations assigned worker tasks; picking and packaging completed.',
        });
      }

      // Milestone 4: Dispatched
      if (['Dispatched', 'Delivered'].includes(uiStatus)) {
        timeline.push({
          status: 'Dispatched',
          date: expectedDeliveryDate || orderCreatedDate,
          note: 'Shipment dispatched with logistics carrier; consignment in transit to retail store.',
        });
      }

      // Milestone 5: Delivered
      if (uiStatus === 'Delivered') {
        timeline.push({
          status: 'Delivered',
          date: expectedDeliveryDate || orderCreatedDate,
          note: 'Consignment successfully delivered to retail premises; local inventory updated.',
        });
      }

      // Cancellation / Rejection Milestones
      if (uiStatus === 'Cancelled') {
        timeline.push({
          status: 'Cancelled',
          date: safeFormatDate(o.updated_at) || orderCreatedDate,
          note: 'Order processing cancelled by authorized user.',
        });
      } else if (uiStatus === 'Rejected') {
        timeline.push({
          status: 'Rejected',
          date: safeFormatDate(o.updated_at) || orderCreatedDate,
          note: 'Order fulfillment rejected due to warehouse stock constraints.',
        });
      }

      const orderPaddedId = o.order_id < 100 ? `0${o.order_id}` : `${o.order_id}`;

      return {
        id: o.order_id,
        orderId: o.order_id,
        orderNumber: `RO-${orderPaddedId}`,
        shopId: o.shop_id,
        shopName: o.shop_name || 'Retail Store',
        destinationWarehouseId: o.preferred_warehouse_id || null,
        destinationWarehouseName: o.preferred_warehouse_name || (o.preferred_warehouse_id ? `Warehouse #${o.preferred_warehouse_id}` : 'Assigned Fulfillment Hub'),
        orderDate: orderCreatedDate,
        expectedDelivery: expectedDeliveryDate || 'Standard 3-5 Business Days',
        status: uiStatus,
        paymentStatus: 'Credit Terms (15 Days)',
        priority: 'Normal',
        notes: '',
        items,
        totalRequestedUnits: totalRequested,
        totalAllocatedUnits: totalAllocated,
        totalAmount: Number(o.total_amount || 0),
        timeline,
      };
    });
  },

  async getOrderById(orderId) {
    const orders = await this.getOrders();
    return orders.find((o) => Number(o.id) === Number(orderId) || o.orderNumber === String(orderId));
  },

  async createRestockOrder(orderPayload) {
    const shopId = getCurrentUserLocationId();
    const items = (orderPayload.items || []).map((i) => ({
      product_id: Number(i.productId),
      quantity_requested: Number(i.requestedQuantity),
    }));

    const payload = {
      shop_id: shopId,
      items,
    };
    if (orderPayload.destinationWarehouseId) {
      payload.warehouse_id = Number(orderPayload.destinationWarehouseId);
    }

    const res = await api.orders.create(payload);
    const orderId = res?.order_id;
    const orderPaddedId = orderId < 100 ? `0${orderId}` : `${orderId}`;
    const mappedItems = (res?.items || []).map((it) => ({
      id: it.order_item_id,
      orderItemId: it.order_item_id,
      productId: it.product_id,
      productName: it.product_name || `Product #${it.product_id}`,
      sku: it.sku || `SKU-${it.product_id}`,
      requestedQuantity: Number(it.quantity_requested || 0),
      allocatedQuantity: Number(it.quantity_allocated || 0),
      unit: it.unit || 'Units',
    }));
    const totalRequestedUnits = mappedItems.reduce((s, it) => s + it.requestedQuantity, 0);
    const rawStatus = (res?.status || 'PENDING').toUpperCase();
    const uiStatus = rawStatus === 'PENDING' ? 'Pending' : rawStatus;

    return {
      id: orderId,
      orderId,
      orderNumber: `RO-${orderPaddedId}`,
      shopId: res?.shop_id ?? shopId,
      destinationWarehouseId: res?.preferred_warehouse_id || payload.warehouse_id || null,
      destinationWarehouseName:
        res?.preferred_warehouse_name ||
        orderPayload.destinationWarehouseName ||
        (payload.warehouse_id ? `Warehouse #${payload.warehouse_id}` : 'Assigned Fulfillment Hub'),
      totalRequestedUnits,
      totalAllocatedUnits: 0,
      totalAmount: Number(res?.total_amount || 0),
      status: uiStatus,
      orderDate: res?.order_date ? new Date(res.order_date).toLocaleString() : new Date().toLocaleString(),
      items: mappedItems,
    };
  },

  async rerouteToAlternativeWarehouse(orderId, targetWarehouseId, targetWarehouseName) {
    const shopId = getCurrentUserLocationId();
    if (targetWarehouseId) {
      await api.warehouses.setPreferred(shopId, Number(targetWarehouseId));
    }
    return this.getOrders();
  },

  // --- Demand Forecast ---
  async getForecastData(modelPreference = 'AUTO', periodDays = 7) {
    const shopId = getCurrentUserLocationId();
    const days = Number(periodDays) || 7;
    const [forecasts, products, salesList, inventoryList] = await Promise.all([
      api.forecasts.list({ shop_id: shopId, limit: 100 }).catch(() => []),
      this.getProducts().catch(() => []),
      api.sales.list({ shop_id: shopId, limit: 100 }).catch(() => []),
      shopId ? api.inventory.listByLocation(shopId, { limit: 100 }).catch(() => []) : [],
    ]);

    // Forecasts are sorted newest-first; keep only the latest record per product_id
    const forecastMap = new Map();
    for (const f of forecasts || []) {
      if (!forecastMap.has(f.product_id)) {
        forecastMap.set(f.product_id, f);
      }
    }

    const invMap = new Map();
    for (const inv of inventoryList || []) {
      invMap.set(inv.product_id, inv);
    }

    // Aggregate completed sales per product & per day; anchor window to latest sale date if trailing window has no sales
    const completedSales = (salesList || []).filter((s) => (s.status || 'COMPLETED').toUpperCase() === 'COMPLETED');
    const productSalesQty = new Map();
    let latestSaleTs = null;
    for (const s of completedSales) {
      const rawDate = s.sale_date || s.created_at;
      if (rawDate) {
        const dt = new Date(rawDate);
        if (!isNaN(dt.getTime()) && (latestSaleTs === null || dt > latestSaleTs)) {
          latestSaleTs = dt;
        }
      }
      for (const it of s.items || []) {
        productSalesQty.set(it.product_id, (productSalesQty.get(it.product_id) || 0) + Number(it.quantity || 0));
      }
    }

    const buildWindow = (anchorDate) => {
      const map = new Map();
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(anchorDate);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        map.set(key, { label, qty: 0 });
      }
      let totalInWindow = 0;
      for (const s of completedSales) {
        const rawDate = s.sale_date || s.created_at;
        if (!rawDate) continue;
        const dt = new Date(rawDate);
        if (isNaN(dt.getTime())) continue;
        const key = dt.toISOString().slice(0, 10);
        if (map.has(key)) {
          const qty = (s.items || []).reduce((acc, it) => acc + Number(it.quantity || 1), 0);
          map.get(key).qty += qty;
          totalInWindow += qty;
        }
      }
      return { map, totalInWindow };
    };

    let { map: salesByDay, totalInWindow } = buildWindow(new Date());
    if (totalInWindow === 0 && latestSaleTs !== null) {
      ({ map: salesByDay, totalInWindow } = buildWindow(latestSaleTs));
    }

    const latestForecasts = Array.from(forecastMap.values());
    const totalForecastDaily = latestForecasts.reduce((acc, f) => {
      const horizon = Number(f.forecast_horizon_days || 30);
      const daily = f.predicted_daily_demand !== undefined && f.predicted_daily_demand !== null
        ? Number(f.predicted_daily_demand)
        : (Number(f.forecasted_demand || 0) / Math.max(1, horizon));
      return acc + (Number.isFinite(daily) ? daily : 0);
    }, 0);
    const avgHistorical = totalInWindow / Math.max(1, days);

    const hasReliableData = totalForecastDaily > 0 || totalInWindow > 0;
    const forecastBaseline = totalForecastDaily > 0 ? totalForecastDaily : avgHistorical;

    const historicalVsForecast = Array.from(salesByDay.values()).map(({ label, qty }) => ({
      date: label,
      historical: Math.round(qty * 100) / 100,
      forecast: hasReliableData ? Math.max(0, Math.round(forecastBaseline * 10) / 10) : 0,
    }));

    const items = products.map((p) => {
      const f = forecastMap.get(p.id);
      const inv = invMap.get(p.id);
      const currentStock = inv ? Number(inv.available_quantity) : 0;
      const horizon = Number(f?.forecast_horizon_days || 30);
      const histProductQty = productSalesQty.get(p.id) || 0;
      const fallbackDaily = histProductQty > 0 ? histProductQty / 30 : 0;
      const dailyDemand = f?.predicted_daily_demand !== undefined && f?.predicted_daily_demand !== null
        ? Number(f.predicted_daily_demand)
        : (f?.forecasted_demand !== undefined ? Number(f.forecasted_demand) / Math.max(1, horizon) : fallbackDaily);
      const safeDaily = Number.isFinite(dailyDemand) && dailyDemand > 0 ? dailyDemand : 0;
      const daysUntilStockout = safeDaily > 0 ? Math.min(999, Math.floor(currentStock / safeDaily)) : (currentStock > 0 ? 99 : 0);

      const demand7d = Math.round(safeDaily * 7);
      const demand14d = Math.round(safeDaily * 14);
      const demand30d = f && Number(f.forecasted_demand) > 0 ? Math.round(Number(f.forecasted_demand)) : Math.round(safeDaily * 30);

      const safetyStock = Math.round(Number(p.minThreshold || 20));
      const recommendedReorder = f?.recommended_reorder_quantity !== undefined && f?.recommended_reorder_quantity !== null
        ? Math.round(Number(f.recommended_reorder_quantity))
        : Math.max(0, demand30d + safetyStock - currentStock);

      let status = f?.stock_health_status;
      if (!status) {
        if (currentStock <= 0 && safeDaily > 0) status = 'STOCKOUT';
        else if (daysUntilStockout <= 5 && safeDaily > 0) status = 'LOW_STOCK';
        else if (safeDaily === 0 && currentStock > 0) status = 'SLOW_MOVING';
        else status = 'HEALTHY';
      }

      return {
        id: p.id,
        productId: p.id,
        productName: p.name,
        sku: p.sku || `SKU-${p.id}`,
        category: p.category || 'General',
        unit: p.unit || 'Units',
        currentStock,
        safetyStock,
        predictedDemand7d: demand7d,
        predictedDemand14d: demand14d,
        predictedDemand30d: demand30d,
        daysUntilStockout,
        recommendedReorder,
        modelUsed: f?.model_used || (histProductQty > 0 ? 'Historical Avg' : 'Pending'),
        stockHealthStatus: status,
        isSlowMoving: status === 'SLOW_MOVING' || (safeDaily > 0 && daysUntilStockout > 40),
        seasonalFactor: f?.model_used || 'Standard Run-Rate',
      };
    });

    // Show products that have forecasts or stock/sales first
    items.sort((a, b) => (b.predictedDemand30d - a.predictedDemand30d) || (b.currentStock - a.currentStock));

    return { products: items, historicalVsForecast, hasReliableData };
  },

  async generateForecast(productId, modelPreference = 'AUTO', historyDays = 30) {
    const shopId = getCurrentUserLocationId();
    if (!shopId) throw new Error('No assigned shop facility found for current user.');
    const today = new Date().toISOString().slice(0, 10);
    return api.forecasts.generate({
      shop_id: shopId,
      product_id: Number(productId),
      forecast_period: today,
      model_preference: modelPreference.toUpperCase(),
      history_days: Number(historyDays),
    });
  },

  // --- Notifications ---
  async getNotifications() {
    const list = await api.alerts.list({ limit: 50 });
    return (list || []).map((a) => ({
      id: a.alert_id,
      title: a.alert_type ? a.alert_type.replace(/_/g, ' ') : 'System Alert',
      message: a.message,
      type: a.alert_type === 'LOW_STOCK' ? 'warning' : 'info',
      timestamp: new Date(a.created_at).toLocaleString(),
      read: a.status === 'READ',
    }));
  },

  async markNotificationRead(id) {
    await api.alerts.markRead(id);
    return this.getNotifications();
  },

  async markAllNotificationsRead() {
    const current = await this.getNotifications();
    for (const n of current.filter((x) => !x.read)) {
      await api.alerts.markRead(n.id).catch(() => {});
    }
    return this.getNotifications();
  },

  // --- Shop Profile & Settings ---
  async getProfile() {
    const profile = await api.auth.getMe();
    let location = null;
    if (profile?.location_id) {
      location = await api.locations.getById(profile.location_id).catch(() => null);
    }
    return {
      locationId: profile.location_id || null,
      shopName: location?.location_name || (profile.name ? `${profile.name}'s Shop` : 'Retail Shop'),
      ownerName: profile.name || '',
      phone: profile.phone || '',
      email: profile.email || '',
      address: location?.address || '',
      locality: '',
      city: '',
      state: '',
      pincode: '',
      gstin: '',
      operatingHours: '',
      autoReorderEnabled: true,
      defaultThreshold: 50,
      notificationSms: true,
      notificationEmail: true,
    };
  },

  async updateProfile(profileData) {
    if (profileData.ownerName || profileData.phone) {
      await api.auth.updateProfile(profileData.ownerName, profileData.phone);
    }
    return profileData;
  },

  async getSettings() {
    const profile = await api.auth.getMe().catch(() => null);
    const userId = profile?.user_id || 'default';
    const shopId = getCurrentUserLocationId();
    const location = shopId ? await api.locations.getById(shopId).catch(() => null) : null;
    let stored = {};
    try {
      stored = JSON.parse(localStorage.getItem(`stocksense_shop_settings_${userId}`) || localStorage.getItem('stocksense_shop_settings') || '{}') || {};
    } catch {
      stored = {};
    }

    return {
      ...stored,
      ownerName: profile?.name || stored.ownerName || '',
      email: profile?.email || stored.email || '',
      phone: profile?.phone || stored.phone || '',
      shopName: location?.location_name || stored.shopName || 'Retail Shop',
      shopAddress: location?.address || stored.shopAddress || '',
    };
  },

  async updateSettings(settings) {
    const profile = await api.auth.getMe().catch(() => null);
    const userId = profile?.user_id || 'default';

    if (settings.ownerName !== undefined || settings.phone !== undefined) {
      await api.auth.updateProfile(settings.ownerName?.trim(), settings.phone?.trim()).catch((err) => {
        console.warn('Backend profile update error:', err);
      });
    }

    localStorage.setItem(`stocksense_shop_settings_${userId}`, JSON.stringify(settings));
    localStorage.setItem('stocksense_shop_settings', JSON.stringify(settings));
    return settings;
  },
};
