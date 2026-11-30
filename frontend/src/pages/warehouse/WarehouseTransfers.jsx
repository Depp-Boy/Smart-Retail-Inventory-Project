import { useState, useEffect } from 'react';
import {
  ArrowLeftRight, Plus, Truck, CheckCircle2, XCircle, Clock,
  ArrowRight, Building2, Package, Filter
} from 'lucide-react';
import { warehouseService } from '../../services/warehouseService';
import api from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/common/DataTable';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

const STATUS_BADGE = {
  PENDING: 'warning',
  IN_TRANSIT: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

export default function WarehouseTransfers() {
  const { toast } = useToast();
  const [transfers, setTransfers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);

  const [form, setForm] = useState({
    sourceLocationId: '',
    destinationLocationId: '',
    productId: '',
    quantity: '',
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [tList, locList, invList] = await Promise.all([
        warehouseService.getStockTransfers(),
        api.locations.list({ limit: 100 }).catch(() => []),
        warehouseService.getInventory().catch(() => []),
      ]);
      setTransfers(tList);
      setLocations(locList);
      setInventory(invList);

      if (locList.length > 0 && !form.sourceLocationId) {
        setForm((f) => ({
          ...f,
          sourceLocationId: String(locList[0].location_id),
        }));
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load stock transfers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateTransfer = async (e) => {
    e.preventDefault();
    if (!form.sourceLocationId || !form.destinationLocationId || !form.productId || !form.quantity) {
      toast.error('All fields are required.');
      return;
    }
    if (form.sourceLocationId === form.destinationLocationId) {
      toast.error('Source and destination facilities must be different.');
      return;
    }
    if (Number(form.quantity) <= 0) {
      toast.error('Transfer quantity must be greater than zero.');
      return;
    }

    try {
      setSaving(true);
      await warehouseService.createStockTransfer(form);
      toast.success('Stock transfer request created.');
      setCreateModalOpen(false);
      setForm((f) => ({ ...f, productId: '', quantity: '' }));
      await loadData();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to initiate transfer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDispatch = async (transferId) => {
    try {
      setActionLoading(`dispatch-${transferId}`);
      await warehouseService.dispatchStockTransfer(transferId);
      toast.success(`Transfer #${transferId} dispatched into transit.`);
      await loadData();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to dispatch transfer.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReceive = async (transferId) => {
    try {
      setActionLoading(`receive-${transferId}`);
      await warehouseService.receiveStockTransfer(transferId);
      toast.success(`Transfer #${transferId} received and completed.`);
      await loadData();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to receive transfer.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancel = async (transferId) => {
    if (!window.confirm('Are you sure you want to cancel this transfer?')) return;
    try {
      setActionLoading(`cancel-${transferId}`);
      await warehouseService.cancelStockTransfer(transferId);
      toast.success(`Transfer #${transferId} cancelled.`);
      await loadData();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to cancel transfer.');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredTransfers = statusFilter === 'ALL'
    ? transfers
    : transfers.filter((t) => t.status === statusFilter);

  const pendingCount = transfers.filter((t) => t.status === 'PENDING').length;
  const inTransitCount = transfers.filter((t) => t.status === 'IN_TRANSIT').length;
  const completedCount = transfers.filter((t) => t.status === 'COMPLETED').length;

  const columns = [
    {
      key: 'id',
      label: 'Transfer ID',
      render: (val) => (
        <span className="font-mono font-semibold text-slate-900 text-xs sm:text-sm">
          #TR-{String(val).padStart(4, '0')}
        </span>
      ),
    },
    {
      key: 'productName',
      label: 'Commodity',
      render: (val, row) => (
        <div>
          <p className="font-medium text-slate-900 text-xs sm:text-sm">{val}</p>
          <span className="font-mono text-[11px] text-slate-400">SKU: {row.sku}</span>
        </div>
      ),
    },
    {
      key: 'quantity',
      label: 'Quantity',
      render: (val, row) => (
        <span className="font-bold text-slate-800">
          {val} <span className="text-xs font-normal text-slate-500">{row.unit}</span>
        </span>
      ),
    },
    {
      key: 'route',
      label: 'Route (Origin → Destination)',
      render: (_, row) => (
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-slate-700 truncate max-w-[140px]">{row.sourceLocationName}</span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="font-semibold text-indigo-700 truncate max-w-[140px]">{row.destinationLocationName}</span>
        </div>
      ),
    },
    {
      key: 'transferDate',
      label: 'Initiated At',
      render: (val) => <span className="text-xs text-slate-500">{val}</span>,
    },
    {
      key: 'status',
      label: 'Transfer Status',
      render: (val) => <Badge variant={STATUS_BADGE[val] || 'default'}>{val.replace('_', ' ')}</Badge>,
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" message="Loading transfer records..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inter-Facility Stock Transfers"
        description="Transfer inventory between warehouses, regional distribution depots, and retail outlets."
        action={
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => setCreateModalOpen(true)}
          >
            New Stock Transfer
          </Button>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Pending Transit</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{pendingCount}</p>
          <span className="text-xs text-slate-500 mt-1 block">Awaiting warehouse dispatch</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">In Transit</span>
            <Truck className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-blue-600">{inTransitCount}</p>
          <span className="text-xs text-slate-500 mt-1 block">En route between facilities</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Completed Transfers</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-600">{completedCount}</p>
          <span className="text-xs text-slate-500 mt-1 block">Delivered & stock credited</span>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {['ALL', 'PENDING', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              statusFilter === st
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st === 'ALL' ? 'All Transfers' : st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Transfers Table */}
      <DataTable
        columns={columns}
        data={filteredTransfers}
        searchable
        searchPlaceholder="Search transfers by ID, product, or location..."
        searchKeys={['id', 'productName', 'sku', 'sourceLocationName', 'destinationLocationName']}
        actions={(row) => (
          <div className="flex items-center gap-2 justify-end">
            {row.status === 'PENDING' && (
              <>
                <Button
                  size="xs"
                  variant="primary"
                  icon={Truck}
                  loading={actionLoading === `dispatch-${row.id}`}
                  onClick={() => handleDispatch(row.id)}
                >
                  Dispatch
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  icon={XCircle}
                  loading={actionLoading === `cancel-${row.id}`}
                  onClick={() => handleCancel(row.id)}
                >
                  Cancel
                </Button>
              </>
            )}
            {row.status === 'IN_TRANSIT' && (
              <Button
                size="xs"
                variant="success"
                icon={CheckCircle2}
                loading={actionLoading === `receive-${row.id}`}
                onClick={() => handleReceive(row.id)}
              >
                Receive
              </Button>
            )}
          </div>
        )}
      />

      {/* Initiate Transfer Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Initiate Inter-Facility Stock Transfer"
        size="md"
      >
        <form onSubmit={handleCreateTransfer} className="space-y-4">
          <Select
            label="Source Location (Origin)"
            value={form.sourceLocationId}
            onChange={(e) => setForm({ ...form, sourceLocationId: e.target.value })}
            options={locations.map((loc) => ({
              value: String(loc.location_id),
              label: `${loc.location_name} (${loc.location_type})`,
            }))}
            required
          />

          <Select
            label="Destination Location"
            value={form.destinationLocationId}
            onChange={(e) => setForm({ ...form, destinationLocationId: e.target.value })}
            options={[
              { value: '', label: '— Select Destination Facility —' },
              ...locations
                .filter((loc) => String(loc.location_id) !== String(form.sourceLocationId))
                .map((loc) => ({
                  value: String(loc.location_id),
                  label: `${loc.location_name} (${loc.location_type})`,
                })),
            ]}
            required
          />

          <Select
            label="Commodity / SKU to Transfer"
            value={form.productId}
            onChange={(e) => setForm({ ...form, productId: e.target.value })}
            options={[
              { value: '', label: '— Select Product —' },
              ...inventory.map((item) => ({
                value: String(item.productId || item.product_id),
                label: `${item.name || item.productName} (Avail: ${item.availableStock ?? item.quantity} ${item.unit || 'units'})`,
              })),
            ]}
            required
          />

          <Input
            label="Transfer Quantity"
            type="number"
            min="1"
            step="1"
            placeholder="e.g. 25"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            required
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Confirm & Stage Transfer
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
