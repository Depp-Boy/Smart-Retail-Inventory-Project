import { useState, useEffect } from "react";
import { PlusCircle, Edit2, RefreshCw } from "lucide-react";
import { warehouseService } from "../../services/warehouseService";
import { useToast } from "../../context/ToastContext";
import PageHeader from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import DataTable from "../../components/common/DataTable";

const STATUS_BADGE = { "In Stock": "success", "Low Stock": "warning", "Out of Stock": "danger" };

export default function WarehouseInventory() {
  const { toast } = useToast();
  const [inventory, setInventory] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [invList, prodList] = await Promise.all([
        warehouseService.getInventory(),
        warehouseService.getProducts().catch(() => []),
      ]);
      setInventory(invList);
      setProducts(prodList);
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to load warehouse inventory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const categories = ["All", ...Array.from(new Set(inventory.map((i) => i.category).filter(Boolean)))];

  const filtered = inventory.filter((i) => {
    const catOk = categoryFilter === "All" || i.category === categoryFilter;
    const stsOk = statusFilter === "All" || i.status === statusFilter;
    return catOk && stsOk;
  });

  const handleAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await warehouseService.addStockEntry(form);
      setAddOpen(false);
      setForm({});
      await loadData();
      toast.success("Stock entry added to warehouse inventory.");
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to add stock entry.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await warehouseService.updateStock(editItem.id, {
        ...form,
        productId: editItem.productId,
        previousQuantity: editItem.totalQuantity,
      });
      setEditItem(null);
      await loadData();
      toast.success("Warehouse stock updated.");
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to update stock.");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (row) => {
    setEditItem(row);
    setForm({ ...row });
  };

  const columns = [
    {
      key: "productName",
      label: "Product",
      sortable: true,
      render: (v, r) => (
        <div>
          <p className="font-medium text-gray-900">#{r.productId} — {v}</p>
          <p className="text-xs text-gray-500 font-mono">{r.sku}</p>
        </div>
      ),
    },
    { key: "category", label: "Category", sortable: true },
    { key: "totalQuantity", label: "Total", sortable: true, render: (v, r) => `${v} ${r.unit}` },
    { key: "reservedQuantity", label: "Reserved", sortable: true, render: (v, r) => `${v} ${r.unit}` },
    {
      key: "availableQuantity",
      label: "Available",
      sortable: true,
      render: (v, r) => (
        <span className={v <= 50 ? "text-orange-700 font-semibold" : "text-green-700 font-semibold"}>
          {v} {r.unit}
        </span>
      ),
    },
    { key: "aisleLocation", label: "Aisle", render: (v) => <span className="text-gray-600 text-sm">{v}</span> },
    { key: "status", label: "Status", render: (v) => <Badge variant={STATUS_BADGE[v] || "neutral"}>{v}</Badge> },
    { key: "lastAuditDate", label: "Last Updated", render: (v) => <span className="text-xs text-gray-500">{v}</span> },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeader
          title="Warehouse Inventory"
          subtitle="Manage all warehouse stock — view, adjust, and audit inventory counts."
        />
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadData} disabled={loading}>
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={PlusCircle}
            onClick={() => {
              setForm({ productId: products[0]?.productId || "", totalQuantity: 50 });
              setAddOpen(true);
            }}
          >
            Add Stock Entry
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-wrap gap-3 items-center">
          <div>
            <label className="text-xs text-gray-500 mr-1">Category:</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 mr-1">Status:</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {["All", "In Stock", "Low Stock", "Out of Stock"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <span className="text-sm text-gray-500 ml-auto">{filtered.length} products</span>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        searchKeys={["productName", "sku", "category"]}
        loading={loading}
        emptyMessage="No inventory items found."
        actions={(row) => (
          <button
            onClick={() => openEdit(row)}
            title="Adjust Stock"
            className="text-blue-600 hover:text-blue-800 p-1 rounded"
          >
            <Edit2 className="w-4 h-4" />
          </button>
        )}
      />

      {/* Add Stock Modal */}
      <Modal isOpen={addOpen} onClose={() => setAddOpen(false)} title="Add Stock Entry" size="md">
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Product <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.productId || ""}
              onChange={(e) => setForm((p) => ({ ...p, productId: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">— Select product —</option>
              {products.map((p) => (
                <option key={p.productId} value={p.productId}>
                  #{p.productId} — {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Quantity to Add <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={1}
              required
              value={form.totalQuantity ?? ""}
              onChange={(e) => setForm((p) => ({ ...p, totalQuantity: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Adding…" : "Add Stock"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Stock Modal */}
      <Modal
        isOpen={!!editItem}
        onClose={() => setEditItem(null)}
        title={`Adjust Stock — ${editItem?.productName || ""}`}
        size="md"
      >
        <form onSubmit={handleEdit} className="space-y-4">
          <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-600 flex justify-between">
            <span>Current Physical Stock: <strong>{editItem?.totalQuantity} {editItem?.unit}</strong></span>
            <span>Reserved: <strong>{editItem?.reservedQuantity} {editItem?.unit}</strong></span>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              New Total Quantity <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={editItem?.reservedQuantity || 0}
              required
              value={form.totalQuantity ?? ""}
              onChange={(e) => setForm((p) => ({ ...p, totalQuantity: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditItem(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Updating…" : "Update Stock"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
