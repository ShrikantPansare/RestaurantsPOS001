
import { useEffect, useState } from "react";
import {
  Package,
  Boxes,
  AlertTriangle,
  IndianRupee,
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  RefreshCw,
  ArrowDownToLine,
  ArrowUpFromLine,
} from "lucide-react";

import api from "../services/api";
import "./Inventory.css";

const units = [
  "kg",
  "gram",
  "litre",
  "ml",
  "piece",
  "packet",
  "box",
  "bottle",
  "dozen",
];

const emptyForm = {
  name: "",
  category: "",
  quantity: "",
  unit: "kg",
  min_stock: 5,
  purchase_price: "",
  supplier: "",
  description: "",
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function Inventory() {
  const [items, setItems] = useState([]);

  const [summary, setSummary] = useState({
    total_items: 0,
    low_stock_items: 0,
    in_stock_items: 0,
    total_inventory_value: 0,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [showStockModal, setShowStockModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [stockType, setStockType] = useState("in");
  const [stockQuantity, setStockQuantity] = useState("");

  const [categories, setCategories] = useState([]);
  const [categoryName, setCategoryName] = useState("");
  const [editingCategory, setEditingCategory] = useState(null);
  const [categorySaving, setCategorySaving] = useState(false);

  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [error, setError] = useState("");

  // FETCH INVENTORY
  const fetchInventory = async () => {
    try {
      setLoading(true);
      setError("");

      const params = {};

      if (categoryFilter) params.category = categoryFilter;
      if (statusFilter) params.status = statusFilter;

      const [itemsRes, summaryRes] = await Promise.all([
        api.get("/inventory/", { params }),
        api.get("/inventory/summary"),
      ]);

      setItems(
        Array.isArray(itemsRes.data) ? itemsRes.data : []
      );

      setSummary(summaryRes.data || {
        total_items: 0,
        low_stock_items: 0,
        in_stock_items: 0,
        total_inventory_value: 0,
      });

    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to load inventory."
      );
    } finally {
      setLoading(false);
    }
  };

  // FETCH CATEGORIES
  const fetchCategories = async () => {
    try {
      const response = await api.get("/inventory/categories");

      setCategories(
        Array.isArray(response.data) ? response.data : []
      );
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to load categories."
      );
    }
  };

  useEffect(() => {
    fetchInventory();
    fetchCategories();
  }, [categoryFilter, statusFilter]);

  // CATEGORY MODAL
  const openCategoryModal = () => {
    setCategoryName("");
    setEditingCategory(null);
    setShowCategoryModal(true);
  };

  // ADD / UPDATE CATEGORY
  const handleCategorySubmit = async (e) => {
    e.preventDefault();

    const name = categoryName.trim();

    if (!name) return;

    try {
      setCategorySaving(true);
      setError("");

      if (editingCategory) {
        await api.put(
          `/inventory/categories/${editingCategory.id}`,
          { name }
        );

        if (categoryFilter === editingCategory.name) {
          setCategoryFilter(name);
        }
      } else {
        await api.post("/inventory/categories", { name });
      }

      setCategoryName("");
      setEditingCategory(null);

      await fetchCategories();
      await fetchInventory();

    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to save category."
      );
    } finally {
      setCategorySaving(false);
    }
  };

  // DELETE CATEGORY
  const handleDeleteCategory = async (category) => {
    if (!window.confirm(`Delete category "${category.name}"?`)) {
      return;
    }

    try {
      setError("");

      await api.delete(
        `/inventory/categories/${category.id}`
      );

      if (categoryFilter === category.name) {
        setCategoryFilter("");
      }

      await fetchCategories();
      await fetchInventory();

    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to delete category."
      );
    }
  };

  // ADD INVENTORY ITEM
  const openAddModal = () => {
    setEditingId(null);

    setForm({
      ...emptyForm,
      category: categories[0]?.name || "",
    });

    setShowModal(true);
  };

  // EDIT INVENTORY ITEM
  const openEditModal = (item) => {
    setEditingId(item.id);

    setForm({
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      min_stock: item.min_stock,
      purchase_price: item.purchase_price,
      supplier: item.supplier || "",
      description: item.description || "",
    });

    setShowModal(true);
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  // SAVE INVENTORY ITEM
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !form.name.trim() ||
      !form.category ||
      Number(form.quantity) < 0
    ) {
      setError("Please enter valid inventory details.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        ...form,
        name: form.name.trim(),
        quantity: Number(form.quantity),
        min_stock: Number(form.min_stock),
        purchase_price: Number(form.purchase_price || 0),
      };

      if (editingId) {
        await api.put(`/inventory/${editingId}`, payload);
      } else {
        await api.post("/inventory/", payload);
      }

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      await fetchInventory();

    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to save inventory item."
      );
    } finally {
      setSaving(false);
    }
  };

  // DELETE ITEM
  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this item?")) {
      return;
    }

    try {
      setError("");
      await api.delete(`/inventory/${id}`);
      await fetchInventory();

    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to delete inventory item."
      );
    }
  };

  // STOCK IN / STOCK OUT
  const openStockModal = (item, type) => {
    setSelectedItem(item);
    setStockType(type);
    setStockQuantity("");
    setShowStockModal(true);
  };

  const handleStockUpdate = async (e) => {
    e.preventDefault();

    const quantity = Number(stockQuantity);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError("Enter a valid stock quantity.");
      return;
    }

    if (stockType === "out" && quantity > selectedItem.quantity) {
      setError("Insufficient stock available.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const endpoint =
        stockType === "in" ? "stock-in" : "stock-out";

      await api.post(
        `/inventory/${selectedItem.id}/${endpoint}`,
        { quantity }
      );

      setShowStockModal(false);
      setSelectedItem(null);
      setStockQuantity("");

      await fetchInventory();

    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to update stock."
      );
    } finally {
      setSaving(false);
    }
  };

  // SEARCH FILTER
  const filteredItems = items.filter((item) =>
    `${item.name} ${item.category} ${item.supplier || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="inventory-page">

      {/* HEADER */}
      <div className="inventory-header">
        <div>
          <h2>Inventory</h2>
          <p>Manage restaurant stock and supplies.</p>
        </div>

        <button className="inventory-add-btn" onClick={openAddModal}>
          <Plus size={18} />
          Add Item
        </button>
      </div>

      {/* SUMMARY CARDS */}
      <div className="inventory-summary-grid">

        <div className="inventory-summary-card">
          <div className="inventory-card-icon green">
            <Package size={22} />
          </div>
          <div>
            <p>Total Items</p>
            <h3>{summary.total_items}</h3>
            <span>Inventory products</span>
          </div>
        </div>

        <div className="inventory-summary-card">
          <div className="inventory-card-icon blue">
            <Boxes size={22} />
          </div>
          <div>
            <p>In Stock</p>
            <h3>{summary.in_stock_items}</h3>
            <span>Above minimum stock</span>
          </div>
        </div>

        <div className="inventory-summary-card">
          <div className="inventory-card-icon orange">
            <AlertTriangle size={22} />
          </div>
          <div>
            <p>Low Stock</p>
            <h3>{summary.low_stock_items}</h3>
            <span>Requires attention</span>
          </div>
        </div>

        <div className="inventory-summary-card">
          <div className="inventory-card-icon purple">
            <IndianRupee size={22} />
          </div>
          <div>
            <p>Inventory Value</p>
            <h3>₹{money(summary.total_inventory_value)}</h3>
            <span>Current stock value</span>
          </div>
        </div>

      </div>

      {/* LOW STOCK ALERT */}
      {summary.low_stock_items > 0 && (
        <div className="inventory-low-alert">
          <AlertTriangle size={19} />

          <div>
            <strong>Low Stock Alert</strong>
            <p>
              {summary.low_stock_items} item(s) have reached their
              minimum stock level. Please restock them.
            </p>
          </div>

          <button onClick={() => setStatusFilter("low")}>
            View Items
          </button>
        </div>
      )}

      {/* INVENTORY CATEGORIES */}
      <div className="inventory-categories-panel">

        <div className="inventory-categories-heading">
          <div>
            <h3>Categories</h3>
            <p>Organize your inventory items.</p>
          </div>

          <button
            className="inventory-category-add-btn"
            onClick={openCategoryModal}
          >
            <Plus size={16} />
            Add Category
          </button>
        </div>

        <div className="inventory-category-pills">

          <button
            className={`inventory-category-pill ${
              !categoryFilter ? "selected" : ""
            }`}
            onClick={() => setCategoryFilter("")}
          >
            All Items
            <span>{items.length}</span>
          </button>

          {categories.map((category) => (
            <button
              key={category.id}
              className={`inventory-category-pill ${
                categoryFilter === category.name ? "selected" : ""
              }`}
              onClick={() => setCategoryFilter(category.name)}
            >
              {category.name}
              <span>{category.item_count}</span>
            </button>
          ))}

        </div>

        {categoryFilter && (
          <div className="inventory-selected-category">

            <div>
              <strong>{categoryFilter}</strong>
              <span>
                {categories.find(
                  (cat) => cat.name === categoryFilter
                )?.item_count || 0} items
              </span>
            </div>

            <div className="inventory-category-actions">

              <button
                onClick={() => {
                  const selected = categories.find(
                    (cat) => cat.name === categoryFilter
                  );

                  if (selected) {
                    setEditingCategory(selected);
                    setCategoryName(selected.name);
                    setShowCategoryModal(true);
                  }
                }}
              >
                <Pencil size={14} />
                Edit
              </button>

              <button
                className="delete"
                onClick={() => {
                  const selected = categories.find(
                    (cat) => cat.name === categoryFilter
                  );

                  if (selected) handleDeleteCategory(selected);
                }}
              >
                <Trash2 size={14} />
                Delete
              </button>

            </div>
          </div>
        )}

      </div>

      {/* INVENTORY TABLE */}
      <div className="inventory-table-panel">

        <div className="inventory-table-heading">
          <div>
            <h3>Inventory Items</h3>
            <p>View and manage your restaurant stock.</p>
          </div>

          <button
            className="inventory-refresh-btn"
            onClick={fetchInventory}
            title="Refresh"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        {/* FILTERS */}
        <div className="inventory-filters">

          <div className="inventory-search">
            <Search size={17} />

            <input
              placeholder="Search inventory..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>

            {categories.map((category) => (
              <option key={category.id} value={category.name}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Stock</option>
            <option value="available">In Stock</option>
            <option value="low">Low Stock</option>
          </select>

          <button
            className="inventory-clear-btn"
            onClick={() => {
              setSearch("");
              setCategoryFilter("");
              setStatusFilter("");
            }}
          >
            Clear Filters
          </button>

        </div>

        {error && (
          <div className="inventory-error">{error}</div>
        )}

        {/* TABLE */}
        <div className="inventory-table-wrapper">
          <table className="inventory-table">

            <thead>
              <tr>
                <th>Item Name</th>
                <th>Category</th>
                <th>Available Stock</th>
                <th>Min. Stock</th>
                <th>Purchase Price</th>
                <th>Total Value</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="inventory-empty">
                    Loading inventory...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan="8" className="inventory-empty">
                    No inventory items found.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id}>

                    <td>
                      <strong>{item.name}</strong>
                      {item.supplier && (
                        <small>{item.supplier}</small>
                      )}
                    </td>

                    <td>{item.category}</td>

                    <td className="inventory-quantity">
                      {item.quantity} {item.unit}
                    </td>

                    <td>
                      {item.min_stock} {item.unit}
                    </td>

                    <td>₹{money(item.purchase_price)}</td>

                    <td className="inventory-value">
                      ₹{money(item.total_value)}
                    </td>

                    <td>
                      <span
                        className={`inventory-status ${
                          item.stock_status === "Low Stock"
                            ? "low"
                            : "available"
                        }`}
                      >
                        {item.stock_status}
                      </span>
                    </td>

                    <td>
                      <div className="inventory-actions">

                        <button
                          className="stock-in"
                          title="Stock In"
                          onClick={() => openStockModal(item, "in")}
                        >
                          <ArrowDownToLine size={15} />
                        </button>

                        <button
                          className="stock-out"
                          title="Stock Out"
                          onClick={() => openStockModal(item, "out")}
                        >
                          <ArrowUpFromLine size={15} />
                        </button>

                        <button
                          title="Edit"
                          onClick={() => openEditModal(item)}
                        >
                          <Pencil size={15} />
                        </button>

                        <button
                          className="delete"
                          title="Delete"
                          onClick={() => handleDelete(item.id)}
                        >
                          <Trash2 size={15} />
                        </button>

                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>

          </table>
        </div>
      </div>

      {/* CATEGORY MANAGEMENT MODAL */}
      {showCategoryModal && (
        <div
          className="inventory-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setShowCategoryModal(false);
              setEditingCategory(null);
              setCategoryName("");
            }
          }}
        >
          <div className="inventory-modal inventory-category-modal">

            <div className="inventory-modal-header">
              <div>
                <h3>Manage Categories</h3>
                <p>Add or edit your inventory categories.</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowCategoryModal(false);
                  setEditingCategory(null);
                  setCategoryName("");
                }}
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleCategorySubmit}>

              <div className="inventory-category-form">

                <div className="inventory-form-group">
                  <label>Category *</label>

                  <input
                    type="text"
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    placeholder="Enter category name"
                    required
                  />
                </div>

                <div className="inventory-modal-footer">

                  {editingCategory && (
                    <button
                      type="button"
                      className="inventory-cancel-btn"
                      onClick={() => {
                        setEditingCategory(null);
                        setCategoryName("");
                      }}
                    >
                      Cancel Edit
                    </button>
                  )}

                  <button
                    type="submit"
                    className="inventory-save-btn"
                    disabled={categorySaving || !categoryName.trim()}
                  >
                    {categorySaving
                      ? "Saving..."
                      : editingCategory
                      ? "Update Category"
                      : "Add Category"}
                  </button>

                </div>
              </div>
            </form>

            <div className="inventory-category-modal-list">

              <h4>Existing Categories ({categories.length})</h4>

              {categories.length === 0 ? (
                <p>No categories added yet.</p>
              ) : (
                categories.map((category) => (
                  <div
                    className="inventory-category-modal-row"
                    key={category.id}
                  >
                    <div>
                      <strong>{category.name}</strong>
                      <span>{category.item_count} items</span>
                    </div>

                    <div className="inventory-category-actions">

                      <button
                        type="button"
                        title="Edit"
                        onClick={() => {
                          setEditingCategory(category);
                          setCategoryName(category.name);
                        }}
                      >
                        <Pencil size={15} />
                      </button>

                      <button
                        type="button"
                        className="delete"
                        title="Delete"
                        onClick={() => handleDeleteCategory(category)}
                      >
                        <Trash2 size={15} />
                      </button>

                    </div>
                  </div>
                ))
              )}

            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT ITEM MODAL */}
      {showModal && (
        <div
          className="inventory-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setShowModal(false);
            }
          }}
        >
          <div className="inventory-modal">

            <div className="inventory-modal-header">
              <div>
                <h3>
                  {editingId ? "Edit Item" : "Add Inventory Item"}
                </h3>
                <p>Enter inventory information.</p>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>

              <div className="inventory-form-grid">

                <div className="inventory-form-group full">
                  <label>Item Name *</label>

                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Enter item name"
                    required
                  />
                </div>

                <div className="inventory-form-group">
                  <label>Category *</label>

                  <select
                    name="category"
                    value={form.category}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select Category</option>

                    {categories.map((category) => (
                      <option key={category.id} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="inventory-form-group">
                  <label>Quantity *</label>

                  <input
                    type="number"
                    name="quantity"
                    min="0"
                    step="0.01"
                    value={form.quantity}
                    onChange={handleChange}
                    placeholder="Enter quantity"
                    required
                  />
                </div>

                <div className="inventory-form-group">
                  <label>Unit *</label>

                  <select
                    name="unit"
                    value={form.unit}
                    onChange={handleChange}
                  >
                    {units.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="inventory-form-group">
                  <label>Minimum Stock *</label>

                  <input
                    type="number"
                    name="min_stock"
                    min="0"
                    step="0.01"
                    value={form.min_stock}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="inventory-form-group">
                  <label>Purchase Price (₹) *</label>

                  <input
                    type="number"
                    name="purchase_price"
                    min="0"
                    step="0.01"
                    value={form.purchase_price}
                    onChange={handleChange}
                    placeholder="Enter purchase price"
                    required
                  />
                </div>

                <div className="inventory-form-group">
                  <label>Supplier</label>

                  <input
                    name="supplier"
                    value={form.supplier}
                    onChange={handleChange}
                    placeholder="Supplier name"
                  />
                </div>

                <div className="inventory-form-group full">
                  <label>Description</label>

                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    placeholder="Additional details..."
                    rows="3"
                  />
                </div>

              </div>

              <div className="inventory-modal-footer">

                <button
                  type="button"
                  className="inventory-cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="inventory-save-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Item"
                    : "Save Item"}
                </button>

              </div>
            </form>
          </div>
        </div>
      )}

      {/* STOCK IN / STOCK OUT MODAL */}
      {showStockModal && selectedItem && (
        <div
          className="inventory-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setShowStockModal(false);
            }
          }}
        >
          <div className="inventory-stock-modal">

            <div className="inventory-modal-header">
              <div>
                <h3>
                  {stockType === "in" ? "Stock In" : "Stock Out"}
                </h3>
                <p>{selectedItem.name}</p>
              </div>

              <button
                type="button"
                onClick={() => setShowStockModal(false)}
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleStockUpdate}>

              <div className="inventory-stock-body">

                <div className="inventory-current-stock">
                  <span>Current Stock</span>

                  <strong>
                    {selectedItem.quantity} {selectedItem.unit}
                  </strong>
                </div>

                <label>Quantity ({selectedItem.unit}) *</label>

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  placeholder="Enter quantity"
                  required
                />

                {stockType === "out" &&
                  Number(stockQuantity) > selectedItem.quantity && (
                    <p className="inventory-stock-warning">
                      Quantity exceeds available stock.
                    </p>
                  )}

              </div>

              <div className="inventory-modal-footer">

                <button
                  type="button"
                  className="inventory-cancel-btn"
                  onClick={() => setShowStockModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="inventory-save-btn"
                  disabled={
                    saving ||
                    !stockQuantity ||
                    Number(stockQuantity) <= 0 ||
                    (stockType === "out" &&
                      Number(stockQuantity) > selectedItem.quantity)
                  }
                >
                  {saving
                    ? "Processing..."
                    : stockType === "in"
                    ? "Add Stock"
                    : "Remove Stock"}
                </button>

              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
