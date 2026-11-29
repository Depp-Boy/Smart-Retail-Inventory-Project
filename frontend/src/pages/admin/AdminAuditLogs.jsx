import { useState, useEffect } from 'react';
import {
  FileText, Shield, Clock, Database, Search, Filter, RefreshCw,
  Eye, Check, Copy, ChevronLeft, ChevronRight, User, Terminal
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

const EVENT_TYPE_COLORS = {
  USER_LOGIN: 'info',
  USER_LOGOUT: 'default',
  USER_REGISTERED: 'primary',
  ADMIN_USER_CREATED: 'primary',
  ADMIN_USER_UPDATED: 'warning',
  STOCK_ADJUSTMENT: 'warning',
  PRODUCT_CREATED: 'success',
  ORDER_CREATED: 'primary',
  ORDER_STATUS_UPDATED: 'info',
  TRANSFER_CREATED: 'primary',
  LOCATION_CREATED: 'success',
};

const COMMON_EVENT_TYPES = [
  { value: '', label: 'All Event Types' },
  { value: 'ADMIN_USER_CREATED', label: 'Admin User Created' },
  { value: 'ADMIN_USER_UPDATED', label: 'Admin User Updated' },
  { value: 'STOCK_ADJUSTMENT', label: 'Stock Adjustment' },
  { value: 'USER_LOGIN', label: 'User Login' },
  { value: 'USER_REGISTERED', label: 'User Registered' },
  { value: 'PRODUCT_CREATED', label: 'Product Created' },
  { value: 'ORDER_CREATED', label: 'Order Created' },
  { value: 'ORDER_STATUS_UPDATED', label: 'Order Status Updated' },
  { value: 'TRANSFER_CREATED', label: 'Transfer Created' },
];

const COMMON_ENTITIES = [
  { value: '', label: 'All Entity Types' },
  { value: 'user', label: 'User' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'product', label: 'Product' },
  { value: 'order', label: 'Order' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'location', label: 'Location' },
];

export default function AdminAuditLogs() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Filters
  const [eventType, setEventType] = useState('');
  const [entityType, setEntityType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Payload Modal
  const [selectedLog, setSelectedLog] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const fetchLogs = async (currentPage = page, currentSize = pageSize) => {
    try {
      setLoading(true);
      const params = {
        skip: (currentPage - 1) * currentSize,
        limit: currentSize,
      };
      if (eventType) params.event_type = eventType;
      if (entityType) params.entity_type = entityType;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const res = await adminService.getAuditLogs(params);
      setLogs(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      console.error(err);
      toast.error('Failed to query MongoDB audit trail.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(page, pageSize);
  }, [page, pageSize]);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    setPage(1);
    fetchLogs(1, pageSize);
  };

  const handleResetFilters = () => {
    setEventType('');
    setEntityType('');
    setStartDate('');
    setEndDate('');
    setPage(1);
    // Reload without filters
    setTimeout(() => {
      adminService.getAuditLogs({ skip: 0, limit: pageSize }).then((res) => {
        setLogs(res.items || []);
        setTotal(res.total || 0);
      });
    }, 0);
  };

  const handleCopyJson = () => {
    if (!selectedLog) return;
    navigator.clipboard.writeText(JSON.stringify(selectedLog.details, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const totalPages = Math.ceil(total / pageSize) || 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & System Audit Logs"
        description="Immutable audit trail of authentication, administrative actions, and stock changes stored in MongoDB Atlas."
        action={
          <Button
            variant="outline"
            icon={RefreshCw}
            onClick={() => fetchLogs(page, pageSize)}
            disabled={loading}
          >
            Refresh Logs
          </Button>
        }
      />

      {/* Filter Card */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-4">
        <form onSubmit={handleApplyFilters} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <Select
            label="Event Type"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            options={COMMON_EVENT_TYPES}
          />

          <Select
            label="Entity Type"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            options={COMMON_ENTITIES}
          />

          <Input
            label="From Date (UTC)"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />

          <Input
            label="To Date (UTC)"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />

          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              Total matched events in MongoDB: <span className="font-semibold text-slate-900">{total}</span>
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleResetFilters}>
                Reset
              </Button>
              <Button type="submit" variant="primary" size="sm" icon={Filter}>
                Apply Filters
              </Button>
            </div>
          </div>
        </form>
      </div>

      {/* Audit Log Stream */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center min-h-[350px]">
            <LoadingSpinner size="lg" message="Querying MongoDB audit documents..." />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <Database className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h4 className="text-base font-semibold text-slate-800">No Audit Events Found</h4>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
              There are no recorded audit entries matching your current filter criteria in the MongoDB Atlas database.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-500 tracking-wider">
                <tr>
                  <th className="px-4 py-3">Timestamp (Local)</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Target Entity</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => {
                  const badgeVariant = EVENT_TYPE_COLORS[log.eventType] || 'default';
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600 font-mono">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{log.timestamp}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Badge variant={badgeVariant}>{log.eventType}</Badge>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-sm">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-medium text-slate-800">
                            {log.actorRole || 'SYSTEM'}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">
                            (ID: {log.actorId ?? 'SYS'})
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {log.entityType ? (
                          <div className="text-xs">
                            <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded font-semibold uppercase">
                              {log.entityType}
                            </span>
                            <span className="ml-1 text-slate-500 font-mono">#{log.entityId}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">None</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600">
                        {log.locationId ? (
                          <span className="font-mono">Facility #{log.locationId}</span>
                        ) : (
                          <span className="text-slate-400 italic">Global / None</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Terminal}
                          onClick={() => {
                            setSelectedLog(log);
                            setModalOpen(true);
                          }}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Server Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between gap-4 flex-wrap bg-slate-50/50">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Items per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="text-xs border border-slate-300 rounded px-2 py-1 bg-white focus:outline-hidden"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-xs text-slate-500">
              Showing {(page - 1) * pageSize + 1} - {Math.min(page * pageSize, total)} of {total}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={ChevronLeft}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-xs font-medium text-slate-700 px-2">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              icon={ChevronRight}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {/* Payload Inspector Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Audit Event Document Inspector"
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <span className="text-slate-400 block uppercase tracking-wider font-semibold">Event ID</span>
                <span className="font-mono text-slate-800 font-bold truncate block">{selectedLog.id}</span>
              </div>
              <div>
                <span className="text-slate-400 block uppercase tracking-wider font-semibold">Event Type</span>
                <span className="text-slate-800 font-bold">{selectedLog.eventType}</span>
              </div>
              <div>
                <span className="text-slate-400 block uppercase tracking-wider font-semibold">Actor</span>
                <span className="text-slate-800 font-bold">{selectedLog.actorRole} (#{selectedLog.actorId})</span>
              </div>
              <div>
                <span className="text-slate-400 block uppercase tracking-wider font-semibold">Timestamp</span>
                <span className="text-slate-800 font-mono">{selectedLog.timestamp}</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  MongoDB Document Payload (`details`)
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={copied ? Check : Copy}
                  onClick={handleCopyJson}
                >
                  {copied ? 'Copied!' : 'Copy JSON'}
                </Button>
              </div>
              <div className="p-4 bg-slate-900 rounded-xl overflow-x-auto max-h-[350px]">
                <pre className="text-xs font-mono text-emerald-400 whitespace-pre">
                  {JSON.stringify(selectedLog.details, null, 2)}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
