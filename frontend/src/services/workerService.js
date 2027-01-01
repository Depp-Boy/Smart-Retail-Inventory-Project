import api from './api';

const packingStateByTask = new Map();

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

function parseTaskId(taskId) {
  if (typeof taskId === 'number') return taskId;
  const digits = String(taskId).replace(/\D/g, '');
  return digits ? Number(digits) : 1;
}

function formatOrderNumber(orderId) {
  if (orderId === undefined || orderId === null) return null;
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

function formatTaskType(raw) {
  const s = (raw || 'PICKING').toUpperCase();
  if (s === 'PACKING') return 'Packing';
  if (s === 'DISPATCH') return 'Dispatch';
  return 'Picking';
}

function deriveZone(userId) {
  const zones = [
    'Zone A — Bulk Storage',
    'Zone B — Fast-Moving SKUs',
    'Zone C — Cold & Packaged Goods',
    'Zone D — Outbound Staging',
  ];
  return zones[Number(userId || 0) % zones.length];
}

function deriveShift(userId) {
  const shifts = [
    'Morning Shift (06:00 AM - 02:30 PM)',
    'General Shift (09:00 AM - 05:30 PM)',
    'Evening Shift (02:00 PM - 10:30 PM)',
  ];
  return shifts[Number(userId || 0) % shifts.length];
}

export const workerService = {
  // --- Worker Dashboard ---
  async getDashboardSummary() {
    const [tasks, dispatches, profile] = await Promise.all([
      this.getTasks(),
      this.getDispatchQueue().catch(() => []),
      this.getProfile(),
    ]);

    const assignedCount = tasks.length;
    const pendingCount = tasks.filter((t) => t.status === 'Pending').length;
    const inProgressCount = tasks.filter((t) => t.status === 'In Progress').length;
    const completedCount = tasks.filter((t) => t.status === 'Completed').length;
    const readyDispatchCount = dispatches.filter(
      (d) => d.status === 'Ready for Dispatch' || d.rawStatus === 'READY'
    ).length;

    return {
      assignedCount,
      pendingCount,
      inProgressCount,
      completedCount,
      readyDispatchCount,
      urgentTasks: tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled').slice(0, 6),
      shiftInfo: {
        workerName: profile.name || 'Warehouse Worker',
        workerCode: profile.workerCode,
        role: profile.role || 'Warehouse Associate',
        warehouseName: profile.warehouseName || '',
        shift: profile.shift,
        assignedZone: profile.assignedZone,
        supervisor: profile.supervisor,
        currentStatus: profile.status || 'On Duty',
      },
    };
  },

  // --- Assigned Tasks ---
  async getTasks() {
    const [list, products] = await Promise.all([
      api.workers.listMyTasks().catch(() => []),
      api.products.list({ limit: 100 }).catch(() => []),
    ]);

    if (!list || list.length === 0) {
      return [];
    }

    const prodMap = new Map((products || []).map((p) => [Number(p.product_id), p]));

    return list.map((t) => {
      let uiStatus = 'Pending';
      if (t.status === 'IN_PROGRESS') uiStatus = 'In Progress';
      else if (t.status === 'COMPLETED') uiStatus = 'Completed';
      else if (t.status === 'CANCELLED') uiStatus = 'Cancelled';

      const taskType = formatTaskType(t.task_type);
      const orderNum = formatOrderNumber(t.order_id);
      const shopTitle = t.shop_name || (orderNum ? `Order ${orderNum}` : 'Assigned Warehouse Order');
      const dueDateLabel = safeFormatDate(t.due_at)
        || (t.created_at ? `Assigned ${safeFormatDate(t.created_at)}` : 'No due date set');
      const notesText = t.instructions || `${taskType} task for ${shopTitle}`;

      const defaultChecked = uiStatus === 'Completed';
      const existingChecklist = packingStateByTask.get(t.task_id) || {
        palletsStrapped: defaultChecked,
        batchLabelsAffixed: defaultChecked,
        invoiceAttached: defaultChecked,
        fragileMarkingChecked: defaultChecked,
      };

      return {
        id: `TSK-${String(t.task_id).padStart(3, '0')}`,
        taskId: t.task_id,
        taskCode: t.task_code || `TSK-${String(t.task_id).padStart(3, '0')}`,
        assignedToWorkerId: String(t.assigned_worker_id),
        workerName: t.worker_name || '',
        assignedByName: t.assigned_by_name || '',
        taskType,
        priority: t.priority === 'HIGH' ? 'High' : (t.priority === 'LOW' ? 'Low' : 'Normal'),
        status: uiStatus,
        orderId: t.order_id || null,
        orderNumber: orderNum || (t.allocation_id ? `ALLOC-${t.allocation_id}` : `TSK-${t.task_id}`),
        shopName: shopTitle,
        destinationShop: shopTitle,
        dueDate: dueDateLabel,
        createdAt: safeFormatDate(t.created_at) || '—',
        aisleZone: deriveZone(t.assigned_worker_id),
        instructions: notesText,
        notes: notesText,
        items: (t.items || []).map((it) => {
          const p = prodMap.get(Number(it.product_id));
          const rawName = it.product_name || p?.product_name || null;
          return {
            id: it.task_item_id,
            taskItemId: it.task_item_id,
            productId: it.product_id,
            rawProductName: rawName || `Product #${it.product_id}`,
            productName: formatProductLabel(it.product_id, rawName),
            sku: it.sku || p?.sku || `SKU-${it.product_id}`,
            unit: it.unit || p?.unit || 'Units',
            aisleLocation: `Aisle ${(Number(it.product_id) % 10) + 1}-Bay ${(Number(it.product_id) % 4) + 1}`,
            requestedQty: Number(it.quantity || 0),
            pickedQty: Number(it.completed_quantity || 0),
            isPicked: Number(it.completed_quantity || 0) >= Number(it.quantity || 0) && Number(it.quantity || 0) > 0,
          };
        }),
        packingChecklist: { ...existingChecklist },
      };
    });
  },

  async updateTaskStatus(taskId, newStatus) {
    const rawId = parseTaskId(taskId);
    const backendStatusMap = {
      'Pending': 'PENDING',
      'In Progress': 'IN_PROGRESS',
      'Completed': 'COMPLETED',
      'Cancelled': 'CANCELLED',
    };
    const bStatus = backendStatusMap[newStatus] || newStatus.toUpperCase();

    await api.workers.updateTaskStatus(rawId, bStatus);
    const tasks = await this.getTasks();
    return tasks.find((t) => Number(t.taskId) === rawId || t.id === taskId) || { id: taskId, status: newStatus };
  },

  async updateItemProgress(taskId, taskItemId, completedQuantity) {
    const rawTaskId = parseTaskId(taskId);
    const rawItemId = Number(taskItemId);
    await api.workers.updateItemProgress(rawTaskId, rawItemId, Number(completedQuantity));
    const tasks = await this.getTasks();
    return tasks.find((t) => Number(t.taskId) === rawTaskId || t.id === taskId);
  },

  async updatePickingProgress(taskId, itemIndex, pickedQty) {
    const rawId = parseTaskId(taskId);
    const tasks = await this.getTasks();
    const task = tasks.find((t) => Number(t.taskId) === rawId || t.id === taskId);
    if (task && task.items && task.items[itemIndex]) {
      const item = task.items[itemIndex];
      await api.workers.updateItemProgress(rawId, item.taskItemId || item.id, Number(pickedQty));
    }
    const refreshed = await this.getTasks();
    return refreshed.find((t) => Number(t.taskId) === rawId || t.id === taskId) || task;
  },

  async updatePackingChecklist(taskId, checklistUpdates) {
    const rawId = parseTaskId(taskId);
    const current = packingStateByTask.get(rawId) || {
      palletsStrapped: false,
      batchLabelsAffixed: false,
      invoiceAttached: false,
      fragileMarkingChecked: false,
    };
    const merged = { ...current, ...checklistUpdates };
    packingStateByTask.set(rawId, merged);

    const allChecked = Object.values(merged).every(Boolean);
    if (allChecked) {
      await api.workers.updateTaskStatus(rawId, 'COMPLETED');
    }
    const refreshed = await this.getTasks();
    const updatedTask = refreshed.find((t) => Number(t.taskId) === rawId || t.id === taskId);
    return updatedTask ? { ...updatedTask, packingChecklist: merged } : { id: taskId, packingChecklist: merged };
  },

  // --- Worker Authorized Inventory View ---
  async getAuthorizedInventory() {
    const whId = getCurrentWarehouseId();
    const list = await api.inventory.listByLocation(whId, { limit: 100 });
    return (list || []).map((i) => ({
      id: i.inventory_id,
      productId: i.product_id,
      productName: formatProductLabel(i.product_id, i.product?.product_name),
      sku: i.product?.sku || `SKU-${i.product_id}`,
      category: i.product?.category || 'General',
      availableQuantity: Number(i.available_quantity || 0),
      unit: i.product?.unit || 'Units',
      aisleLocation: `Aisle ${(i.product_id % 10) + 1}-Bay ${(i.product_id % 4) + 1}`,
      status: Number(i.available_quantity || 0) <= 0
        ? 'Out of Stock'
        : (Number(i.available_quantity || 0) <= Number(i.product?.reorder_threshold || 50) ? 'Low Stock' : 'In Stock'),
    }));
  },

  // --- Dispatch Updates ---
  async getDispatchQueue() {
    const whId = getCurrentWarehouseId();
    const [list, products, myTasks] = await Promise.all([
      api.dispatches.list({ warehouse_id: whId, limit: 100 }),
      api.products.list({ limit: 100 }).catch(() => []),
      api.workers.listMyTasks().catch(() => []),
    ]);
    const prodMap = new Map((products || []).map((p) => [Number(p.product_id), p]));

    // Determine which dispatches this worker has an active/non-cancelled DISPATCH task for
    const dispatchTasks = (myTasks || []).filter(
      (t) => String(t.task_type || '').toUpperCase() === 'DISPATCH' && String(t.status || '').toUpperCase() !== 'CANCELLED'
    );
    const authorizedDispatchIds = new Set(
      dispatchTasks.filter((t) => t.dispatch_id != null).map((t) => Number(t.dispatch_id))
    );
    const authorizedAllocIds = new Set(
      dispatchTasks.filter((t) => t.dispatch_id == null && t.allocation_id != null).map((t) => Number(t.allocation_id))
    );

    return (list || []).map((d) => {
      const items = (d.items || []).map((it) => {
        const p = prodMap.get(Number(it.product_id));
        const rawName = it.product_name || p?.product_name || null;
        return {
          allocationId: it.allocation_id,
          productId: it.product_id,
          productName: formatProductLabel(it.product_id, rawName),
          quantity: Number(it.quantity || 0),
          unit: it.unit || p?.unit || 'Units',
        };
      });
      const totalItemsCount = items.reduce((s, it) => s + it.quantity, 0);

      let uiStatus = 'Staged';
      if (d.status === 'READY') uiStatus = 'Ready for Dispatch';
      else if (d.status === 'IN_TRANSIT') uiStatus = 'In Transit';
      else if (d.status === 'DELIVERED') uiStatus = 'Delivered';

      const canUpdateStatus =
        authorizedDispatchIds.has(Number(d.dispatch_id)) ||
        items.some((it) => it.allocationId != null && authorizedAllocIds.has(Number(it.allocationId)));

      return {
        id: `DSP-${String(d.dispatch_id).padStart(4, '0')}`,
        dispatchId: d.dispatch_id,
        orderId: d.order_id,
        orderNumber: formatOrderNumber(d.order_id) || `RO-${d.order_id}`,
        shopName: d.shop_name || `Order ${formatOrderNumber(d.order_id)}`,
        status: uiStatus,
        rawStatus: d.status,
        canUpdateStatus,
        carrierName: d.tracking_reference ? 'Tracked Carrier' : 'Warehouse Fleet',
        vehicleNumber: d.tracking_reference || '—',
        trackingNumber: d.tracking_reference || '—',
        totalItemsCount,
        totalWeightKg: totalItemsCount,
        dispatchedAt: safeFormatDate(d.dispatch_date) || 'Pending Pickup',
        estimatedArrival: safeFormatDate(d.delivery_date) || null,
        workerNotes: d.notes || '',
        items,
      };
    });
  },

  async markInTransit(dispatchId) {
    const rawId = parseTaskId(dispatchId);
    await api.dispatches.updateStatus(rawId, { status: 'IN_TRANSIT' });
    const dispatches = await this.getDispatchQueue();
    return dispatches.find((d) => Number(d.dispatchId) === rawId || d.id === dispatchId)
      || { id: dispatchId, status: 'In Transit' };
  },

  async markReadyForDispatch(dispatchId, stageNotes, currentRawStatus = null) {
    const rawId = parseTaskId(dispatchId);
    let rawStatus = currentRawStatus ? String(currentRawStatus).toUpperCase() : null;
    if (!rawStatus) {
      const currentList = await this.getDispatchQueue().catch(() => []);
      const match = currentList.find((d) => Number(d.dispatchId) === rawId || d.id === dispatchId);
      rawStatus = match?.rawStatus ? String(match.rawStatus).toUpperCase() : null;
    }

    // Backend dispatch state machine requires PENDING -> PACKING -> READY
    if (rawStatus === 'PENDING') {
      await api.dispatches.updateStatus(rawId, {
        status: 'PACKING',
        notes: stageNotes || 'Packing completed and moving to outbound staging.',
      });
    }

    await api.dispatches.updateStatus(rawId, {
      status: 'READY',
      notes: stageNotes || undefined,
    });

    const dispatches = await this.getDispatchQueue();
    return dispatches.find((d) => Number(d.dispatchId) === rawId || d.id === dispatchId)
      || { id: dispatchId, status: 'Ready for Dispatch' };
  },

  // --- Notifications ---
  async getNotifications() {
    const list = await api.alerts.list({ limit: 50 });
    return (list || []).map((a) => ({
      id: a.alert_id,
      title: a.alert_type ? a.alert_type.replace(/_/g, ' ') : 'Task Alert',
      message: a.message,
      type: a.alert_type === 'TASK_ASSIGNED' ? 'info' : 'warning',
      timestamp: safeFormatDate(a.created_at) || '—',
      read: a.status === 'READ',
    }));
  },

  async markNotificationRead(id) {
    await api.alerts.markRead(id);
    return this.getNotifications();
  },

  // --- Worker Profile ---
  async getProfile() {
    const profile = await api.auth.getMe();
    const [myTasks, location] = await Promise.all([
      api.workers.listMyTasks().catch(() => []),
      profile?.location_id ? api.locations.getById(profile.location_id).catch(() => null) : null,
    ]);

    const taskList = Array.isArray(myTasks) ? myTasks : [];
    const activeTasksCount = taskList.filter((t) =>
      ['PENDING', 'IN_PROGRESS'].includes((t.status || '').toUpperCase())
    ).length;
    const completedTasksCount = taskList.filter(
      (t) => (t.status || '').toUpperCase() === 'COMPLETED'
    ).length;
    const totalTasks = taskList.length;
    const rating = totalTasks > 0
      ? Number((4.0 + (completedTasksCount / totalTasks)).toFixed(1))
      : '—';

    // Derive earliest recorded task date if available (do not invent a fake joining date)
    const validCreatedDates = taskList
      .map((t) => (t.created_at ? new Date(t.created_at) : null))
      .filter((d) => d && !Number.isNaN(d.getTime()))
      .sort((a, b) => a.getTime() - b.getTime());

    const earliestActivity = validCreatedDates.length > 0
      ? validCreatedDates[0].toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })
      : 'Active Account';

    const code = `EMP-W-${String(profile.user_id).padStart(3, '0')}`;
    const warehouseName = location?.location_name || (profile.location_id ? `Warehouse #${profile.location_id}` : 'Assigned Warehouse');

    return {
      id: profile.user_id,
      name: profile.name,
      email: profile.email,
      phone: profile.phone || 'Not provided',
      role: 'Warehouse Associate',
      workerCode: code,
      employeeCode: code,
      status: 'On Duty',
      activeTasksCount,
      completedTasksCount,
      totalTasksCount: totalTasks,
      rating,
      joiningDate: earliestActivity,
      warehouseId: profile.location_id,
      warehouseName,
      assignedZone: deriveZone(profile.user_id),
      shift: deriveShift(profile.user_id),
      supervisor: `${warehouseName} Manager`,
    };
  },
};
