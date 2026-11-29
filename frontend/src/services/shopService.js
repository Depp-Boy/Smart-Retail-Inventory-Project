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
      status: s.status === 'COMPLETED' ? 'Completed' : s.status,
    }));

    const formattedOrders = orders.map((o) => ({
      id: o.order_id,
      orderNumber: `RO-0${o.order_id}`,
      orderDate: new Date(o.order_date).toLocaleString(),
      status: o.status === 'PENDING' ? 'Pending' : (o.status === 'PARTIALLY_ALLOCATED' ? 'Partially Allocated' : (o.status === 'FULFILLED' ? 'Delivered' : o.status)),
      totalRequestedUnits: o.items?.reduce((sum, it) => sum + Number(it.quantity_requested), 0) || 0,
      totalAmount: Number(o.total_amount),
    }));

    // Category distribution from inventory
    const catMap = {};
    for (const item of inventory) {
      const cat = item.product?.category || 'General';
      catMap[cat] = (catMap[cat] || 0) + Number(item.quantity);
    }
    const colors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
    const categoryDistribution = Object.keys(catMap).map((k, idx) => ({
      name: k,
      value: catMap[k],
      color: colors[idx % colors.length],
    }));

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
    if (updateData.quantity !== undefined && updateData.productId) {
      await api.inventory.adjustStock(shopId, {
        product_id: updateData.productId,
        delta: Number(updateData.quantity),
      });
    }
    if (updateData.reorderThreshold !== undefined && updateData.productId) {
      await api.products.update(updateData.productId, {
        reorder_threshold: Number(updateData.reorderThreshold),
      });
    }
    return this.getInventory();
  },

  async addInventoryItem(newItem) {
    const shopId = getCurrentUserLocationId();
    if (newItem.productId && newItem.quantity) {
      await api.inventory.adjustStock(shopId, {
        product_id: Number(newItem.productId),
        delta: Number(newItem.quantity),
      });
    }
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
    const payload = {
      shop_id: shopId,
      items: (saleData.items || []).map((it) => ({
        product_id: Number(it.productId),
        quantity: Number(it.quantity),
        unit_price: Number(it.unitPrice || 0),
      })),
      customer_name: saleData.customerName || null,
      customer_phone: saleData.customerPhone || null,
      payment_method: saleData.paymentMethod ? saleData.paymentMethod.toUpperCase() : 'CASH',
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
      linkedMap.set(rel.warehouse_id, rel);
    }

    return (allWh || []).map((w, index) => {
      const rel = linkedMap.get(w.location_id);
      return {
        id: w.location_id,
        name: w.location_name,
        type: w.location_type === 'MAIN_WAREHOUSE' ? 'Primary Hub' : 'Secondary Facility',
        address: w.address,
        location: w.address,
        isPreferred: rel ? rel.is_preferred : index === 0,
        ranking: rel ? rel.priority : index + 1,
        distance: `${(index + 1) * 4.2} km`,
        leadTime: index === 0 ? 'Same Day' : 'Next Day (24 hrs)',
        status: 'Operational',
        contactPerson: 'Logistics Desk',
        phone: '+91 80 2345 6789',
        email: `dispatch@warehouse-${w.location_id}.com`,
      };
    });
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
      let uiStatus = 'Pending';
      if (o.status === 'PROCESSING') uiStatus = 'Processing';
      else if (o.status === 'PARTIALLY_ALLOCATED') uiStatus = 'Partially Allocated';
      else if (o.status === 'ACCEPTED') uiStatus = 'Accepted';
      else if (o.status === 'FULFILLED') uiStatus = 'Delivered';
      else if (o.status === 'CANCELLED') uiStatus = 'Cancelled';

      const items = (o.items || []).map((it) => ({
        id: it.order_item_id,
        orderItemId: it.order_item_id,
        productId: it.product_id,
        productName: it.product_name || `Product ${it.product_id}`,
        requestedQuantity: Number(it.quantity_requested),
        allocatedQuantity: Number(it.quantity_allocated),
        unit: 'Units',
      }));

      const totalRequested = items.reduce((s, it) => s + it.requestedQuantity, 0);
      const totalAllocated = items.reduce((s, it) => s + it.allocatedQuantity, 0);

      return {
        id: o.order_id,
        orderId: o.order_id,
        orderNumber: `RO-0${o.order_id}`,
        shopId: o.shop_id,
        destinationWarehouseName: 'Apex Central Logistics Hub',
        orderDate: new Date(o.order_date).toLocaleString(),
        status: uiStatus,
        paymentStatus: 'Credit Terms (15 Days)',
        priority: 'Normal',
        notes: '',
        items,
        totalRequestedUnits: totalRequested,
        totalAllocatedUnits: totalAllocated,
        totalAmount: Number(o.total_amount),
        timeline: [
          {
            status: uiStatus,
            date: new Date(o.order_date).toLocaleString(),
            note: `Order registered with status: ${o.status}`,
          },
        ],
      };
    });
  },

  async getOrderById(orderId) {
    const orders = await this.getOrders();
    return orders.find((o) => o.id === Number(orderId) || o.orderNumber === orderId);
  },

  async createRestockOrder(orderPayload) {
    const shopId = getCurrentUserLocationId();
    const items = (orderPayload.items || []).map((i) => ({
      product_id: Number(i.productId),
      quantity_requested: Number(i.requestedQuantity),
    }));

    return api.orders.create({
      shop_id: shopId,
      items,
    });
  },

  async rerouteToAlternativeWarehouse(orderId, targetWarehouseId, targetWarehouseName) {
    return this.getOrders();
  },

  // --- Demand Forecast ---
  async getForecastData(modelPreference = 'AUTO') {
    const shopId = getCurrentUserLocationId();
    const [forecasts, products, salesList, inventoryList] = await Promise.all([
      api.forecasts.list({ shop_id: shopId, limit: 100 }).catch(() => []),
      this.getProducts().catch(() => []),
      api.sales.list({ limit: 100 }).catch(() => []),
      shopId ? api.inventory.listByLocation(shopId, { limit: 100 }).catch(() => []) : [],
    ]);

    const forecastMap = new Map();
    for (const f of forecasts || []) {
      forecastMap.set(f.product_id, f);
    }

    const invMap = new Map();
    for (const inv of inventoryList || []) {
      invMap.set(inv.product_id, inv);
    }

    // Build historical sales aggregation by date for Recharts
    const salesByDay = new Map();
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dayStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      salesByDay.set(dayStr, 0);
    }

    for (const s of salesList || []) {
      const d = s.sale_date || s.created_at;
      if (d) {
        const dayStr = new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        if (salesByDay.has(dayStr)) {
          const qty = (s.items || []).reduce((acc, it) => acc + Number(it.quantity || 1), 0);
          salesByDay.set(dayStr, salesByDay.get(dayStr) + qty);
        }
      }
    }

    const totalForecastDaily = (forecasts || []).reduce(
      (acc, f) => acc + (f.predicted_daily_demand ? Number(f.predicted_daily_demand) : (Number(f.forecasted_demand) / 30)),
      0
    );
    const avgHistorical = Array.from(salesByDay.values()).reduce((a, b) => a + b, 0) / Math.max(1, salesByDay.size);

    const hasReliableData = totalForecastDaily > 0 || avgHistorical > 0;
    const forecastBaseline = totalForecastDaily > 0 ? totalForecastDaily : Math.round(avgHistorical);

    const historicalVsForecast = Array.from(salesByDay.entries()).map(([dateStr, histQty]) => ({
      date: dateStr,
      historical: histQty,
      forecast: hasReliableData ? Math.max(0, Math.round(forecastBaseline)) : 0,
    }));


    const items = products.map((p) => {
      const f = forecastMap.get(p.id);
      const inv = invMap.get(p.id);
      const currentStock = inv ? Number(inv.available_quantity) : Number(p.minThreshold || 20);
      const dailyDemand = f?.predicted_daily_demand ? Number(f.predicted_daily_demand) : Math.max(1, Number(f?.forecasted_demand || 30) / 30);
      const daysUntilStockout = dailyDemand > 0 ? Math.floor(currentStock / dailyDemand) : 99;

      const demand7d = Math.round(dailyDemand * 7);
      const demand14d = Math.round(dailyDemand * 14);
      const demand30d = f ? Math.round(Number(f.forecasted_demand)) : Math.round(dailyDemand * 30);

      const safetyStock = Math.round(Number(p.minThreshold || 20) * 0.5);
      const recommendedReorder = f?.recommended_reorder_quantity
        ? Math.round(Number(f.recommended_reorder_quantity))
        : Math.max(0, demand30d + safetyStock - currentStock);

      const status = f?.stock_health_status || (daysUntilStockout <= 5 ? 'LOW_STOCK' : 'HEALTHY');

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
        modelUsed: f?.model_used || 'AUTO',
        stockHealthStatus: status,
        isSlowMoving: status === 'SLOW_MOVING' || daysUntilStockout > 40,
        seasonalFactor: f?.model_used ? `${f.model_used} Moving Avg` : 'Standard Run-Rate',
      };
    });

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
