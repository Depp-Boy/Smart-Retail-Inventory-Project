import { useState, useEffect } from "react";
import { PlusCircle, Truck, ArrowRight, RefreshCw } from "lucide-react";
import { warehouseService } from "../../services/warehouseService";
import { useToast } from "../../context/ToastContext";
import PageHeader from "../../components/ui/PageHeader";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import DataTable from "../../components/common/DataTable";

const STATUS_BADGE = {
  "Staged": "neutral",
  "Ready for Dispatch": "warning",
  "In Transit": "info",
  "Delivered": "success",
};

const NEXT_STATUS = {
  "Staged": "Ready for Dispatch",
  "Ready for Dispatch": "In Transit",
  "In Transit": "Delivered",
};

const EMPTY_FORM = {
  allocationId: "",
  orderId: "",
  productId: "",
  carrierName: "Warehouse Fleet",
  vehicleNumber: "",
  totalItemsCount: 1,
  notes: "",
};

export default function WarehouseDispatch() {
  const { toast } = useToast();
  const [dispatches, setDispatches] = useState([]);
  const [rawAllocations, setRawAllocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("All");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const loadDispatches = async () => {
    setLoading(true);
    try {
      const list = await warehouseService.getDispatches();
      setDispatches(list);
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to load dispatches.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDispatches();
  }, []);

  const handleOpenCreate = async () => {
    setForm(EMPTY_FORM);
    setCreateOpen(true);
    try {
      const res = await warehouseService.getAllocations();
      const allocs = (res.rawAllocations || []).filter(
        (a) => !["DISPATCHED", "CANCELLED"].includes((a.status || "").toUpperCase())
      );
      setRawAllocations(allocs);
    } catch {
      setRawAllocations([]);
    }
  };

  const tabs = ["All", "Staged", "Ready for Dispatch", "In Transit", "Delivered"];
  const filtered = statusFilter === "All" ? dispatches : dispatches.filter((d) => d.status === statusFilter);

  const handleSelectAllocation = (allocIdStr) => {
    const allocId = Number(allocIdStr);
    const sel = rawAllocations.find((a) => Number(a.allocationId) === allocId);
    if (!sel) {
      setForm((p) => ({ ...p, allocationId: "", orderId: "", productId: "", totalItemsCount: 1 }));
      return;
    }
    setForm((p) => ({
      ...p,
      allocationId: sel.allocationId,
      orderId: sel.orderId,
      productId: sel.productId,
      totalItemsCount: sel.allocatedQuantity || 1,
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await warehouseService.createDispatch({
        ...form,
        totalItemsCount: Number(form.totalItemsCount),
      });
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      await loadDispatches();
      toast.success("Dispatch created successfully.");
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to create dispatch.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (d) => {
    const next = NEXT_STATUS[d.status];
    if (!next) return;
    setUpdatingId(d.id);
    try {
      await warehouseService.updateDispatchStatus(d.id, next);
      await loadDispatches();
      toast.success(`Dispatch ${d.id} → ${next}`);
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to update dispatch status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const columns = [
    { key: "id", label: "Dispatch ID", render: (v) => <span className="font-mono text-sm text-gray-700">{v}</span> },
    { key: "orderNumber", label: "Order #", render: (v) => <span className="font-mono text-blue-700 font-semibold">{v}</span> },
    { key: "shopName", label: "Destination Shop", sortable: true },
    {
      key: "items",
      label: "Products",
      render: (items) => (
        <div className="space-y-0.5 max-w-xs">
          {(items || []).length === 0 ? (
            <span className="text-xs text-gray-400">—</span>
          ) : (
            items.map((it, idx) => (
              <p key={it.dispatchItemId || idx} className="text-xs text-gray-700 truncate">
                {it.productName} <span className="text-gray-500">({it.quantity} {it.unit})</span>
              </p>
            ))
          )}
        </div>
      ),
    },
    { key: "vehicleNumber", label: "Tracking Ref", render: (v) => <span className="font-mono text-xs">{v}</span> },
    { key: "dispatchedAt", label: "Dispatched At", render: (v) => <span className="text-xs text-gray-500">{v}</span> },
    { key: "status", label: "Status", sortable: true, render: (v) => <Badge variant={STATUS_BADGE[v] || "neutral"}>{v}</Badge> },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeader title="Dispatch" subtitle="Prepare, schedule, and track outgoing deliveries to shops." />
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadDispatches} disabled={loading}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" icon={PlusCircle} onClick={handleOpenCreate}>
            Create Dispatch
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setStatusFilter(t)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              statusFilter === t ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        searchKeys={["id", "orderNumber", "shopName", "vehicleNumber"]}
        loading={loading}
        emptyMessage="No dispatches found."
        actions={(row) =>
          NEXT_STATUS[row.status] ? (
            <button
              onClick={() => handleStatusUpdate(row)}
              disabled={updatingId === row.id}
              className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium disabled:opacity-50"
            >
              {updatingId === row.id ? (
                "…"
              ) : (
                <>
                  <ArrowRight className="w-3 h-3" /> {NEXT_STATUS[row.status]}
                </>
              )}
            </button>
          ) : (
            <span className="text-xs text-gray-400">Completed</span>
          )
        }
      />

      {/* Create Dispatch Modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create New Dispatch" size="lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Allocated Order Item <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.allocationId}
              onChange={(e) => handleSelectAllocation(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">— Select an active allocation —</option>
              {rawAllocations.map((a) => (
                <option key={a.allocationId} value={a.allocationId}>
                  {a.orderNumber} · {a.shopName} · {a.productName} ({a.allocatedQuantity} {a.unit})
                </option>
              ))}
            </select>
            {rawAllocations.length === 0 && (
              <p className="text-xs text-amber-600 mt-1">
                No undispatched allocations found. Accept a shop request first to allocate stock.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tracking Reference / Vehicle <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. TRK-BLR-8821"
                value={form.vehicleNumber}
                onChange={(e) => setForm((p) => ({ ...p, vehicleNumber: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Dispatch Quantity <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                required
                value={form.totalItemsCount}
                onChange={(e) => setForm((p) => ({ ...p, totalItemsCount: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Dispatch Notes</label>
              <textarea
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                rows={2}
                placeholder="Carrier instructions or dock notes..."
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={Truck} disabled={saving || !form.allocationId}>
              {saving ? "Creating…" : "Create Dispatch"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
