import { useState, useEffect } from 'react';
import { Plus, Edit3, Eye, Package, DollarSign, Tag, Layers, PackagePlus } from 'lucide-react';
import { shopService } from '../../services/shopService';
import { productCategories } from '../../data/mockProducts';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/common/DataTable';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export default function ShopProducts() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('All Categories');

  // RBAC: Central catalogue modifications are restricted to ADMIN and WAREHOUSE_MANAGER
  const canManageCatalog = user?.backendRole === 'ADMIN' || user?.backendRole === 'WAREHOUSE_MANAGER';

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState(null);
  const [stockProduct, setStockProduct] = useState(null);
  const [stockQuantity, setStockQuantity] = useState('25');
  const [stocking, setStocking] = useState(false);

  // Form
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: 'Grains & Cereals',
    unit: 'kg',
    unitPrice: '',
    costPrice: '',
    minThreshold: '50',
    description: '',
    storageTemp: 'Dry ambient',
  });

  const loadProducts = async () => {
    try {
      setLoading(true);
      const data = await shopService.getProducts();
      setProducts(data);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const filteredProducts = products.filter((p) => {
    return selectedCategory === 'All Categories' || p.category === selectedCategory;
  });

  const handleOpenAdd = () => {
    setForm({
      name: '',
      sku: `SKU-${Math.floor(100 + Math.random() * 900)}`,
      category: 'Grains & Cereals',
      unit: 'kg',
      unitPrice: '',
      costPrice: '',
      minThreshold: '50',
      description: '',
      storageTemp: 'Dry ambient',
    });
    setAddModalOpen(true);
  };

  const handleOpenEdit = (p) => {
    setActiveProduct(p);
    setForm({
      name: p.name,
      sku: p.sku,
      category: p.category,
      unit: p.unit,
      unitPrice: String(p.unitPrice || ''),
      costPrice: String(p.costPrice || ''),
      minThreshold: String(p.minThreshold || 50),
      description: p.description || '',
      storageTemp: p.storageTemp || 'Dry ambient',
    });
    setEditModalOpen(true);
  };

  const handleOpenStock = (p) => {
    setStockProduct(p);
    setStockQuantity('25');
    setStockModalOpen(true);
  };

  const handleSaveStock = async (e) => {
    e.preventDefault();
    if (!stockProduct) return;
    const qty = Number(stockQuantity);
    if (!qty || qty <= 0) {
      toast.error('Please enter a valid stock quantity.');
      return;
    }
    try {
      setStocking(true);
      await shopService.stockCatalogProduct(stockProduct.id, qty);
      toast.success(`Successfully stocked ${qty} ${stockProduct.unit || 'units'} of "${stockProduct.name}" in your shop.`);
      setStockModalOpen(false);
      setStockProduct(null);
    } catch (err) {
      toast.error(err.detail || err.message || 'Failed to stock product in shop.');
    } finally {
      setStocking(false);
    }
  };

  const handleSaveAdd = async (e) => {
    e.preventDefault();
    try {
      if (canManageCatalog) {
        await shopService.addProduct(form);
        toast.success(`Product "${form.name}" created in central catalogue.`);
      } else {
        await shopService.requestProductAddition(form);
        toast.success(`Product request for "${form.name}" submitted to warehouse management.`);
      }
      setAddModalOpen(false);
      loadProducts();
    } catch (err) {
      toast.error(err.detail || err.message || (canManageCatalog ? 'Failed to create product.' : 'Failed to submit product request.'));
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!activeProduct) return;
    try {
      await shopService.updateProduct(activeProduct.id, form);
      toast.success(`Product "${form.name}" updated successfully.`);
      setEditModalOpen(false);
      loadProducts();
    } catch (err) {
      toast.error(err.detail || err.message || 'Failed to update product.');
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Product Name',
      sortable: true,
      render: (val, row) => (
        <div>
          <p className="font-semibold text-gray-900 text-xs sm:text-sm">{val}</p>
          <p className="text-[11px] font-mono text-gray-400">SKU: {row.sku}</p>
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
      key: 'unit',
      label: 'Unit of Measure',
      sortable: true,
      render: (val) => <span className="text-gray-700 text-xs font-mono">{val}</span>,
    },
    {
      key: 'unitPrice',
      label: 'Retail Price (₹)',
      sortable: true,
      render: (val, row) => (
        <span className="font-bold text-gray-900 text-xs sm:text-sm">
          ₹{val?.toFixed(2)} <span className="text-[10px] text-gray-400 font-normal">/{row.unit}</span>
        </span>
      ),
    },
    {
      key: 'costPrice',
      label: 'Wholesale Cost (₹)',
      sortable: true,
      render: (val, row) => (
        <span className="text-gray-600 text-xs">
          ₹{val?.toFixed(2)} <span className="text-[10px] text-gray-400">/{row.unit}</span>
        </span>
      ),
    },
    {
      key: 'storageTemp',
      label: 'Storage Protocol',
      sortable: false,
      render: (val) => <span className="text-gray-500 text-[11px]">{val || 'Ambient'}</span>,
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Product Catalogue"
        subtitle={
          canManageCatalog
            ? "Manage master grocery items, categories, retail pricing, and units of measurement."
            : "Browse the central grocery catalogue, stock items in your shop, or request new products."
        }
        breadcrumbs={[{ label: 'Shop', href: '/shop/dashboard' }, { label: 'Products' }]}
        action={
          <Button
            size="sm"
            variant="primary"
            icon={canManageCatalog ? Plus : PackagePlus}
            onClick={handleOpenAdd}
          >
            {canManageCatalog ? 'Add New Product' : 'Request New Product'}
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
          data={filteredProducts}
          searchPlaceholder="Search product by name or SKU..."
          searchKeys={['name', 'sku', 'category']}
          pageSize={8}
          filterComponent={
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs px-2.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {productCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          }
          actions={(row) => (
            <div className="flex items-center justify-end gap-1.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveProduct(row);
                  setViewModalOpen(true);
                }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-100 transition-colors"
                title="View Product Details"
              >
                <Eye size={15} />
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenStock(row);
                }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                title="Stock in My Shop Inventory"
              >
                <PackagePlus size={15} />
              </button>

              {canManageCatalog && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenEdit(row);
                  }}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-100 transition-colors"
                  title="Edit Master Product"
                >
                  <Edit3 size={15} />
                </button>
              )}
            </div>
          )}
        />
      )}

      {/* Stock Product in Shop Inventory Modal */}
      {stockProduct && (
        <Modal
          isOpen={stockModalOpen}
          onClose={() => { setStockModalOpen(false); setStockProduct(null); }}
          title={`Stock in Shop: ${stockProduct.name}`}
          size="md"
        >
          <form onSubmit={handleSaveStock} className="space-y-4 text-xs">
            <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-blue-800">
              <p className="font-semibold text-sm">{stockProduct.name}</p>
              <p className="text-xs text-blue-600 font-mono mt-0.5">SKU: {stockProduct.sku} · Category: {stockProduct.category}</p>
              <p className="text-xs text-blue-600 mt-1">Retail Selling Price: ₹{stockProduct.unitPrice?.toFixed(2)} / {stockProduct.unit}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Initial Stock Quantity to Add ({stockProduct.unit || 'units'})
              </label>
              <Input
                type="number"
                min="1"
                step="1"
                required
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                placeholder="Enter quantity to add to shop inventory"
              />
              <p className="text-gray-500 text-[11px] mt-1">
                This will create or increment the stock level for this item in your shop's inventory.
              </p>
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => { setStockModalOpen(false); setStockProduct(null); }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                icon={PackagePlus}
                loading={stocking}
              >
                Stock in My Shop
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* View Product Details Modal */}
      {activeProduct && (
        <Modal
          isOpen={viewModalOpen}
          onClose={() => setViewModalOpen(false)}
          title={`Product: ${activeProduct.name}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-gray-400 uppercase">Master SKU</span>
                <p className="font-mono font-bold text-gray-900 text-sm">{activeProduct.sku}</p>
              </div>
              <Badge variant="info">{activeProduct.category}</Badge>
            </div>

            <p className="text-gray-600 leading-relaxed">
              {activeProduct.description || 'No description provided.'}
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-2.5 bg-white border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Retail Selling Price</span>
                <span className="text-base font-bold text-gray-900">₹{activeProduct.unitPrice?.toFixed(2)}</span>
              </div>
              <div className="p-2.5 bg-white border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Wholesale Cost</span>
                <span className="text-base font-bold text-gray-700">₹{activeProduct.costPrice?.toFixed(2)}</span>
              </div>
              <div className="p-2.5 bg-white border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Unit of Measure</span>
                <span className="text-xs font-semibold text-gray-800">{activeProduct.unit}</span>
              </div>
              <div className="p-2.5 bg-white border border-gray-100 rounded-lg">
                <span className="text-gray-400 block text-[11px]">Storage Specification</span>
                <span className="text-xs font-semibold text-gray-800">{activeProduct.storageTemp}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setViewModalOpen(false)}>
                Close
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={PackagePlus}
                onClick={() => {
                  const p = activeProduct;
                  setViewModalOpen(false);
                  handleOpenStock(p);
                }}
              >
                Stock in My Shop
              </Button>
              {canManageCatalog && (
                <Button
                  size="sm"
                  variant="outline"
                  icon={Edit3}
                  onClick={() => {
                    setViewModalOpen(false);
                    handleOpenEdit(activeProduct);
                  }}
                >
                  Edit Master
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Add / Request / Edit Product Modal */}
      {(addModalOpen || editModalOpen) && (
        <Modal
          isOpen={addModalOpen || editModalOpen}
          onClose={() => { setAddModalOpen(false); setEditModalOpen(false); }}
          title={
            canManageCatalog
              ? (addModalOpen ? 'Add New Product to Catalogue' : `Edit Product: ${form.name}`)
              : 'Request Product Addition to Catalogue'
          }
          size="lg"
        >
          <form onSubmit={addModalOpen ? handleSaveAdd : handleSaveEdit} className="space-y-4">
            {!canManageCatalog && addModalOpen && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs">
                <p className="font-semibold">Central Master Catalogue Notice</p>
                <p className="mt-0.5">
                  Products in the master catalogue are centrally managed by Warehouse Managers and Administrators.
                  Submitting this request will forward your product request to the warehouse team for addition.
                </p>
              </div>
            )}

            <Input
              label="Product Full Name"
              placeholder="e.g. Sona Masoori Raw Rice"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="SKU Code"
                placeholder="e.g. RICE-SM-025"
                required={canManageCatalog}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
              />
              <Select
                label="Category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {productCategories.filter((c) => c !== 'All Categories').map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Unit of Measure"
                placeholder="kg, litre, pack"
                required
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
              <Input
                label="Retail Price (₹)"
                type="number"
                step="0.01"
                min="0"
                required
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              />
              <Input
                label="Wholesale Cost (₹)"
                type="number"
                step="0.01"
                min="0"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Min Safety Stock Threshold"
                type="number"
                min="1"
                value={form.minThreshold}
                onChange={(e) => setForm({ ...form, minThreshold: e.target.value })}
              />
              <Input
                label="Storage Requirement"
                placeholder="e.g. Cool dry place, Dry ambient"
                value={form.storageTemp}
                onChange={(e) => setForm({ ...form, storageTemp: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {canManageCatalog ? "Description / Notes" : "Justification / Request Notes"}
              </label>
              <textarea
                rows={3}
                className="w-full text-xs sm:text-sm p-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder={
                  canManageCatalog
                    ? "Product origin, packaging details, brand specifications..."
                    : "Explain why this item is requested, expected monthly demand, preferred supplier..."
                }
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => { setAddModalOpen(false); setEditModalOpen(false); }}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary">
                {canManageCatalog
                  ? (addModalOpen ? 'Create Product' : 'Save Changes')
                  : 'Submit Product Request'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
