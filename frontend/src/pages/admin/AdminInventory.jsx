import { useState, useEffect } from 'react';
import {
  Boxes, Warehouse, Store, Building2, AlertTriangle, CheckCircle2,
  XCircle, Filter, Eye, Layers, DollarSign, Package
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/common/DataTable';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Select } from '../../components/ui/Input';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

const STATUS_BADGE = {
  'In Stock': 'success',
  'Low Stock': 'warning',
  'Out of Stock': 'danger',
};

export default function AdminInventory() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [items, setItems] = useState([]);
  const [isAggregate, setIsAggregate] = useState(true);

  // Detail Modal
  const [selectedItem, setSelectedItem] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  const loadData = async (locId = '') => {
    try {
      setLoading(true);
      const res = await adminService.getInventoryOverview(locId ? Number(locId) : null);
      setLocations(res.locations || []);
      setItems(res.items || []);
      setIsAggregate(res.isAggregate);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load enterprise inventory records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedLocationId);
  }, [selectedLocationId]);

  // Filtered Items
  const filteredItems = items.filter((item) => {
    if (statusFilter === 'ALL') return true;
    return item.status === statusFilter;
  });

  // Calculate Metrics
  const totalPhysicalUnits = filteredItems.reduce((acc, curr) => acc + (curr.totalQuantity || 0), 0);
  const totalAvailableUnits = filteredItems.reduce((acc, curr) => acc + (curr.availableQuantity || 0), 0);
  const totalValuation = filteredItems.reduce(
    (acc, curr) => acc + ((curr.totalQuantity || 0) * (curr.price || 0)),
    0
  );
  const lowStockCount = items.filter((i) => i.status === 'Low Stock').length;
  const outOfStockCount = items.filter((i) => i.status === 'Out of Stock').length;

  const selectedLocationObj = locations.find((l) => String(l.location_id) === String(selectedLocationId));

  const columns = [
    {
      key: 'productName',
      label: 'Product',
      render: (val, row) => (
        <div>
          <p className="font-semibold text-slate-900">{val}</p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xs font-mono text-slate-500">{row.sku}</span>
            <span className="text-xs px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
              {row.category}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'locationName',
      label: 'Facility',
      render: (val, row) => {
        const isShop = row.locationType === 'SHOP';
        const Icon = isShop ? Store : Warehouse;
        return (
          <div className="flex items-center gap-2">
            <Icon className={`w-4 h-4 ${isShop ? 'text-emerald-500' : 'text-blue-500'}`} />
            <div>
              <p className="text-sm font-medium text-slate-800">{val}</p>
              <p className="text-xs text-slate-400 capitalize">{row.locationType?.toLowerCase().replace('_', ' ')}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'totalQuantity',
      label: 'Physical Stock',
      render: (val, row) => (
        <span className="font-semibold text-slate-900">
          {val.toLocaleString()} <span className="text-xs font-normal text-slate-500">{row.unit}</span>
        </span>
      ),
    },
    {
      key: 'reservedQuantity',
      label: 'Reserved',
      render: (val, row) => (
        <span className="text-slate-600">
          {val.toLocaleString()} <span className="text-xs text-slate-400">{row.unit}</span>
        </span>
      ),
    },
    {
      key: 'availableQuantity',
      label: 'Available',
      render: (val, row) => (
        <span className={`font-semibold ${val <= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
          {val.toLocaleString()} <span className="text-xs font-normal text-slate-500">{row.unit}</span>
        </span>
      ),
    },
    {
      key: 'price',
      label: 'Unit Price',
      render: (val) => (
        <span className="text-slate-700">₹{val.toFixed(2)}</span>
      ),
    },
    {
      key: 'status',
      label: 'Stock Status',
      render: (val) => (
        <Badge variant={STATUS_BADGE[val] || 'default'}>{val}</Badge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Enterprise Inventory Overview"
        description="Monitor real-time stock levels, allocated reserves, and inventory valuation across the entire supply chain network."
      />

      {/* Scope Indicator Banner */}
      <div className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
        isAggregate
          ? 'bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-200'
          : 'bg-gradient-to-r from-blue-50 to-slate-50 border-blue-200'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${isAggregate ? 'bg-indigo-600 text-white' : 'bg-blue-600 text-white'}`}>
            {isAggregate ? <Layers className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-900">
                {isAggregate ? 'Aggregate Inventory View' : `Location Stock: ${selectedLocationObj?.location_name}`}
              </h3>
              <Badge variant={isAggregate ? 'primary' : 'secondary'}>
                {isAggregate ? 'All Facilities Consolidated' : selectedLocationObj?.location_type}
              </Badge>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {isAggregate
                ? 'Displaying combined physical stock across all warehouses, sub-warehouses, and retail shops.'
                : `Address: ${selectedLocationObj?.address || '—'}`}
            </p>
          </div>
        </div>

        {/* Location Dropdown Switcher */}
        <div className="w-full sm:w-72">
          <Select
            value={selectedLocationId}
            onChange={(e) => setSelectedLocationId(e.target.value)}
            options={[
              { value: '', label: '🌐 All Facilities (Aggregate View)' },
              ...locations.map((loc) => ({
                value: String(loc.location_id),
                label: `${loc.location_name} (${loc.location_type.replace('_', ' ')})`,
              })),
            ]}
          />
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Physical Units</span>
            <Boxes className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{totalPhysicalUnits.toLocaleString()}</p>
          <span className="text-xs text-slate-500 mt-1 block">In warehouses & shops</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Available Units</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-600">{totalAvailableUnits.toLocaleString()}</p>
          <span className="text-xs text-slate-500 mt-1 block">Unreserved / sellable</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Stock Valuation</span>
            <DollarSign className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900">₹{totalValuation.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
          <span className="text-xs text-slate-500 mt-1 block">Estimated value on hand</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold text-amber-600">{lowStockCount}</p>
            <span className="text-xs text-slate-500">low</span>
            <span className="text-slate-300">/</span>
            <p className="text-2xl font-bold text-rose-600">{outOfStockCount}</p>
            <span className="text-xs text-slate-500">out</span>
          </div>
          <span className="text-xs text-slate-500 mt-1 block">Needs replenishment</span>
        </div>
      </div>

      {/* Stock Table */}
      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <LoadingSpinner size="lg" message="Loading inventory data..." />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Status Filter:</span>
              {['ALL', 'In Stock', 'Low Stock', 'Out of Stock'].map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
                    statusFilter === status
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              Showing {filteredItems.length} records
            </span>
          </div>

          <DataTable
            columns={columns}
            data={filteredItems}
            searchable
            searchPlaceholder="Search by product name, SKU, category, or facility..."
            searchKeys={['productName', 'sku', 'category', 'locationName']}
            actions={(row) => (
              <Button
                size="sm"
                variant="ghost"
                icon={Eye}
                onClick={() => {
                  setSelectedItem(row);
                  setDetailModalOpen(true);
                }}
              >
                Inspect
              </Button>
            )}
          />
        </div>
      )}

      {/* Item Detail Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="Inventory Stock Detail"
        size="md"
      >
        {selectedItem && (
          <div className="space-y-5">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <h4 className="text-lg font-bold text-slate-900">{selectedItem.productName}</h4>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs font-mono font-bold text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {selectedItem.sku}
                </span>
                <Badge variant={STATUS_BADGE[selectedItem.status] || 'default'}>
                  {selectedItem.status}
                </Badge>
                <span className="text-xs text-slate-500">Category: {selectedItem.category}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 bg-white rounded-lg border border-slate-100 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Facility</span>
                <p className="font-semibold text-slate-800">{selectedItem.locationName}</p>
                <p className="text-xs text-slate-400 capitalize">{selectedItem.locationType?.toLowerCase()}</p>
              </div>

              <div className="p-3 bg-white rounded-lg border border-slate-100 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Unit Price</span>
                <p className="font-semibold text-slate-800">₹{selectedItem.price.toFixed(2)}</p>
                <p className="text-xs text-slate-400">Total Value: ₹{(selectedItem.totalQuantity * selectedItem.price).toFixed(2)}</p>
              </div>

              <div className="p-3 bg-white rounded-lg border border-slate-100 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Stock Breakdown</span>
                <p className="text-slate-800 font-medium">Physical: <span className="font-bold">{selectedItem.totalQuantity}</span> {selectedItem.unit}</p>
                <p className="text-slate-600">Reserved: {selectedItem.reservedQuantity} {selectedItem.unit}</p>
                <p className="text-emerald-600 font-semibold">Available: {selectedItem.availableQuantity} {selectedItem.unit}</p>
              </div>

              <div className="p-3 bg-white rounded-lg border border-slate-100 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Thresholds</span>
                <p className="text-slate-700">Reorder Level: <span className="font-semibold">{selectedItem.reorderThreshold}</span> {selectedItem.unit}</p>
                <p className="text-xs text-slate-400 mt-1">Last Updated: {selectedItem.lastUpdated}</p>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <Button variant="outline" onClick={() => setDetailModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
