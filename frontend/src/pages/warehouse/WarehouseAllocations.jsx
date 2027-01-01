import { useState, useEffect } from "react";
import { warehouseService } from "../../services/warehouseService";
import { useToast } from "../../context/ToastContext";
import PageHeader from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import LoadingSpinner from "../../components/ui/LoadingSpinner";
import EmptyState from "../../components/ui/EmptyState";
import AllocationBreakdown from "../../components/common/AllocationBreakdown";
import { Layers, RefreshCw } from "lucide-react";

const STATUS_BADGE = {
  "Pending": "warning",
  "Accepted": "success",
  "Partially Allocated": "info",
  "Dispatched": "info",
  "Delivered": "success",
  "Rejected": "danger",
  "Confirmed": "success",
};

export default function WarehouseAllocations() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const loadAllocations = async () => {
    setLoading(true);
    try {
      const d = await warehouseService.getAllocations();
      setData(d);
      const list = d?.activeAllocations ?? [];
      setSelected((prev) => {
        if (!prev) return list[0] || null;
        return list.find((a) => Number(a.orderId) === Number(prev.orderId)) || list[0] || null;
      });
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to load allocations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllocations();
  }, []);

  if (loading) return <div className="flex justify-center py-16"><LoadingSpinner size="lg" /></div>;

  const allocations = data?.activeAllocations ?? [];

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeader
          title="Allocations"
          subtitle="Active inventory allocations across accepted and partially fulfilled shop orders (newest first)."
        />
        <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadAllocations}>
          Refresh
        </Button>
      </div>

      {allocations.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No active allocations"
          description="Accepted and partially allocated shop orders will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Sidebar list */}
          <div className="space-y-2.5 max-h-[75vh] overflow-y-auto pr-1">
            {allocations.map((alloc) => {
              const isSel = Number(selected?.orderId) === Number(alloc.orderId);
              const pct = Number.isFinite(alloc.progressPct) ? alloc.progressPct : 0;
              return (
                <button
                  key={alloc.orderId}
                  onClick={() => setSelected(alloc)}
                  className={`w-full text-left p-4 rounded-xl border transition-all ${
                    isSel
                      ? "border-blue-500 bg-blue-50 shadow-xs"
                      : "border-gray-200 bg-white hover:border-blue-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-blue-700">{alloc.orderNumber}</span>
                    <Badge variant={STATUS_BADGE[alloc.status] || "neutral"}>{alloc.status}</Badge>
                  </div>
                  <p className="text-sm font-medium text-gray-800 mt-1 truncate">{alloc.shopName}</p>
                  <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
                    <span>{alloc.items?.length || 0} product(s) · {alloc.allocations?.length || 1} warehouse(s)</span>
                    <span className="font-semibold text-gray-700">
                      {alloc.totalAllocatedUnits}/{alloc.totalRequestedUnits} units ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-gray-200 rounded-full mt-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-green-500" : "bg-blue-500"}`}
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail pane */}
          <div className="lg:col-span-2">
            {selected ? (
              <Card className="p-6 space-y-5">
                <div className="flex items-start justify-between flex-wrap gap-3 border-b border-gray-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-gray-900 text-lg font-mono">{selected.orderNumber}</h3>
                      <Badge variant={STATUS_BADGE[selected.status] || "neutral"} className="text-xs">
                        {selected.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-700 font-medium mt-0.5">{selected.shopName}</p>
                    <p className="text-xs text-gray-500 mt-0.5">Order Date: {selected.orderDate}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500 uppercase tracking-wide">Fulfillment Progress</p>
                    <p className="text-lg font-bold text-blue-700">
                      {selected.totalAllocatedUnits} / {selected.totalRequestedUnits} units ({selected.progressPct ?? 0}%)
                    </p>
                  </div>
                </div>

                {/* Overall progress bar */}
                <div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        (selected.progressPct ?? 0) >= 100 ? "bg-green-500" : "bg-blue-600"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, selected.progressPct ?? 0))}%` }}
                    />
                  </div>
                </div>

                {/* Requested vs Allocated Items Table */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Order Items & Allocation Status</h4>
                  <div className="overflow-x-auto border border-gray-200 rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          {["Product", "SKU", "Requested", "Allocated", "Remaining", "Progress"].map((h) => (
                            <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-gray-600">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selected.items?.map((it, i) => {
                          const itemPct = Number.isFinite(it.progressPct) ? it.progressPct : 0;
                          return (
                            <tr key={it.orderItemId || i} className="border-t border-gray-200">
                              <td className="px-4 py-2.5 font-medium text-gray-900">{it.productName}</td>
                              <td className="px-4 py-2.5 font-mono text-xs text-gray-500">{it.sku}</td>
                              <td className="px-4 py-2.5 text-gray-700">
                                {it.requestedQuantity} {it.unit}
                              </td>
                              <td className="px-4 py-2.5 font-semibold text-blue-700">
                                {it.allocatedQuantity} {it.unit}
                              </td>
                              <td className="px-4 py-2.5">
                                <span className={it.remainingQuantity > 0 ? "text-amber-700 font-semibold" : "text-green-600"}>
                                  {it.remainingQuantity} {it.unit}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 w-32">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${itemPct >= 100 ? "bg-green-500" : "bg-blue-500"}`}
                                      style={{ width: `${Math.min(100, Math.max(0, itemPct))}%` }}
                                    />
                                  </div>
                                  <span className="text-xs font-medium text-gray-600 w-9 text-right">{itemPct}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Multi-warehouse allocation breakdown */}
                <AllocationBreakdown order={selected} readOnly={true} />
              </Card>
            ) : (
              <Card className="p-16 text-center text-gray-500">Select an order allocation to view details</Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
