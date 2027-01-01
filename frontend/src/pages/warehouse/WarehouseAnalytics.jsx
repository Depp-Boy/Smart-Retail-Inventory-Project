import { useState, useEffect } from "react";
import { warehouseService } from "../../services/warehouseService";
import { useToast } from "../../context/ToastContext";
import PageHeader from "../../components/ui/PageHeader";
import { Card, StatCard } from "../../components/ui/Card";
import LoadingSpinner from "../../components/ui/LoadingSpinner";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell,
} from "recharts";
import { CheckCircle, TrendingUp, Clock, XCircle, Package, RotateCcw, Info } from "lucide-react";

const REJECTION_COLORS = ["#ef4444", "#f59e0b", "#8b5cf6"];

export default function WarehouseAnalytics() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAnalytics = () => {
    setLoading(true);
    setError(null);
    warehouseService
      .getAnalytics()
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        const msg = err?.message || "Failed to load warehouse analytics data.";
        setError(msg);
        toast.error(msg);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 space-y-4">
        <LoadingSpinner size="lg" />
        <p className="text-sm text-gray-500">Loading warehouse analytics...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <PageHeader title="Warehouse Analytics" subtitle="Performance metrics, throughput analysis, and fulfilment insights." />
        <Card className="p-8 text-center max-w-lg mx-auto space-y-4 border-amber-200 bg-amber-50">
          <Info className="w-10 h-10 text-amber-500 mx-auto" />
          <h3 className="text-base font-semibold text-gray-900">Analytics Data Temporarily Unavailable</h3>
          <p className="text-xs text-gray-600">
            {error || "Unable to retrieve warehouse throughput figures. Please verify server connection and try again."}
          </p>
          <button
            onClick={fetchAnalytics}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition"
          >
            Retry Loading Analytics
          </button>
        </Card>
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const monthlyThroughput = Array.isArray(data?.monthlyThroughput) ? data.monthlyThroughput : [];
  const rejectionReasons = Array.isArray(data?.rejectionReasons) ? data.rejectionReasons : [];


  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader title="Warehouse Analytics" subtitle="Performance metrics, throughput analysis, and fulfilment insights." />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard title="Orders Received" value={metrics.totalOrdersReceived ?? 0} icon={Package} color="blue" />
        <StatCard title="Fulfilled" value={metrics.fulfilledOrders ?? 0} icon={CheckCircle} color="green" />
        <StatCard title="Fulfillment Rate" value={`${metrics.fulfillmentRate ?? 100}%`} icon={TrendingUp} color="green" />
        <StatCard title="Rejected" value={metrics.rejectedRequests ?? 0} icon={XCircle} color="red" />
        <StatCard title="Avg Turnaround" value={`${metrics.avgTurnaroundHours ?? 0}h`} icon={Clock} color="blue" />
        <StatCard title="Active Catalog" value={metrics.activeCatalogCount || metrics.inventoryTurnoverRate || "0 SKUs"} icon={RotateCcw} color="purple" trendLabel="catalog SKUs" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly throughput - large */}
        <Card className="p-6 lg:col-span-2">
          <h3 className="font-semibold text-gray-900 mb-4">Monthly Throughput — Orders Received vs Fulfilled</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={monthlyThroughput} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="received" name="Received" fill="#2563eb" radius={[4,4,0,0]} />
              <Bar dataKey="fulfilled" name="Fulfilled" fill="#10b981" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Rejection reasons */}
        <Card className="p-6">
          <h3 className="font-semibold text-gray-900 mb-4">Rejection Reasons</h3>
          {rejectionReasons.length === 0 || rejectionReasons.every(r => (r.count || 0) === 0) ? (
            <div className="py-10 text-center text-xs text-gray-500 space-y-2">
              <CheckCircle className="w-8 h-8 text-green-500 mx-auto" />
              <p className="font-semibold text-gray-800 text-sm">Optimal Fulfillment</p>
              <p className="text-gray-500">Zero order requests rejected due to stock shortages.</p>
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={rejectionReasons} dataKey="count" nameKey="reason" cx="50%" cy="50%" outerRadius={70} label={({ percent }) => `${(percent * 100).toFixed(0)}%`}>
                    {rejectionReasons.map((_, i) => <Cell key={i} fill={REJECTION_COLORS[i % REJECTION_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v, n) => [v + " requests", n]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 space-y-2">
                {rejectionReasons.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: REJECTION_COLORS[i % REJECTION_COLORS.length] }} />
                      <span className="text-gray-700">{r.reason}</span>
                    </div>
                    <span className="font-medium text-gray-900">{r.count} ({r.percentage}%)</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Turnaround trend */}
      <Card className="p-6">
        <h3 className="font-semibold text-gray-900 mb-4">Average Turnaround Time (Hours) by Month</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={monthlyThroughput} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis domain={[0, 6]} tick={{ fontSize: 12 }} />
            <Tooltip formatter={(v) => [`${v}h`, "Avg Turnaround"]} />
            <Bar dataKey="turnaroundHrs" name="Avg Turnaround (hrs)" fill="#8b5cf6" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
        <p className="text-xs text-gray-400 mt-2 text-center">Lower turnaround time indicates higher operational efficiency.</p>
      </Card>

      {/* Inventory turnover note */}
      <Card className="p-4 bg-blue-50 border border-blue-200">
        <div className="flex items-start gap-3">
          <TrendingUp className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-blue-800">Inventory Turnover Rate</p>
            <p className="text-sm text-blue-700 mt-0.5">{metrics.inventoryTurnoverRate}</p>
            <p className="text-xs text-blue-600 mt-1">A higher inventory turnover rate indicates that stock is moving efficiently through the warehouse without excessive holding.</p>
          </div>
        </div>
      </Card>

      {/* Storage Utilization Missing Schema Data Requirement */}
      {metrics.storageUtilizationMessage && (
        <Card className="p-4 bg-amber-50 border border-amber-200">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Storage Utilization Schema Notice</p>
              <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{metrics.storageUtilizationMessage}</p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
