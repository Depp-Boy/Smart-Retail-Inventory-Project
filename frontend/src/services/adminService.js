import api from './api';

export const adminService = {
  // ─── Dashboard Metrics ────────────────────────────────────────────────────────
  async getDashboardMetrics() {
    const [usersRes, locationsRes, dbHealthRes, auditHealthRes, recentAuditRes] = await Promise.all([
      api.users.list({ limit: 200 }).catch(() => []),
      api.locations.list({ limit: 100 }).catch(() => []),
      api.health.getDbHealth().catch((err) => ({ connected: false, error: err?.message || 'Unreachable' })),
      api.audit.health().catch((err) => ({ connected: false, error: err?.message || 'Unreachable' })),
      api.audit.list({ limit: 6 }).catch(() => ({ items: [] })),
    ]);

    const users = Array.isArray(usersRes) ? usersRes : [];
    const locations = Array.isArray(locationsRes) ? locationsRes : [];

    const shopOwners = users.filter((u) => u.role === 'SHOP_OWNER').length;
    const warehouseManagers = users.filter((u) => u.role === 'WAREHOUSE_MANAGER').length;
    const warehouseWorkers = users.filter((u) => u.role === 'WAREHOUSE_WORKER').length;
    const admins = users.filter((u) => u.role === 'ADMIN').length;

    const warehouses = locations.filter((l) => l.location_type === 'MAIN_WAREHOUSE' || l.location_type === 'SUB_WAREHOUSE').length;
    const shops = locations.filter((l) => l.location_type === 'SHOP').length;

    return {
      totalUsers: users.length,
      shopOwners,
      warehouseManagers,
      warehouseWorkers,
      admins,
      totalLocations: locations.length,
      warehousesCount: warehouses,
      shopsCount: shops,
      databaseConnected: Boolean(dbHealthRes?.connected),
      databaseLatencyMs: dbHealthRes?.latency_ms ?? null,
      auditStoreConnected: Boolean(auditHealthRes?.connected),
      auditStoreDatabase: auditHealthRes?.database || 'stocksense_audit',
      recentEvents: recentAuditRes?.items || [],
      usersList: users,
      locationsList: locations,
    };
  },

  // ─── User Management ──────────────────────────────────────────────────────────
  async getUsers(params = {}) {
    const [users, locations] = await Promise.all([
      api.users.list(params),
      api.locations.list({ limit: 100 }).catch(() => []),
    ]);

    const locMap = new Map();
    for (const l of locations || []) {
      locMap.set(l.location_id, l);
    }

    return (users || []).map((u) => {
      const loc = u.location_id ? locMap.get(u.location_id) : null;
      return {
        id: u.user_id,
        userId: u.user_id,
        name: u.name,
        email: u.email,
        role: u.role,
        locationId: u.location_id,
        locationName: loc ? `${loc.location_name} (${loc.location_type})` : 'None / Global',
        locationType: loc?.location_type || null,
        phone: u.phone || '—',
      };
    });
  },

  async createUser(userData) {
    return api.users.create({
      name: userData.name.trim(),
      email: userData.email.trim().toLowerCase(),
      password: userData.password,
      role: userData.role.toUpperCase(),
      location_id: userData.locationId ? Number(userData.locationId) : null,
      phone: userData.phone?.trim() || null,
    });
  },

  async updateUser(userId, updateData) {
    const payload = {};
    if (updateData.name !== undefined) payload.name = updateData.name.trim();
    if (updateData.phone !== undefined) payload.phone = updateData.phone.trim();
    if (updateData.role !== undefined) payload.role = updateData.role;
    if (updateData.locationId !== undefined) {
      payload.location_id = updateData.locationId ? Number(updateData.locationId) : null;
    }
    return api.users.update(userId, payload);
  },

  // ─── Location Management ──────────────────────────────────────────────────────
  async getLocations(params = {}) {
    const locations = await api.locations.list(params);
    const locMap = new Map();
    for (const l of locations || []) {
      locMap.set(l.location_id, l);
    }

    return (locations || []).map((l) => {
      const parent = l.parent_location_id ? locMap.get(l.parent_location_id) : null;
      return {
        id: l.location_id,
        locationId: l.location_id,
        name: l.location_name,
        type: l.location_type,
        address: l.address,
        parentLocationId: l.parent_location_id,
        parentLocationName: parent ? parent.location_name : null,
      };
    });
  },

  async createLocation(locationData) {
    return api.locations.create({
      location_name: locationData.name.trim(),
      location_type: locationData.type.toUpperCase(),
      address: locationData.address.trim(),
      parent_location_id: locationData.parentLocationId ? Number(locationData.parentLocationId) : null,
    });
  },

  // ─── Inventory Overview ───────────────────────────────────────────────────────
  async getInventoryOverview(locationId = null, params = {}) {
    const [locations, items] = await Promise.all([
      api.locations.list({ limit: 100 }),
      locationId
        ? api.inventory.listByLocation(locationId, params)
        : api.inventory.listAll(params),
    ]);

    const locMap = new Map();
    for (const l of locations || []) {
      locMap.set(l.location_id, l);
    }

    const formattedItems = (items || []).map((item) => {
      const total = Number(item.quantity);
      const reserved = Number(item.reserved_quantity);
      const available = Number(item.available_quantity);
      const reorder = Number(item.product?.reorder_threshold || 50);

      let status = 'In Stock';
      if (available <= 0) status = 'Out of Stock';
      else if (available <= reorder) status = 'Low Stock';

      const loc = locMap.get(item.location_id);

      return {
        id: item.inventory_id,
        inventoryId: item.inventory_id,
        productId: item.product_id,
        productName: item.product?.product_name || `Product #${item.product_id}`,
        sku: item.product?.sku || `SKU-${item.product_id}`,
        category: item.product?.category || 'General',
        locationId: item.location_id,
        locationName: loc ? loc.location_name : `Location #${item.location_id}`,
        locationType: loc?.location_type || 'Unknown',
        totalQuantity: total,
        reservedQuantity: reserved,
        availableQuantity: available,
        reorderThreshold: reorder,
        unit: item.product?.unit || 'Units',
        price: Number(item.product?.price || 0),
        status,
        lastUpdated: item.last_updated ? new Date(item.last_updated).toLocaleString() : '—',
      };
    });

    return {
      locations: locations || [],
      items: formattedItems,
      isAggregate: !locationId,
    };
  },

  // ─── Audit Logs ───────────────────────────────────────────────────────────────
  async getAuditLogs(params = {}) {
    const res = await api.audit.list(params);
    return {
      total: res?.total || 0,
      skip: res?.skip || 0,
      limit: res?.limit || 50,
      items: (res?.items || []).map((e) => ({
        id: e.audit_id,
        auditId: e.audit_id,
        eventType: e.event_type,
        actorId: e.actor_id,
        actorRole: e.actor_role || 'SYSTEM',
        entityType: e.entity_type,
        entityId: e.entity_id,
        locationId: e.location_id,
        timestamp: new Date(e.timestamp).toLocaleString(),
        rawTimestamp: e.timestamp,
        details: e.details || {},
      })),
    };
  },

  // ─── System Health ────────────────────────────────────────────────────────────
  async getSystemHealth() {
    const [dbHealth, auditHealth, apiHealth] = await Promise.allSettled([
      api.health.getDbHealth(),
      api.audit.health(),
      api.health.getHealth(),
    ]);

    return {
      database: dbHealth.status === 'fulfilled' ? dbHealth.value : { connected: false, error: 'Database service unreachable' },
      auditStore: auditHealth.status === 'fulfilled' ? auditHealth.value : { connected: false, error: 'MongoDB store unreachable' },
      api: apiHealth.status === 'fulfilled' ? apiHealth.value : { status: 'degraded' },
    };
  },
};
