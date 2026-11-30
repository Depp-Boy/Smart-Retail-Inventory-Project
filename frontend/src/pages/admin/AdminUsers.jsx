import { useState, useEffect } from 'react';
import {
  Users, UserPlus, Building2, Store, HardHat, Shield,
  Search, Filter, Edit, MapPin, Check,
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

const ROLE_BADGE = {
  ADMIN: 'danger',
  WAREHOUSE_MANAGER: 'primary',
  WAREHOUSE_WORKER: 'warning',
  SHOP_OWNER: 'success',
};

const EMPTY_MANAGER_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'WAREHOUSE_MANAGER',
  locationId: '',
  phone: '',
};

export default function AdminUsers() {
  const { toast } = useToast();
  const [users, setUsers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState('ALL');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [activeUser, setActiveUser] = useState(null);
  const [assignLocationId, setAssignLocationId] = useState('');
  const [form, setForm] = useState(EMPTY_MANAGER_FORM);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [userData, locData] = await Promise.all([
        adminService.getUsers(),
        adminService.getLocations(),
      ]);
      setUsers(userData);
      setLocations(locData);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const warehouseLocations = locations.filter(
    (l) => l.type === 'MAIN_WAREHOUSE' || l.type === 'SUB_WAREHOUSE'
  );

  const filteredUsers = users.filter((u) => {
    if (selectedRole === 'ALL') return true;
    return u.role === selectedRole;
  });

  const handleOpenCreate = () => {
    setForm({
      ...EMPTY_MANAGER_FORM,
      locationId: warehouseLocations[0]?.id ? String(warehouseLocations[0].id) : '',
    });
    setCreateModalOpen(true);
  };

  const handleOpenAssign = (user) => {
    setActiveUser(user);
    setAssignLocationId(user.locationId ? String(user.locationId) : '');
    setAssignModalOpen(true);
  };

  const handleSaveCreate = async (e) => {
    e.preventDefault();
    if (!form.password || form.password.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    try {
      setSaving(true);
      await adminService.createUser(form);
      toast.success(`User "${form.name}" created with role ${form.role}.`);
      setCreateModalOpen(false);
      setForm(EMPTY_MANAGER_FORM);
      await loadData();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to create user account.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAssign = async (e) => {
    e.preventDefault();
    if (!activeUser) return;
    try {
      setSaving(true);
      await adminService.updateUser(activeUser.id, {
        locationId: assignLocationId ? Number(assignLocationId) : null,
      });
      toast.success(`Assigned ${activeUser.name} to selected facility.`);
      setAssignModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to assign facility.');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Full Name & Email',
      sortable: true,
      render: (val, row) => (
        <div>
          <p className="font-semibold text-gray-900 text-xs sm:text-sm">{val}</p>
          <p className="text-[11px] font-mono text-gray-400">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'System Role',
      sortable: true,
      render: (val) => (
        <Badge variant={ROLE_BADGE[val] || 'neutral'}>
          {val.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'locationName',
      label: 'Assigned Location',
      sortable: true,
      render: (val, row) => (
        <div className="flex items-center gap-1.5 text-xs text-gray-700">
          <MapPin size={13} className="text-gray-400 shrink-0" />
          <span>{val}</span>
        </div>
      ),
    },
    {
      key: 'phone',
      label: 'Contact Phone',
      sortable: false,
      render: (val) => <span className="text-gray-500 text-xs font-mono">{val}</span>,
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="User Management"
        subtitle="Provision platform accounts, register warehouse managers, and assign facility boundaries."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Users' }]}
        action={
          <Button
            size="sm"
            variant="primary"
            icon={UserPlus}
            onClick={handleOpenCreate}
          >
            Create Warehouse Manager
          </Button>
        }
      />

      {/* Schema Information Banner */}
      <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs text-blue-800">
        <div className="flex items-center gap-2">
          <Shield size={16} className="text-blue-600 shrink-0" />
          <span>
            <strong>Access Control Policy:</strong> Public registration is strictly restricted to Shop Owners.
            Warehouse Managers and Admins are provisioned here. User accounts are authenticated via JWT; account state is managed via role and facility bindings.
          </span>
        </div>
      </div>

      {loading ? (
        <div className="py-24 flex justify-center">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={filteredUsers}
          searchPlaceholder="Search users by name, email, or role..."
          searchKeys={['name', 'email', 'role', 'locationName']}
          pageSize={10}
          filterComponent={
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="text-xs px-2.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Roles ({users.length})</option>
              <option value="SHOP_OWNER">Shop Owners</option>
              <option value="WAREHOUSE_MANAGER">Warehouse Managers</option>
              <option value="WAREHOUSE_WORKER">Warehouse Workers</option>
              <option value="ADMIN">System Administrators</option>
            </select>
          }
          actions={(row) => (
            <div className="flex items-center justify-end gap-1.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenAssign(row);
                }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-100 transition-colors"
                title="Assign Warehouse / Location"
              >
                <Edit size={15} />
              </button>
            </div>
          )}
        />
      )}

      {/* Create Warehouse Manager / User Modal */}
      {createModalOpen && (
        <Modal
          isOpen={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          title="Provision New User Account"
          size="md"
        >
          <form onSubmit={handleSaveCreate} className="space-y-4 text-xs">
            <Input
              label="Full Name"
              placeholder="e.g. Ramesh Chandra Verma"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />

            <Input
              label="Email Address (Login Username)"
              type="email"
              placeholder="e.g. manager.central@stocksense.com"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />

            <Input
              label="Temporary Password"
              type="password"
              placeholder="At least 6 characters"
              minLength={6}
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Assigned System Role"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="WAREHOUSE_MANAGER">Warehouse Manager</option>
                <option value="SHOP_OWNER">Shop Owner</option>
                <option value="WAREHOUSE_WORKER">Warehouse Worker</option>
                <option value="ADMIN">System Administrator</option>
              </Select>

              <Select
                label="Assign Primary Facility"
                value={form.locationId}
                onChange={(e) => setForm({ ...form, locationId: e.target.value })}
              >
                <option value="">— Unassigned / Global —</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.type})
                  </option>
                ))}
              </Select>
            </div>

            <Input
              label="Direct Contact Number"
              placeholder="+91 98765 43210"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />

            <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setCreateModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary" loading={saving}>
                Provision Account
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Assign Facility Modal */}
      {assignModalOpen && activeUser && (
        <Modal
          isOpen={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          title={`Assign Location: ${activeUser.name}`}
          size="md"
        >
          <form onSubmit={handleSaveAssign} className="space-y-4 text-xs">
            <div className="p-3 bg-gray-50 rounded-lg space-y-1">
              <p className="font-semibold text-gray-900">{activeUser.name}</p>
              <p className="text-gray-500 font-mono">{activeUser.email} · Role: {activeUser.role}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Select Facility Assignment
              </label>
              <select
                value={assignLocationId}
                onChange={(e) => setAssignLocationId(e.target.value)}
                className="w-full text-xs px-3 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">— Unassigned / None —</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.type}) — {loc.address}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setAssignModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary" loading={saving}>
                Save Facility Assignment
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
