import { useState, useEffect } from 'react';
import { Plus, Edit2, Eye, Info } from 'lucide-react';
import { shopService } from '../../services/shopService';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/common/DataTable';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';

export default function ShopInventory() {
  const { toast } = useToast();
  const [inventory, setInventory] = useState([]);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedStatus, setSelectedStatus] = useState('All Statuses');

  // Modals
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [activeItem, setActiveItem] = useState(null);

  // Form states
  const [editQuantity, setEditQuantity] = useState('');
  const [editThreshold, setEditThreshold] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [addQuantity, setAddQuantity] = useState('10');

  const loadInventory = async () => {
    try {
      setLoading(true);
      const [invData, prodData] = await Promise.all([
        shopService.getInventory(),
        shopService.getProducts().catch(() => []),
      ]);
      setInventory(invData || []);
      setCatalogProducts(prodData || []);
    } catch (err) {
      console.error(err);
      toast.error(err?.detail || err?.message || 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  // Build map of currently stocked product quantities
  const stockedQtyByProductId = new Map(
    inventory.map((it) => [Number(it.productId), Number(it.quantity || 0)])
  );

  // Sort catalog products: unstocked products first, then stocked products
  const sortedCatalog = [...catalogProducts].sort((a, b) => {
    const aStocked = stockedQtyByProductId.has(Number(a.id)) ? 1 : 0;
    const bStocked = stockedQtyByProductId.has(Number(b.id)) ? 1 : 0;
    if (aStocked !== bStocked) return aStocked - bStocked;
    return (a.name || '').localeCompare(b.name || '');
  });

  const selectedProduct = sortedCatalog.find((p) => Number(p.id) === Number(selectedProductId)) || null;

  // Dynamic category filter options from actual inventory
  const categories = [
    'All Categories',
    ...Array.from(new Set(inventory.map((i) => i.category).filter(Boolean))).sort(),
  ];

  const filteredData = inventory.filter((item) => {
    const matchCategory = selectedCategory === 'All Categories' || item.category === selectedCategory;
    const matchStatus = selectedStatus === 'All Statuses' || item.status === selectedStatus;
    return matchCategory && matchStatus;
  });

  const handleOpenAddModal = () => {
    const firstUnstocked = sortedCatalog.find((p) => !stockedQtyByProductId.has(Number(p.id))) || sortedCatalog[0];
    setSelectedProductId(firstUnstocked ? String(firstUnstocked.id) : '');
    setAddQuantity('10');
    setAddModalOpen(true);
  };

  const handleEditClick = (item) => {
    setActiveItem(item);
    setEditQuantity(String(item.quantity));
    setEditThreshold(String(item.reorderThreshold));
    setEditModalOpen(true);
  };

  const handleViewClick = (item) => {
    setActiveItem(item);
    setViewModalOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!activeItem) return;
    try {
      setSaving(true);
      await shopService.updateInventoryItem(activeItem.id, {
        productId: activeItem.productId,
        quantity: Number(editQuantity),
        previousQuantity: Number(activeItem.quantity),
        reorderThreshold: Number(editThreshold),
      });
      toast.success(`Inventory for ${activeItem.productName} updated in database.`);
      setEditModalOpen(false);
      await loadInventory();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to update inventory.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    const pid = Number(selectedProductId);
    const qty = Number(addQuantity);
    if (!pid) {
      toast.error('Please select a product from the catalog.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error('Please enter a quantity greater than 0.');
      return;
    }
    try {
      setSaving(true);
      await shopService.addInventoryItem({
        productId: pid,
        quantity: qty,
      });
      toast.success(`Added ${qty} ${selectedProduct?.unit || 'units'} of "${selectedProduct?.name || `Product #${pid}`}" to shop inventory.`);
      setAddModalOpen(false);
      await loadInventory();
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to add inventory item.');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'productName',
      label: 'Product',
      sortable: true,
      render: (val, row) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-base flex-shrink-0">
            {row.imagePlaceholder || '📦'}
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-xs sm:text-sm">{val}</p>
            <p className="text-[11px] font-mono text-gray-400">SKU: {row.sku}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      sortable: true,
      render: (val) => <span className="text-gray-600 text-xs">{val}</span>,
    },
    {
      key: 'quantity',
      label: 'Available Stock',
      sortable: true,
      render: (val, row) => (
        <span className={[
          'font-bold text-xs sm:text-sm',
          val === 0 ? 'text-red-600' : val <= row.reorderThreshold ? 'text-orange-600' : 'text-gray-900',
        ].join(' ')}>
          {val} {row.unit}
        </span>
      ),
    },
    {
      key: 'reorderThreshold',
      label: 'Reorder Level',
      sortable: true,
      render: (val, row) => <span className="text-gray-500 text-xs">{val} {row.unit}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (val) => (
        <Badge
          variant={
            val === 'In Stock' ? 'success' :
            val === 'Low Stock' ? 'warning' : 'danger'
          }
          dot
        >
          {val}
        </Badge>
      ),
    },
    {
      key: 'lastUpdated',
      label: 'Last Updated',
      sortable: true,
      render: (val) => <span className="text-gray-400 text-[11px] font-mono">{val}</span>,
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="My Inventory"
        subtitle="Manage product stock levels, set reorder thresholds, and monitor low-stock alerts."
        breadcrumbs={[{ label: 'Shop', href: '/shop/dashboard' }, { label: 'Inventory' }]}
        action={
          <Button
            size="sm"
            variant="primary"
            icon={Plus}
            onClick={handleOpenAddModal}
          >
            Add Inventory Entry
          </Button>
        }
      />

      {loading ? (
        <div className="py-24 flex justify-center">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={filteredData}
          searchPlaceholder="Search by product name or SKU..."
          searchKeys={['productName', 'sku', 'category']}
          pageSize={8}
          filterComponent={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="text-xs px-2.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="text-xs px-2.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="All Statuses">All Statuses</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Out of Stock">Out of Stock</option>
              </select>
            </div>
          }
          actions={(row) => (
            <div className="flex items-center justify-end gap-1.5">
              <button
                onClick={(e) => { e.stopPropagation(); handleViewClick(row); }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-100 transition-colors"
                title="View Details"
              >
                <Eye size={15} />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleEditClick(row); }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-100 transition-colors"
                title="Adjust Stock"
              >
                <Edit2 size={15} />
              </button>
            </div>
          )}
        />
      )}

      {/* View Item Details Modal */}
      {activeItem && (
        <Modal
          isOpen={viewModalOpen}
          onClose={() => setViewModalOpen(false)}
          title={`Inventory Details: ${activeItem.productName}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-gray-400 uppercase">Product SKU</span>
                <p className="font-mono font-bold text-gray-900 text-sm">{activeItem.sku}</p>
              </div>
              <Badge
                variant={
                  activeItem.status === 'In Stock' ? 'success' :
                  activeItem.status === 'Low Stock' ? 'warning' : 'danger'
                }
                dot
              >
                {activeItem.status}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-2.5 border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Current Available</span>
                <span className="text-lg font-bold text-gray-900">{activeItem.quantity} {activeItem.unit}</span>
              </div>
              <div className="p-2.5 border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Reorder Threshold</span>
                <span className="text-lg font-bold text-gray-700">{activeItem.reorderThreshold} {activeItem.unit}</span>
              </div>
              <div className="p-2.5 border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Retail Selling Price</span>
                <span className="text-sm font-semibold text-gray-900">₹{activeItem.unitPrice?.toFixed(2) || '—'} / {activeItem.unit}</span>
              </div>
              <div className="p-2.5 border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Category</span>
                <span className="text-sm font-semibold text-gray-900">{activeItem.category}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setViewModalOpen(false)}>
                Close
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setViewModalOpen(false);
                  handleEditClick(activeItem);
                }}
              >
                Adjust Stock
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit / Adjust Stock Modal */}
      {activeItem && (
        <Modal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          title={`Adjust Inventory: ${activeItem.productName}`}
        >
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <Input
              label={`Current Quantity (${activeItem.unit})`}
              type="number"
              min="0"
              required
              value={editQuantity}
              onChange={(e) => setEditQuantity(e.target.value)}
              hint="Enter the actual verified stock count currently in your shop."
            />
            <Input
              label={`Reorder Threshold Level (${activeItem.unit})`}
              type="number"
              min="1"
              required
              value={editThreshold}
              onChange={(e) => setEditThreshold(e.target.value)}
              hint="Reference reorder level from the product catalog."
            />
            <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setEditModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save Adjustments'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add New Inventory Entry Modal (Catalog-backed PostgreSQL persistence) */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Inventory Stock Entry"
      >
        <form onSubmit={handleAddItem} className="space-y-4">
          <Select
            label="Select Product from Catalog"
            required
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
          >
            <option value="">— Select a catalog product —</option>
            {sortedCatalog.map((prod) => {
              const existingQty = stockedQtyByProductId.get(Number(prod.id));
              const stockNote = existingQty !== undefined
                ? `In shop: ${existingQty} ${prod.unit}`
                : 'Not yet stocked in shop';
              return (
                <option key={prod.id} value={prod.id}>
                  #{prod.id} — {prod.name} ({prod.sku}) · {stockNote}
                </option>
              );
            })}
          </Select>

          {selectedProduct && (
            <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-gray-400 block">SKU Code</span>
                <span className="font-mono font-semibold text-gray-800">{selectedProduct.sku}</span>
              </div>
              <div>
                <span className="text-gray-400 block">Category</span>
                <span className="font-medium text-gray-800">{selectedProduct.category}</span>
              </div>
              <div>
                <span className="text-gray-400 block">Unit / Price</span>
                <span className="font-medium text-gray-800">
                  ₹{Number(selectedProduct.price || 0).toFixed(2)} / {selectedProduct.unit}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Current Shop Stock</span>
                <span className="font-semibold text-blue-700">
                  {stockedQtyByProductId.has(Number(selectedProduct.id))
                    ? `${stockedQtyByProductId.get(Number(selectedProduct.id))} ${selectedProduct.unit}`
                    : `0 ${selectedProduct.unit} (New entry)`}
                </span>
              </div>
            </div>
          )}

          <Input
            label={`Quantity to Add (${selectedProduct?.unit || 'Units'})`}
            type="number"
            min="1"
            required
            value={addQuantity}
            onChange={(e) => setAddQuantity(e.target.value)}
            hint="Adds this quantity to your shop's inventory in PostgreSQL (inserts a new row if not yet stocked)."
          />

          <div className="flex items-start gap-2 p-2.5 bg-blue-50 border border-blue-100 rounded-lg text-[11px] text-blue-800">
            <Info size={14} className="shrink-0 mt-0.5 text-blue-600" />
            <span>
              Global products in the master catalog are created by Warehouse Managers or System Admins. Selecting a catalog product here immediately adds it to your shop inventory.
            </span>
          </div>

          <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="primary" disabled={saving || !selectedProductId}>
              {saving ? 'Adding…' : 'Add to Stock'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
