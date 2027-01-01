import { useState, useEffect } from "react";
import {
  UserPlus, ClipboardList, Star, Trash2, AlertTriangle,
  Edit2, Phone, Mail, MapPin, Clock, Save, RefreshCw, ChevronRight,
} from "lucide-react";
import { warehouseService } from "../../services/warehouseService";
import { useToast } from "../../context/ToastContext";
import PageHeader from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";

const STATUS_BADGE = { "On Duty": "success", "Off Duty": "neutral", "On Leave": "warning" };
const SHIFTS = [
  "Morning Shift (06:00 AM - 02:30 PM)",
  "General Shift (09:00 AM - 05:30 PM)",
  "Evening Shift (02:00 PM - 10:30 PM)",
  "Night Shift (10:00 PM - 06:00 AM)",
];
const TASK_TYPES = ["Picking", "Packing", "Dispatch"];
const PRIORITIES = ["High", "Normal", "Low"];

const EMPTY_WORKER = { name: "", role: "Warehouse Associate", phone: "", email: "", password: "", shift: SHIFTS[1] };
const EMPTY_TASK = { assignedToWorkerId: "", taskType: TASK_TYPES[0], priority: PRIORITIES[1], dueDate: "", notes: "", allocationId: "", items: [] };

function WorkerCard({ worker, onSelect, onDelete }) {
  const initials = (worker.name || "W")
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <Card
      onClick={() => onSelect(worker)}
      className="p-5 group cursor-pointer border-gray-200 hover:border-blue-400 hover:shadow-md transition-all"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-blue-100 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center text-blue-700 font-bold text-sm shrink-0">
          {initials}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="font-semibold text-gray-900 truncate group-hover:text-blue-700 transition-colors">
              {worker.name}
            </p>
            <div className="flex items-center gap-1">
              <Badge variant={STATUS_BADGE[worker.status] || "neutral"}>{worker.status}</Badge>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(worker);
                }}
                title={`Delete ${worker.name}`}
                aria-label={`Delete ${worker.name}`}
                className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">{worker.role}</p>
          <p className="text-xs text-gray-500 font-mono mt-0.5">{worker.workerCode || worker.employeeCode}</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="bg-blue-50 rounded-lg py-2">
          <p className="text-lg font-bold text-blue-700">{worker.activeTasksCount ?? 0}</p>
          <p className="text-xs text-gray-500">Active</p>
        </div>
        <div className="bg-green-50 rounded-lg py-2">
          <p className="text-lg font-bold text-green-700">{worker.completedTasksCount ?? 0}</p>
          <p className="text-xs text-gray-500">Done</p>
        </div>
        <div className="bg-yellow-50 rounded-lg py-2">
          <div className="flex items-center justify-center gap-0.5">
            <p className="text-lg font-bold text-yellow-700">{worker.rating ?? "—"}</p>
            {worker.rating && worker.rating !== "—" && (
              <Star className="w-3 h-3 text-yellow-500 fill-yellow-500" />
            )}
          </div>
          <p className="text-xs text-gray-500">Rating</p>
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-gray-100 space-y-1 text-xs text-gray-500">
        <p className="truncate">{worker.assignedZone}</p>
        <p className="truncate">{worker.shift}</p>
        {worker.phone && <p className="font-mono text-gray-600">{worker.phone}</p>}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-xs font-medium text-blue-600 opacity-80 group-hover:opacity-100">
        <span>View details & edit</span>
        <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
      </div>
    </Card>
  );
}

