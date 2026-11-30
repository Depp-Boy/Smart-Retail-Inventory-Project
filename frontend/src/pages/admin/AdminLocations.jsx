import { useState, useEffect } from 'react';
import {
  Building2, Plus, MapPin, Warehouse, Store, Network, Info,
  Filter, Check, ArrowRight,
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/common/DataTable';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

const TYPE_CONFIG = {
  MAIN_WAREHOUSE: {
    label: 'Main Warehouse',
    badgeVariant: 'primary',
    icon: Warehouse,
  },
  SUB_WAREHOUSE: {
    label: 'Sub-Warehouse',
    badgeVariant: 'warning',
    icon: Building2,
  },
  SHOP: {
    label: 'Retail Shop',
    badgeVariant: 'success',
    icon: Store,
  },
};

const EMPTY_LOCATION_FORM = {
  name: '',
  type: 'MAIN_WAREHOUSE',
  address: '',
  parentLocationId: '',
};

export default function AdminLocations() {
  const { toast } = useToast();
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState('ALL');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [activeLocation, setActiveLocation] = useState(null);
  const [form, setForm] = useState(EMPTY_LOCATION_FORM);
  const [saving, setSaving] = useState(false);

  const loadLocations = async () => {
    try {
      setLoading(true);
      const data = await adminService.getLocations();
      setLocations(data);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load facility locations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLocations();
  }, []);

  const handleCreateLocation = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.address.trim()) {
      toast.error('Location name and address are required.');
      return;
    }

    try {
      setSaving(true);
      await adminService.createLocation({
        name: form.name,
        type: form.type,
        address: form.address,
        parentLocationId: form.parentLocationId || null,
      });
      toast.success(`${TYPE_CONFIG[form.type]?.label || 'Location'} created successfully.`);
      setCreateModalOpen(false);
      setForm(EMPTY_LOCATION_FORM);
      await loadLocations();
    } catch (err) {
      console.error(err);
      toast.error(err.detail || err.message || 'Failed to create location.');
    } finally {
      setSaving(false);
    }
  };

  // Metrics
  const totalCount = locations.length;
  const mainCount = locations.filter((l) => l.type === 'MAIN_WAREHOUSE').length;
  const subCount = locations.filter((l) => l.type === 'SUB_WAREHOUSE').length;
  const shopCount = locations.filter((l) => l.type === 'SHOP').length;

  const filteredLocations = selectedType === 'ALL'
    ? locations
    : locations.filter((l) => l.type === selectedType);

  // Eligible parent locations for dropdown (typically Main Warehouses)
  const eligibleParents = locations.filter((l) => l.type === 'MAIN_WAREHOUSE');

  const columns = [
    {
      key: 'name',
      label: 'Location Name',
      render: (val, row) => {
        const conf = TYPE_CONFIG[row.type] || { icon: Building2, label: row.type };
        const IconComponent = conf.icon;
        return (
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-100 rounded-lg text-slate-700">
              <IconComponent className="w-4 h-4" />
            </div>
            <div>
              <p className="font-semibold text-slate-900">{val}</p>
              <p className="text-xs text-slate-500">ID: #{row.id}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'type',
      label: 'Type',
      render: (val) => {
        const conf = TYPE_CONFIG[val] || { badgeVariant: 'default', label: val };
        return <Badge variant={conf.badgeVariant}>{conf.label}</Badge>;
      },
    },
    {
      key: 'address',
      label: 'Address',
      render: (val) => (
        <div className="flex items-center gap-1.5 text-sm text-slate-600 max-w-xs truncate">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{val}</span>
        </div>
      ),
    },
    {
      key: 'parentLocationName',
      label: 'Parent Facility',
      render: (val, row) => {
        if (!val) {
          return <span className="text-xs text-slate-400 italic">None (Root Facility)</span>;
        }
        return (
          <div className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
            <Network className="w-3.5 h-3.5 text-indigo-500" />
            <span>{val}</span>
          </div>
        );
      },
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" message="Loading facility network..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Location & Facility Management"
        description="Configure warehouses, sub-warehouses, retail stores, and supply chain network hierarchy."
        action={
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => {
              setForm(EMPTY_LOCATION_FORM);
              setCreateModalOpen(true);
            }}
          >
            Add Facility
          </Button>
        }
      />

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <button
          onClick={() => setSelectedType('ALL')}
          className={`p-4 rounded-xl border text-left transition-all ${
            selectedType === 'ALL'
              ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">All Facilities</span>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{totalCount}</p>
        </button>

        <button
          onClick={() => setSelectedType('MAIN_WAREHOUSE')}
          className={`p-4 rounded-xl border text-left transition-all ${
            selectedType === 'MAIN_WAREHOUSE'
              ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Main Warehouses</span>
            <Warehouse className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{mainCount}</p>
        </button>

        <button
          onClick={() => setSelectedType('SUB_WAREHOUSE')}
          className={`p-4 rounded-xl border text-left transition-all ${
            selectedType === 'SUB_WAREHOUSE'
              ? 'border-amber-600 bg-amber-50/50 ring-2 ring-amber-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Sub-Warehouses</span>
            <Network className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{subCount}</p>
        </button>

        <button
          onClick={() => setSelectedType('SHOP')}
          className={`p-4 rounded-xl border text-left transition-all ${
            selectedType === 'SHOP'
              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Retail Shops</span>
            <Store className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{shopCount}</p>
        </button>
      </div>

      {/* Facilities Table */}
      <DataTable
        columns={columns}
        data={filteredLocations}
        searchable
        searchPlaceholder="Search locations by name, address, or type..."
        searchKeys={['name', 'address', 'type', 'parentLocationName']}
        actions={(row) => (
          <Button
            size="sm"
            variant="ghost"
            icon={Info}
            onClick={() => {
              setActiveLocation(row);
              setDetailModalOpen(true);
            }}
          >
            Details
          </Button>
        )}
      />

      {/* Create Location Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Register New Facility"
        size="md"
      >
        <form onSubmit={handleCreateLocation} className="space-y-4">
          <Input
            label="Location Name"
            placeholder="e.g. Metro Fulfillment Hub"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />

          <Select
            label="Facility Type"
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
            options={[
              { value: 'MAIN_WAREHOUSE', label: 'Main Warehouse (Central Distribution Center)' },
              { value: 'SUB_WAREHOUSE', label: 'Sub-Warehouse (Regional Storage Depot)' },
              { value: 'SHOP', label: 'Retail Shop (Customer Point of Sale)' },
            ]}
          />

          <Input
            label="Street Address / City"
            placeholder="e.g. 104 Logistics Blvd, Sector 4, Bangalore"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            required
          />

          <Select
            label="Parent Facility (Supply Chain Hierarchy)"
            value={form.parentLocationId}
            onChange={(e) => setForm({ ...form, parentLocationId: e.target.value })}
            options={[
              { value: '', label: 'None (Autonomous / Root Facility)' },
              ...eligibleParents.map((loc) => ({
                value: String(loc.id),
                label: `${loc.name} (Main Warehouse #${loc.id})`,
              })),
            ]}
            helperText="Sub-warehouses and regional depots typically report to a Main Warehouse."
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Register Facility
            </Button>
          </div>
        </form>
      </Modal>

      {/* Location Details Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="Facility Hierarchy & Details"
        size="md"
      >
        {activeLocation && (
          <div className="space-y-5">
            <div className="flex items-center gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div className="p-3 bg-indigo-100 text-indigo-700 rounded-lg">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-slate-900">{activeLocation.name}</h4>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant={TYPE_CONFIG[activeLocation.type]?.badgeVariant || 'default'}>
                    {TYPE_CONFIG[activeLocation.type]?.label || activeLocation.type}
                  </Badge>
                  <span className="text-xs text-slate-500">Facility ID: #{activeLocation.id}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-sm">
              <div className="p-3 rounded-lg border border-slate-100 bg-white shadow-xs">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Physical Address</span>
                <p className="text-slate-800 font-medium">{activeLocation.address}</p>
              </div>

              <div className="p-3 rounded-lg border border-slate-100 bg-white shadow-xs">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Hierarchy Relationship</span>
                {activeLocation.parentLocationName ? (
                  <div className="flex items-center gap-2 text-indigo-600 font-medium">
                    <span>Reports to:</span>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                    <span className="font-semibold text-slate-900">
                      {activeLocation.parentLocationName} (#{activeLocation.parentLocationId})
                    </span>
                  </div>
                ) : (
                  <p className="text-slate-500">Autonomous top-level facility (No parent assigned)</p>
                )}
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
