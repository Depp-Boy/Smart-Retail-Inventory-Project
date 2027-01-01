import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp, AlertTriangle, Clock, ShoppingCart, HelpCircle,
  BarChart2, Info, ArrowUpRight, ArrowDownRight, Minus, RefreshCw,
  Cpu, Sparkles, Plus, CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip,
  CartesianGrid, Legend
} from 'recharts';
import { shopService } from '../../services/shopService';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/common/DataTable';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Select, Input } from '../../components/ui/Input';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

const MODEL_LABELS = {
  SMA: 'Simple Moving Average (SMA)',
  WMA: 'Weighted Moving Average (WMA)',
  EMA: 'Exponential Moving Average (EMA)',
  AUTO: 'Auto Best-Fit Regression',
};

const HEALTH_BADGES = {
  HEALTHY: 'success',
  LOW_STOCK: 'warning',
  STOCKOUT: 'danger',
  SLOW_MOVING: 'secondary',
  DEAD_STOCK: 'danger',
};

export default function ShopForecast() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [forecastData, setForecastData] = useState(null);
  const [forecastPeriod, setForecastPeriod] = useState('7d'); // '7d', '14d', '30d'
  const [loading, setLoading] = useState(true);

  // Generate Forecast Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedModel, setSelectedModel] = useState('AUTO');
  const [historyDays, setHistoryDays] = useState(30);
  const [generating, setGenerating] = useState(false);

  async function loadData(periodOverride) {
    const activePeriod = periodOverride || forecastPeriod;
    const days = activePeriod === '30d' ? 30 : activePeriod === '14d' ? 14 : 7;
    try {
      setLoading(true);
      const data = await shopService.getForecastData(selectedModel, days);
      // Map chart keys to guarantee Recharts compatibility
      const mappedSeries = (data.historicalVsForecast || []).map((pt) => ({
        period: pt.date || pt.period,
        date: pt.date || pt.period,
        historicalSales: pt.historical ?? pt.historicalSales ?? 0,
        projectedDemand: pt.forecast ?? pt.projectedDemand ?? 0,
      }));
      setForecastData({
        ...data,
        historicalVsForecast: mappedSeries,
      });
      if (data.products?.length > 0 && !selectedProductId) {
        setSelectedProductId(String(data.products[0].id));
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load demand forecast intelligence.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData(forecastPeriod);
  }, [forecastPeriod]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!selectedProductId) {
      toast.error('Please select a product.');
      return;
    }
    try {
      setGenerating(true);
      const res = await shopService.generateForecast(selectedProductId, selectedModel, historyDays);
      toast.success(
        `Generated forecast using ${res.model_used || selectedModel}: ~${Math.round(Number(res.forecasted_demand))} units projected.`
      );
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to generate forecast.');
    } finally {
      setGenerating(false);
    }
  };

  if (loading && !forecastData) {
    return (
      <div className="py-24 flex justify-center">
        <LoadingSpinner size="lg" message="Loading demand forecasts & run-rate telemetry..." />
      </div>
    );
  }

  const { products = [], historicalVsForecast = [], hasReliableData = false } = forecastData || {};

  const stockoutWarningsCount = products.filter((p) => p.daysUntilStockout <= 5).length;
  const slowMovingCount = products.filter((p) => p.isSlowMoving).length;

  const columns = [
    {
      key: 'productName',
      label: 'Commodity',
      sortable: true,
      render: (val, row) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-gray-900 text-xs sm:text-sm">{val}</span>
            {row.isSlowMoving && (
              <span className="text-[10px] bg-amber-50 text-amber-700 border border-amber-200 px-1 rounded font-medium">
                Slow-moving
              </span>
            )}
          </div>
          <p className="text-[11px] font-mono text-gray-400">SKU: {row.sku} · {row.category}</p>
        </div>
      ),
    },
    {
      key: 'currentStock',
      label: 'Stock on Hand',
      sortable: true,
      render: (val, row) => (
        <div>
          <span className={[
            'font-bold text-xs',
            val === 0 ? 'text-red-600' : val < 30 ? 'text-orange-600' : 'text-gray-800',
          ].join(' ')}>
            {val} {row.unit}
          </span>
          <p className="text-[11px] text-slate-400">Safety: {row.safetyStock} {row.unit}</p>
        </div>
      ),
    },
    {
      key: 'modelUsed',
      label: 'Forecast Model',
      render: (val) => (
        <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold">
          {val || 'AUTO'}
        </span>
      ),
    },
    {
      key: forecastPeriod === '7d' ? 'predictedDemand7d' : forecastPeriod === '14d' ? 'predictedDemand14d' : 'predictedDemand30d',
      label: `Projected Demand (${forecastPeriod === '7d' ? '7 Days' : forecastPeriod === '14d' ? '14 Days' : '30 Days'})`,
      sortable: true,
      render: (val, row) => (
        <span className="font-bold text-blue-700 text-xs sm:text-sm">
          ~{val} {row.unit}
        </span>
      ),
    },
    {
      key: 'daysUntilStockout',
      label: 'Days to Stockout',
      sortable: true,
      render: (val) => {
        if (val === 0) {
          return (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
              <AlertTriangle size={12} /> Stocked Out
            </span>
          );
        }
        if (val <= 5) {
          return (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
              <AlertTriangle size={12} /> {val} days left
            </span>
          );
        }
        return <span className="text-xs text-gray-700 font-medium">{val} days</span>;
      },
    },
    {
      key: 'recommendedReorder',
      label: 'Reorder Suggestion',
      sortable: true,
      render: (val, row) => (
        val > 0 ? (
          <span className="font-bold text-emerald-700 text-xs">
            +{val} {row.unit}
          </span>
        ) : (
          <span className="text-gray-400 text-xs">Sufficient</span>
        )
      ),
    },
    {
      key: 'stockHealthStatus',
      label: 'Stock Health',
      render: (val) => (
        <Badge variant={HEALTH_BADGES[val] || 'default'}>
          {(val || 'HEALTHY').replace('_', ' ')}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Demand Forecasting & Replenishment Intelligence"
        subtitle="Statistical demand forecasting (SMA, WMA, EMA), safety stock thresholds, and stockout warnings."
        breadcrumbs={[{ label: 'Shop', href: '/shop/dashboard' }, { label: 'Demand Forecast' }]}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={loadData}
              disabled={loading}
            >
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Cpu}
              onClick={() => setModalOpen(true)}
            >
              Compute Forecast
            </Button>
          </div>
        }
      />

      {/* Forecast Period View Switcher */}
      <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-gray-200 gap-4 flex-wrap">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-700">
          <Sparkles className="w-4 h-4 text-indigo-600" />
          <span>Active Statistical Engine: SMA, WMA & Exponential Smoothing (EMA)</span>
        </div>
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
          {[
            { id: '7d', label: '7-Day View' },
            { id: '14d', label: '14-Day View' },
            { id: '30d', label: '30-Day View' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => setForecastPeriod(p.id)}
              className={[
                'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors',
                forecastPeriod === p.id ? 'bg-white text-blue-700 shadow-2xs' : 'text-gray-600 hover:text-gray-900',
              ].join(' ')}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
          <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Imminent Stockouts</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{stockoutWarningsCount} SKUs</p>
          <span className="text-[11px] text-gray-500">Projected depletion within ≤ 5 days</span>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
          <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Slow-Moving SKUs</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{slowMovingCount} SKUs</p>
          <span className="text-[11px] text-gray-500">&gt;40 days of supply remaining</span>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
          <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Active Forecasts</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{products.length} SKUs</p>
          <span className="text-[11px] text-gray-500">Connected with PostgreSQL & Sales models</span>
        </div>
      </div>

      {/* Historical Sales vs Projected Demand Chart */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-1">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Historical Sales Run-Rate vs. Projected Demand Curve
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Physical units sold across store commodities compared against statistical baseline demand
            </p>
          </div>
          <span className="text-xs text-blue-600 font-semibold bg-blue-50 px-2.5 py-1 rounded-md w-fit">
            Recharts Multi-Series Trend
          </span>
        </div>

        {!hasReliableData && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              Insufficient historical POS sales recorded for automated demand projection. Select a commodity and click <strong>Compute Forecast</strong> to generate an initial baseline.
            </span>
          </div>
        )}

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={historicalVsForecast} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} tickFormatter={(v) => `${v}u`} />
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', borderColor: '#e2e8f0', borderRadius: '8px', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
              <Line
                type="monotone"
                dataKey="historicalSales"
                name="Historical POS Sales"
                stroke="#64748b"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="projectedDemand"
                name="Demand Forecast Projection"
                stroke="#2563eb"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Commodity Breakdown Table */}
      <DataTable
        columns={columns}
        data={products}
        searchable
        searchPlaceholder="Filter commodities by name, SKU, or category..."
        searchKeys={['productName', 'sku', 'category']}
      />

      {/* Compute Forecast Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Compute Commodity Demand Forecast"
        size="md"
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <Select
            label="Commodity"
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            options={products.map((p) => ({
              value: String(p.id),
              label: `${p.productName} (${p.sku})`,
            }))}
            required
          />

          <Select
            label="Forecasting Model"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            options={[
              { value: 'AUTO', label: 'AUTO — Automatic Selection (Optimal Error)' },
              { value: 'SMA', label: 'SMA — Simple Moving Average (Baseline smoothing)' },
              { value: 'WMA', label: 'WMA — Weighted Moving Average (Recent-weighted)' },
              { value: 'EMA', label: 'EMA — Exponential Moving Average (Alpha decay)' },
            ]}
          />

          <Select
            label="Historical Lookback Window"
            value={String(historyDays)}
            onChange={(e) => setHistoryDays(Number(e.target.value))}
            options={[
              { value: '14', label: '14 Days (Short-term velocity)' },
              { value: '30', label: '30 Days (Standard monthly run rate)' },
              { value: '60', label: '60 Days (Bi-monthly trend)' },
              { value: '90', label: '90 Days (Quarterly seasonality)' },
            ]}
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={generating}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={generating}>
              Run Prediction Model
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
