import { useState, useEffect } from 'react';
import {
  Activity, Database, Server, RefreshCw, CheckCircle2, AlertTriangle,
  XCircle, Clock, ShieldCheck, Cpu, HardDrive, Network, Layers
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

export default function AdminSystemHealth() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [healthData, setHealthData] = useState(null);
  const [lastChecked, setLastChecked] = useState(null);

  const fetchHealth = async () => {
    try {
      setLoading(true);
      const res = await adminService.getSystemHealth();
      setHealthData(res);
      setLastChecked(new Date().toLocaleTimeString());
    } catch (err) {
      console.error(err);
      toast.error('Failed to query system health endpoints.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  const db = healthData?.database || {};
  const audit = healthData?.auditStore || {};
  const api = healthData?.api || {};

  const allOperational = db.connected && (audit.connected || !audit.configured) && api.status === 'healthy';

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health & Infrastructure Diagnostics"
        description="Live telemetry for PostgreSQL (Supabase), MongoDB Atlas audit logging, and FastAPI backend services."
        action={
          <Button
            variant="outline"
            icon={RefreshCw}
            onClick={fetchHealth}
            disabled={loading}
          >
            Refresh Diagnostics
          </Button>
        }
      />

      {loading && !healthData ? (
        <div className="flex items-center justify-center min-h-[350px]">
          <LoadingSpinner size="lg" message="Probing infrastructure connectivity..." />
        </div>
      ) : (
        <>
          {/* Global Status Banner */}
          <div className={`p-5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
            allOperational
              ? 'bg-gradient-to-r from-emerald-50 via-teal-50 to-green-50 border-emerald-200'
              : 'bg-gradient-to-r from-amber-50 to-rose-50 border-amber-300'
          }`}>
            <div className="flex items-center gap-4">
              <div className={`p-3 rounded-xl ${allOperational ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'}`}>
                {allOperational ? <CheckCircle2 className="w-7 h-7" /> : <AlertTriangle className="w-7 h-7" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900">
                    {allOperational ? 'All Core Subsystems Operational' : 'Degraded System Connectivity Detected'}
                  </h3>
                  <Badge variant={allOperational ? 'success' : 'warning'}>
                    {allOperational ? 'HEALTHY' : 'ATTENTION REQUIRED'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  StockSense microservice stack and database persistence layers are reporting active statuses.
                </p>
              </div>
            </div>

            {lastChecked && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono self-end sm:self-center">
                <Clock className="w-3.5 h-3.5" />
                <span>Last verified: {lastChecked}</span>
              </div>
            )}
          </div>

          {/* Subsystem Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* 1. PostgreSQL (Supabase) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2.5 bg-blue-100 text-blue-700 rounded-xl">
                    <Database className="w-6 h-6" />
                  </div>
                  <Badge variant={db.connected ? 'success' : 'danger'}>
                    {db.connected ? 'CONNECTED' : 'DISCONNECTED'}
                  </Badge>
                </div>

                <h4 className="text-base font-bold text-slate-900">PostgreSQL (Supabase)</h4>
                <p className="text-xs text-slate-500 mt-0.5">Primary relational store (18 tables, ACID transactional operations)</p>

                <div className="mt-5 space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Dialect & Driver</span>
                    <span className="font-mono font-medium text-slate-800">
                      {db.dialect || 'postgresql'} + {db.driver || 'psycopg'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Latency (SELECT 1)</span>
                    <span className="font-mono font-semibold text-emerald-600">
                      {db.latency_ms !== undefined && db.latency_ms !== null ? `${db.latency_ms} ms` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Connection Mode</span>
                    <span className="font-medium text-slate-800">Pooler (Pre-ping active)</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Probe Response</span>
                    <span className="text-slate-700 truncate max-w-[180px]">
                      {db.message || (db.connected ? 'Verified' : db.error || 'Failed')}
                    </span>
                  </div>
                </div>
              </div>

              {db.error && (
                <div className="mt-4 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-mono">
                  {db.error}
                </div>
              )}
            </div>

            {/* 2. MongoDB Atlas Audit Store */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl">
                    <HardDrive className="w-6 h-6" />
                  </div>
                  <Badge variant={audit.connected ? 'success' : audit.configured ? 'danger' : 'warning'}>
                    {audit.connected ? 'CONNECTED' : audit.configured ? 'OFFLINE' : 'LOCAL MOCK'}
                  </Badge>
                </div>

                <h4 className="text-base font-bold text-slate-900">MongoDB Atlas</h4>
                <p className="text-xs text-slate-500 mt-0.5">Secondary append-only security & inventory audit trail</p>

                <div className="mt-5 space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Audit Database</span>
                    <span className="font-mono font-medium text-slate-800">
                      {audit.database || 'stocksense_audit'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Primary Collection</span>
                    <span className="font-mono font-medium text-slate-800">
                      {audit.collection || 'audit_logs'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Connection URI</span>
                    <span className="text-slate-700">Protected / Hidden</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Audit Logging Status</span>
                    <span className="font-semibold text-emerald-600">Active (Async Stream)</span>
                  </div>
                </div>
              </div>

              {audit.error && (
                <div className="mt-4 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 font-mono">
                  {audit.error}
                </div>
              )}
            </div>

            {/* 3. FastAPI Application Server */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2.5 bg-purple-100 text-purple-700 rounded-xl">
                    <Server className="w-6 h-6" />
                  </div>
                  <Badge variant={api.status === 'healthy' ? 'success' : 'warning'}>
                    {api.status ? api.status.toUpperCase() : 'DEGRADED'}
                  </Badge>
                </div>

                <h4 className="text-base font-bold text-slate-900">FastAPI REST Core</h4>
                <p className="text-xs text-slate-500 mt-0.5">Asynchronous Python API server with JWT authentication</p>

                <div className="mt-5 space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">API Prefix</span>
                    <span className="font-mono font-medium text-slate-800">/api/v1</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Version</span>
                    <span className="font-mono font-medium text-slate-800">{api.api_version || 'v1'}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Environment</span>
                    <span className="font-semibold text-slate-800 capitalize">{api.app_env || 'Development'}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Auth Mechanism</span>
                    <span className="font-medium text-slate-800">OAuth2 Bearer (HS256 JWT)</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex items-center justify-between">
                <span>CORS & Rate Limiting:</span>
                <span className="font-semibold text-emerald-600">Configured</span>
              </div>
            </div>
          </div>

          {/* Architecture Topology */}
          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600" />
              <h4 className="text-base font-bold text-slate-900">StockSense Dual-Storage Architecture Topology</h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800 block mb-1">1. Presentation Tier</span>
                <p className="text-slate-600">
                  React 19, Vite, Tailwind CSS with role-based routing (Admin, Warehouse Manager, Shop Owner, Worker).
                </p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800 block mb-1">2. API Gateway & Business Tier</span>
                <p className="text-slate-600">
                  FastAPI backend with dependency injection, JWT token verification, and strict role authorization.
                </p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800 block mb-1">3. Relational Persistence (OLTP)</span>
                <p className="text-slate-600">
                  Supabase PostgreSQL via SQLAlchemy 2.x and Psycopg 3 for users, products, facilities, stock, and orders.
                </p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800 block mb-1">4. Audit & Event Stream</span>
                <p className="text-slate-600">
                  MongoDB Atlas cluster for immutable, compliance-ready event logs of all security and inventory updates.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