export default function WarehouseWorkers() {
  const { toast } = useToast();
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [allocations, setAllocations] = useState([]);
  const [workerForm, setWorkerForm] = useState(EMPTY_WORKER);
  const [taskForm, setTaskForm] = useState(EMPTY_TASK);
  const [saving, setSaving] = useState(false);

  // Worker detail & edit modal state
  const [selectedWorker, setSelectedWorker] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "" });
  const [updatingWorker, setUpdatingWorker] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadWorkers = async () => {
    setLoading(true);
    try {
      const list = await warehouseService.getWorkers();
      setWorkers(list);
      setSelectedWorker((prev) => {
        if (!prev) return null;
        return list.find((w) => Number(w.workerId) === Number(prev.workerId)) || null;
      });
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to load workers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkers();
  }, []);

  const handleOpenWorkerDetail = (worker) => {
    setSelectedWorker(worker);
    setEditForm({
      name: worker.name || "",
      email: worker.email || "",
      phone: worker.phone || "",
    });
    setIsEditing(false);
  };

  const handleSaveWorkerEdit = async (e) => {
    e.preventDefault();
    if (!selectedWorker) return;
    if (!editForm.name.trim() || !editForm.email.trim()) {
      toast.error("Name and email are required.");
      return;
    }
    setUpdatingWorker(true);
    try {
      await warehouseService.updateWorker(selectedWorker.workerId || selectedWorker.id, editForm);
      toast.success(`Worker ${editForm.name.trim()} updated successfully.`);
      setIsEditing(false);
      await loadWorkers();
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to update worker.");
    } finally {
      setUpdatingWorker(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await warehouseService.deleteWorker(deleteTarget.workerId || deleteTarget.id);
      toast.success(res?.message || `Worker ${deleteTarget.name} deleted successfully.`);
      if (selectedWorker && Number(selectedWorker.workerId) === Number(deleteTarget.workerId)) {
        setSelectedWorker(null);
      }
      setDeleteTarget(null);
      await loadWorkers();
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to delete worker.");
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenAssign = async () => {
    setTaskForm(EMPTY_TASK);
    setAssignOpen(true);
    try {
      const res = await warehouseService.getAllocations();
      setAllocations(res.rawAllocations || res.activeAllocations || []);
    } catch (err) {
      console.warn("Failed to load allocations:", err);
    }
  };

  const handleAddWorker = async (e) => {
    e.preventDefault();
    if (!workerForm.password || workerForm.password.length < 6) {
      toast.error("Please enter a password of at least 6 characters.");
      return;
    }
    setSaving(true);
    try {
      const worker = await warehouseService.addWorker(workerForm);
      setAddOpen(false);
      setWorkerForm(EMPTY_WORKER);
      toast.success(`Worker ${worker.name} added.`);
      await loadWorkers();
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to add worker.");
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTask = async (e) => {
    e.preventDefault();
    if (!taskForm.assignedToWorkerId) {
      toast.error("Please select a worker.");
      return;
    }
    setSaving(true);
    try {
      const worker = workers.find((w) => String(w.id) === String(taskForm.assignedToWorkerId));
      const task = await warehouseService.assignTask({
        ...taskForm,
        assignedToWorkerName: worker?.name || "",
      });
      setAssignOpen(false);
      setTaskForm(EMPTY_TASK);
      toast.success(`Task ${task.id} assigned to ${worker?.name}.`);
      await loadWorkers();
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to assign task.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeader
          title="Workers"
          subtitle="Manage your warehouse worker team — click any worker card to view details, edit, or remove."
        />
        <div className="flex gap-2.5">
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadWorkers} disabled={loading}>
            Refresh
          </Button>
          <Button variant="ghost" size="sm" icon={ClipboardList} onClick={handleOpenAssign}>
            Assign Task
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={UserPlus}
            onClick={() => {
              setWorkerForm(EMPTY_WORKER);
              setAddOpen(true);
            }}
          >
            Add Worker
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 bg-gray-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : workers.length === 0 ? (
        <Card className="p-12 text-center text-gray-500">
          No warehouse workers registered for this location yet.
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {workers.map((w) => (
            <WorkerCard
              key={w.id}
              worker={w}
              onSelect={handleOpenWorkerDetail}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {/* Worker Details & Edit Modal */}
      <Modal
        isOpen={Boolean(selectedWorker)}
        onClose={() => {
          if (!updatingWorker) {
            setSelectedWorker(null);
            setIsEditing(false);
          }
        }}
        title={isEditing ? `Edit Worker — ${selectedWorker?.name}` : `Worker Details — ${selectedWorker?.name}`}
        size="md"
      >
        {selectedWorker && !isEditing && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 bg-gray-50 rounded-xl p-4">
              <div>
                <h4 className="font-bold text-gray-900 text-base">{selectedWorker.name}</h4>
                <p className="text-xs font-mono text-gray-500 mt-0.5">{selectedWorker.workerCode}</p>
                <p className="text-xs text-gray-500">{selectedWorker.role}</p>
              </div>
              <Badge variant={STATUS_BADGE[selectedWorker.status] || "neutral"}>
                {selectedWorker.status}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-xl font-bold text-blue-700">{selectedWorker.activeTasksCount ?? 0}</p>
                <p className="text-xs text-gray-500">Active Tasks</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-xl font-bold text-green-700">{selectedWorker.completedTasksCount ?? 0}</p>
                <p className="text-xs text-gray-500">Completed</p>
              </div>
              <div className="bg-yellow-50 rounded-lg p-3">
                <p className="text-xl font-bold text-yellow-700">{selectedWorker.rating ?? "—"}</p>
                <p className="text-xs text-gray-500">Rating</p>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center gap-3 p-2.5 rounded-lg border border-gray-100">
                <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400">Email Address</p>
                  <p className="font-medium text-gray-800">{selectedWorker.email || "—"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-2.5 rounded-lg border border-gray-100">
                <Phone className="w-4 h-4 text-gray-400 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400">Phone Number</p>
                  <p className="font-medium text-gray-800">{selectedWorker.phone || "Not provided"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-2.5 rounded-lg border border-gray-100">
                <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400">Assigned Zone</p>
                  <p className="font-medium text-gray-800">{selectedWorker.assignedZone}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-2.5 rounded-lg border border-gray-100">
                <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400">Assigned Shift</p>
                  <p className="font-medium text-gray-800">{selectedWorker.shift}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-gray-100">
              <Button
                type="button"
                variant="danger"
                size="sm"
                icon={Trash2}
                onClick={() => setDeleteTarget(selectedWorker)}
              >
                Delete Worker
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedWorker(null)}>
                  Close
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={Edit2}
                  onClick={() => setIsEditing(true)}
                >
                  Edit Info
                </Button>
              </div>
            </div>
          </div>
        )}

        {selectedWorker && isEditing && (
          <form onSubmit={handleSaveWorkerEdit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email Address <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                required
                value={editForm.email}
                onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 XXXXX XXXXX"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsEditing(false)}
                disabled={updatingWorker}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" icon={Save} loading={updatingWorker}>
                {updatingWorker ? "Saving…" : "Save Changes"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Worker Modal */}
      <Modal isOpen={addOpen} onClose={() => setAddOpen(false)} title="Add New Worker" size="md">
        <form onSubmit={handleAddWorker} className="space-y-4">
          {[
            { key: "name", label: "Full Name", type: "text", required: true },
            { key: "role", label: "Role / Designation", type: "text", required: true },
            { key: "email", label: "Email Address", type: "email", required: true },
            { key: "password", label: "Temporary Password", type: "password", required: true, minLength: 6 },
            { key: "phone", label: "Phone Number", type: "tel" },
          ].map(({ key, label, type, required, minLength }) => (
            <div key={key}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {label}
                {required && <span className="text-red-500 ml-0.5">*</span>}
              </label>
              <input
                type={type}
                minLength={minLength}
                value={workerForm[key] ?? ""}
                onChange={(e) => setWorkerForm((p) => ({ ...p, [key]: e.target.value }))}
                required={!!required}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ))}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Assigned Shift</label>
            <select
              value={workerForm.shift}
              onChange={(e) => setWorkerForm((p) => ({ ...p, shift: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {SHIFTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Adding…" : "Add Worker"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Task Modal */}
      <Modal isOpen={assignOpen} onClose={() => setAssignOpen(false)} title="Assign Task to Worker" size="md">
        <form onSubmit={handleAssignTask} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Worker <span className="text-red-500">*</span>
            </label>
            <select
              value={taskForm.assignedToWorkerId}
              onChange={(e) => setTaskForm((p) => ({ ...p, assignedToWorkerId: e.target.value }))}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">— Select worker —</option>
              {workers
                .filter((w) => w.status === "On Duty")
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.workerCode})
                  </option>
                ))}
            </select>
          </div>
          {allocations.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Order Allocation Reference</label>
              <select
                value={taskForm.allocationId || ""}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : "";
                  const sel = allocations.find((a) => Number(a.allocationId || a.id) === val);
                  setTaskForm((p) => ({
                    ...p,
                    allocationId: val,
                    items: sel
                      ? [
                          {
                            product_id: Number(sel.productId || sel.items?.[0]?.productId),
                            quantity: Number(sel.allocatedQuantity || sel.items?.[0]?.quantity || 1),
                          },
                        ]
                      : [],
                  }));
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">— Auto-select from active allocations —</option>
                {allocations.map((a) => (
                  <option key={a.allocationId || a.id} value={a.allocationId || a.id}>
                    Allocation #{a.allocationId || a.id} ({a.orderNumber}) — {a.productName} ({a.allocatedQuantity} units)
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Task Type</label>
            <select
              value={taskForm.taskType}
              onChange={(e) => setTaskForm((p) => ({ ...p, taskType: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {TASK_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
            <select
              value={taskForm.priority}
              onChange={(e) => setTaskForm((p) => ({ ...p, priority: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {PRIORITIES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Due Date/Time</label>
            <input
              type="datetime-local"
              value={taskForm.dueDate}
              onChange={(e) => setTaskForm((p) => ({ ...p, dueDate: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={taskForm.notes}
              onChange={(e) => setTaskForm((p) => ({ ...p, notes: e.target.value }))}
              rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Assigning…" : "Assign Task"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Worker Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Worker"
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-gray-900">
                Are you sure you want to delete this worker?
              </p>
              {deleteTarget && (
                <p className="text-sm text-gray-600">
                  Worker: <span className="font-semibold text-gray-900">{deleteTarget.name}</span>{" "}
                  <span className="text-xs font-mono text-gray-500">
                    ({deleteTarget.workerCode || deleteTarget.employeeCode})
                  </span>
                </p>
              )}
              <p className="text-xs text-gray-500">
                This permanently removes the worker account. Workers with existing task or dispatch history cannot be deleted to preserve operational records.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button type="button" variant="danger" icon={Trash2} loading={deleting} onClick={handleConfirmDelete}>
              {deleting ? "Deleting…" : "Delete Worker"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
