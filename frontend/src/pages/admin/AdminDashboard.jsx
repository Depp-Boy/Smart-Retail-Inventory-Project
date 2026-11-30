import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Store, Building2, HardHat, ShieldCheck, MapPin,
  Activity, ArrowUpRight, CheckCircle2, AlertTriangle, FileText,
  Package, Database,
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import PageHeader from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

export default function AdminDashboard() {
  const { toast } = useToast();
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMetrics = async () => {
    try {
      setLoading(true);
      const data = await adminService.getDashboardMetrics();
      setMetrics(data);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load platform dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  if (loading) {
    return (
      <div className="py-24 flex justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Platform Administration Dashboard"
        subtitle="Global surveillance of StockSense users, multi-tier locations, database clusters, and MongoDB audit history."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Dashboard' }]}
        action={
          <div className="flex gap-2">
            <Link to="/admin/system-health">
              <Button size="sm" variant="outline" icon={Activity}>
                System Health
              </Button>
            </Link>
            <Link to="/admin/users">
              <Button size="sm" variant="primary" icon={Users}>
                Manage Users
              </Button>
            </Link>
          </div>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Total Users</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <Users size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-gray-900">{metrics?.totalUsers ?? 0}</span>
            <span className="text-xs text-gray-500">accounts registered</span>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>Admins: {metrics?.admins ?? 0}</span>
            <Link to="/admin/users" className="text-blue-600 hover:text-blue-700 font-medium inline-flex items-center gap-0.5">
              Directory <ArrowUpRight size={13} />
            </Link>
          </div>
        </Card>

        {/* Shop Owners */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Shop Owners</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <Store size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-gray-900">{metrics?.shopOwners ?? 0}</span>
            <span className="text-xs text-gray-500">retail accounts</span>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>Active Shops: {metrics?.shopsCount ?? 0}</span>
            <span className="text-emerald-600 font-medium">Retail Tier</span>
          </div>
        </Card>

        {/* Warehouse Managers */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Warehouse Managers</span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
              <Building2 size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-gray-900">{metrics?.warehouseManagers ?? 0}</span>
            <span className="text-xs text-gray-500">supervisors</span>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>Warehouses: {metrics?.warehousesCount ?? 0}</span>
            <span className="text-purple-600 font-medium">Supply Tier</span>
          </div>
        </Card>

        {/* Warehouse Workers */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Warehouse Workers</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
              <HardHat size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-gray-900">{metrics?.warehouseWorkers ?? 0}</span>
            <span className="text-xs text-gray-500">fulfillment staff</span>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>Task execution active</span>
            <span className="text-amber-600 font-medium">Floor Staff</span>
          </div>
        </Card>
      </div>

      {/* Facilities & Infrastructure Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Total Locations Breakdown */}
        <Card className="p-6 lg:col-span-1 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin size={18} className="text-blue-600" />
              <h3 className="font-bold text-gray-900 text-sm">Location Infrastructure</h3>
            </div>
            <Link to="/admin/locations" className="text-xs text-blue-600 hover:text-blue-700 font-medium">
              Manage
            </Link>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl space-y-3">
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-600">Total Registered Facilities</span>
              <span className="font-bold text-gray-900 text-base">{metrics?.totalLocations ?? 0}</span>
            </div>
            <div className="h-px bg-gray-200" />
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-500 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" />
                Warehouses (Main & Sub)
              </span>
              <span className="font-semibold text-gray-800">{metrics?.warehousesCount ?? 0}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-500 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                Retail Shops
              </span>
              <span className="font-semibold text-gray-800">{metrics?.shopsCount ?? 0}</span>
            </div>
          </div>

          {/* Infrastructure Health Status */}
          <div className="pt-2 space-y-2.5">
            <div className="flex items-center justify-between text-xs p-3 rounded-lg border border-gray-100">
              <div className="flex items-center gap-2">
                <Database size={15} className="text-gray-600" />
                <span className="font-medium text-gray-800">PostgreSQL (Supabase)</span>
              </div>
              <Badge variant={metrics?.databaseConnected ? 'success' : 'danger'}>
                {metrics?.databaseConnected ? 'Online (Psycopg3)' : 'Disconnected'}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-xs p-3 rounded-lg border border-gray-100">
              <div className="flex items-center gap-2">
                <FileText size={15} className="text-gray-600" />
                <span className="font-medium text-gray-800">MongoDB Audit Store</span>
              </div>
              <Badge variant={metrics?.auditStoreConnected ? 'success' : 'warning'}>
                {metrics?.auditStoreConnected ? 'Active (Atlas)' : 'Degraded'}
              </Badge>
            </div>
          </div>
        </Card>

        {/* Recent Audit Log Activity */}
        <Card className="p-6 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-emerald-600" />
              <h3 className="font-bold text-gray-900 text-sm">Recent Audit Stream (MongoDB)</h3>
            </div>
            <Link to="/admin/audit-logs" className="text-xs text-blue-600 hover:text-blue-700 font-medium">
              View All Logs →
            </Link>
          </div>

          {metrics?.recentEvents && metrics.recentEvents.length > 0 ? (
            <div className="divide-y divide-gray-100">
              {metrics.recentEvents.map((evt, idx) => (
                <div key={evt.audit_id || idx} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-gray-900">{evt.event_type}</span>
                      <Badge variant="neutral">{evt.actor_role || 'SYSTEM'}</Badge>
                    </div>
                    <p className="text-gray-500">
                      Entity: <span className="font-medium text-gray-700">{evt.entity_type} #{evt.entity_id || 'N/A'}</span>
                      {evt.location_id && ` · Location #${evt.location_id}`}
                    </p>
                  </div>
                  <span className="text-[11px] text-gray-400 whitespace-nowrap">
                    {evt.timestamp ? new Date(evt.timestamp).toLocaleTimeString() : 'Recent'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center text-gray-400 text-xs">
              No recent audit events captured in MongoDB cluster.
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Link to="/admin/audit-logs">
              <Button size="xs" variant="secondary" icon={FileText}>
                Open Comprehensive Audit Explorer
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
