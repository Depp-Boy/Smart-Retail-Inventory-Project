import { useState, useEffect } from "react";
import { Eye, ChevronDown, ChevronUp, ArrowRight, Check, CheckCircle2 } from "lucide-react";
import { workerService } from "../../services/workerService";
import { useToast } from "../../context/ToastContext";
import PageHeader from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import LoadingSpinner from "../../components/ui/LoadingSpinner";

const STATUS_BADGE = { "Pending": "warning", "In Progress": "info", "Completed": "success" };
const PRIORITY_BADGE = { "High": "danger", "Normal": "info", "Low": "neutral" };
const STATUS_TRANSITIONS = { "Pending": "In Progress", "In Progress": "Completed" };

function TaskCard({ task, onStatusUpdate, onItemProgress, updating }) {
  const [expanded, setExpanded] = useState(false);
  const nextStatus = STATUS_TRANSITIONS[task.status];
  const allItemsCompleted =
    !task.items ||
    task.items.length === 0 ||
    task.items.every((it) => it.isPicked || Number(it.pickedQty) >= Number(it.requestedQty));

  const isCompleteBlocked = nextStatus === "Completed" && !allItemsCompleted;

  return (
    <Card className={`p-4 transition-all ${task.status === "Pending" ? "border-l-4 border-l-orange-400" : task.status === "In Progress" ? "border-l-4 border-l-blue-500" : "border-l-4 border-l-green-500"}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono font-semibold text-gray-700 text-sm">{task.id}</span>
            <Badge variant={STATUS_BADGE[task.status] || "neutral"}>{task.status}</Badge>
            <Badge variant={PRIORITY_BADGE[task.priority] || "neutral"}>{task.priority}</Badge>
          </div>
          <p className="text-sm font-medium text-gray-900 mt-1">{task.taskType} — {task.destinationShop || task.shopName || "Central Facility"}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {task.items?.length || 0} checklist item(s) {allItemsCompleted ? "· (All items completed)" : "· (Items pending)"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {nextStatus && (
            <div className="flex items-center gap-1.5">
              <Button
                size="xs"
                variant={task.status === "Pending" ? "primary" : "success"}
                icon={ArrowRight}
                onClick={() => onStatusUpdate(task.id, nextStatus)}
                disabled={updating === task.id || isCompleteBlocked}
                title={isCompleteBlocked ? "Complete all required checklist items before marking as Completed" : ""}
              >
                {updating === task.id ? "…" : `Mark ${nextStatus}`}
              </Button>
            </div>
          )}
          <button onClick={() => setExpanded((p) => !p)} className="text-gray-500 hover:text-gray-700 p-1" title={expanded ? "Collapse details" : "Expand checklist"}>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Task Details & Interactive Checklist */}
      {expanded && (
        <div className="mt-4 border-t border-gray-100 pt-4 space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                Required Item Checklist
              </p>
              <span className="text-[11px] text-gray-400">
                Synchronized directly with backend task progress
              </span>
            </div>
            {task.items && task.items.length > 0 ? (
              <div className="space-y-2">
                {task.items.map((item, i) => {
                  const isDone = item.isPicked || Number(item.pickedQty) >= Number(item.requestedQty);
                  const isItemUpdating = updating === `${task.id}-${item.taskItemId || item.id}`;

                  return (
                    <div
                      key={item.taskItemId || item.id || i}
                      className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                        isDone ? "bg-green-50 border-green-200" : "bg-gray-50 border-gray-200"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-900">{item.productName}</p>
                        <p className="text-xs text-gray-500 font-mono">
                          SKU: {item.sku} · Required: {item.requestedQty} {item.unit || "Units"}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className={`text-sm font-semibold ${isDone ? "text-green-700" : "text-gray-700"}`}>
                            {item.pickedQty}/{item.requestedQty} {item.unit || "Units"}
                          </p>
                          <p className="text-xs text-gray-400">
                            {isDone ? "✓ Completed" : "Pending"}
                          </p>
                        </div>
                        {task.status !== "Completed" && (
                          <Button
                            size="xs"
                            variant={isDone ? "secondary" : "primary"}
                            icon={isDone ? CheckCircle2 : Check}
                            disabled={isItemUpdating}
                            onClick={() =>
                              onItemProgress(
                                task.id,
                                item.taskItemId || item.id,
                                isDone ? 0 : item.requestedQty
                              )
                            }
                          >
                            {isItemUpdating ? "…" : isDone ? "Reset" : "Complete"}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-gray-500 italic p-3 bg-gray-50 rounded-lg">
                No individual line items registered for this task.
              </p>
            )}
          </div>
          {task.instructions && (
            <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <span className="font-semibold block text-amber-900 mb-0.5">Manager Instructions:</span>
              {task.instructions}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

export default function WorkerTasks() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("All");
  const [updating, setUpdating] = useState(null);

  const loadTasks = async () => {
    try {
      const data = await workerService.getTasks();
      setTasks(data || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load tasks.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const tabs = ["All", "Pending", "In Progress", "Completed"];
  const filtered = statusFilter === "All" ? tasks : tasks.filter((t) => t.status === statusFilter);

  const handleItemProgress = async (taskId, taskItemId, completedQty) => {
    setUpdating(`${taskId}-${taskItemId}`);
    try {
      await workerService.updateItemProgress(taskId, taskItemId, completedQty);
      await loadTasks();
      toast.success("Checklist item updated.");
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to update item progress.");
    } finally {
      setUpdating(null);
    }
  };

  const handleStatusUpdate = async (taskId, newStatus) => {
    const currentTask = tasks.find((t) => t.id === taskId);
    if (newStatus === "Completed" && currentTask?.items && currentTask.items.length > 0) {
      const incomplete = currentTask.items.some(
        (it) => !it.isPicked && Number(it.pickedQty) < Number(it.requestedQty)
      );
      if (incomplete) {
        toast.error("Cannot mark task as COMPLETED until all checklist items are completed.");
        return;
      }
    }

    setUpdating(taskId);
    try {
      const updated = await workerService.updateTaskStatus(taskId, newStatus);
      await loadTasks();
      toast.success(`Task marked as ${newStatus}.`);
    } catch (err) {
      toast.error(err?.detail || err?.message || "Failed to update task status.");
    } finally {
      setUpdating(null);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader title="My Tasks" subtitle="View your assigned pick, pack, and dispatch tasks for today." />

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t} onClick={() => setStatusFilter(t)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${statusFilter === t ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
            {t}
            {t !== "All" && (
              <span className="ml-1.5 text-xs opacity-70">({tasks.filter((ts) => ts.status === t).length})</span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><LoadingSpinner size="lg" /></div>
      ) : filtered.length === 0 ? (
        <Card className="p-16 text-center text-gray-500">No tasks in this category.</Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onStatusUpdate={handleStatusUpdate}
              onItemProgress={handleItemProgress}
              updating={updating}
            />
          ))}
        </div>
      )}
    </div>
  );
}
