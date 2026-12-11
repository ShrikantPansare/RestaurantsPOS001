
import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import "./MenuManagement.css";

export default function MenuManagement() {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [availability, setAvailability] = useState("all");

  const [showItemModal, setShowItemModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  const [editingItem, setEditingItem] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);

  const [form, setForm] = useState({
  category_id: "",
  name: "",
  price: "",
  is_available: true,
});

  const [categoryForm, setCategoryForm] = useState({
    name: "",
    sort_order: 0,
  });

  // =========================================
  // FETCH CATEGORIES AND MENU ITEMS
  // =========================================

  async function fetchMenu() {
    setLoading(true);
    setError("");

    try {
      const [categoryResponse, itemResponse] = await Promise.all([
        api.get("/menu/categories"),
        api.get("/menu/items", {
          params: { include_inactive: true },
        }),
      ]);

      setCategories(categoryResponse.data);
      setItems(itemResponse.data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load menu. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMenu();
  }, []);

  // =========================================
  // FILTER MENU ITEMS
  // =========================================

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const category = categories.find(
        (cat) => String(cat.id) === String(item.category_id)
      );

      const searchText = search.toLowerCase();

      const matchesSearch =
            (item.name || "").toLowerCase().includes(searchText);

      const matchesCategory =
        selectedCategory === "all" ||
        String(item.category_id) === String(selectedCategory);

      const matchesAvailability =
        availability === "all" ||
        (availability === "available" && item.is_available) ||
        (availability === "unavailable" && !item.is_available);

      const categoryVisible =
        category &&
        (category.is_active ||
          String(selectedCategory) === String(category.id));

      return (
        matchesSearch &&
        matchesCategory &&
        matchesAvailability &&
        categoryVisible
      );
    });
  }, [items, categories, search, selectedCategory, availability]);

  // =========================================
  // ITEM FORM
  // =========================================

 function openAddItem(categoryId = null) {
  setEditingItem(null);

  const defaultCategory =
    categoryId ||
    (selectedCategory !== "all"
      ? selectedCategory
      : categories.find((c) => c.is_active)?.id || "");

  setForm({
    category_id: defaultCategory,
    name: "",
    price: "",
    is_available: true,
  });

  setShowItemModal(true);
}

  function openEditItem(item) {
  setEditingItem(item);

  setForm({
    category_id: item.category_id,
    name: item.name || "",
    price: item.price,
    is_available: item.is_available,
  });

  setShowItemModal(true);
}

  async function saveItem(e) {
    e.preventDefault();

    if (!form.category_id) {
      alert("Please select a category.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const data = new FormData();

      data.append("category_id", form.category_id);
      data.append("name", form.name.trim());
      data.append("price", form.price);
      data.append("description", "");

      if (editingItem) {
        data.append("is_available", String(form.is_available));

        await api.put(`/menu/items/${editingItem.id}`, data);
      } else {
        await api.post("/menu/items", data);
      }

      setShowItemModal(false);
      await fetchMenu();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to save menu item."
      );
    } finally {
      setSaving(false);
    }
  }

  // =========================================
  // DELETE MENU ITEM
  // =========================================

  async function deleteItem(item) {
    const confirmed = window.confirm(
      `Delete "${item.name}"? Previous bill records will be preserved.`
    );

    if (!confirmed) return;

    try {
      await api.delete(`/menu/items/${item.id}`);
      await fetchMenu();
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Unable to delete menu item."
      );
    }
  }

  // =========================================
  // QUICK AVAILABILITY UPDATE
  // =========================================

  async function toggleAvailability(item) {
    const data = new FormData();
    data.append("is_available", String(!item.is_available));

    try {
      await api.put(`/menu/items/${item.id}`, data);

      setItems((previous) =>
        previous.map((current) =>
          current.id === item.id
            ? {
                ...current,
                is_available: !current.is_available,
              }
            : current
        )
      );
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Unable to update availability."
      );
    }
  }

  // =========================================
  // CATEGORY MANAGEMENT
  // =========================================

  function openAddCategory() {
    setEditingCategory(null);

    setCategoryForm({
      name: "",
      sort_order: categories.length,
    });

    setShowCategoryModal(true);
  }

  function openEditCategory(category) {
    setEditingCategory(category);

    setCategoryForm({
      name: category.name,
      sort_order: category.sort_order ?? 0,
    });

    setShowCategoryModal(true);
  }

  async function saveCategory(e) {
    e.preventDefault();

    setSaving(true);

    try {
      if (editingCategory) {
        await api.put(
          `/menu/categories/${editingCategory.id}`,
          categoryForm
        );
      } else {
        await api.post("/menu/categories", categoryForm);
      }

      setShowCategoryModal(false);
      await fetchMenu();
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Unable to save category."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategory(category) {
    try {
      await api.put(`/menu/categories/${category.id}`, {
        is_active: !category.is_active,
      });

      if (category.is_active) {
        setSelectedCategory("all");
      }

      await fetchMenu();
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Unable to update category."
      );
    }
  }

  async function deleteCategory(category) {
    const confirmed = window.confirm(
      `Delete category "${category.name}"?`
    );

    if (!confirmed) return;

    try {
      await api.delete(`/menu/categories/${category.id}`);

      setSelectedCategory("all");
      await fetchMenu();
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Unable to delete category. It may contain menu items."
      );
    }
  }

  // =========================================
  // COUNTS
  // =========================================

  const activeCategories = categories.filter(
    (category) => category.is_active
  );

  const selectedCategoryData = categories.find(
    (category) =>
      String(category.id) === String(selectedCategory)
  );

  const availableItems = items.filter((item) => {
    const category = categories.find(
      (cat) => String(cat.id) === String(item.category_id)
    );

    return item.is_available && category?.is_active;
  });

  const unavailableItems = items.length - availableItems.length;

  // =========================================
  // LOADING
  // =========================================

  if (loading) {
    return (
      <div className="menu-loading">
        <div className="menu-spinner"></div>
        <p>Loading menu...</p>
      </div>
    );
  }

  // =========================================
  // MAIN UI
  // =========================================

  return (
    <div className="menu-management">

      {/* HEADER */}

      <div className="menu-page-header">
        <div>
          <h2>Menu Management</h2>
          <p>Manage your restaurant menu, categories and prices.</p>
        </div>

        <div className="menu-header-actions">
          <button
            className="menu-secondary-btn"
            onClick={openAddCategory}
          >
            + Add Category
          </button>

          <button
            className="menu-primary-btn"
            onClick={() => openAddItem()}
            disabled={activeCategories.length === 0}
          >
            + Add Menu Item
          </button>
        </div>
      </div>

      {error && (
        <div className="menu-error">
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {/* STATISTICS */}

      <div className="menu-stats">
        <div className="menu-stat-card">
          <div className="menu-stat-icon">🍽️</div>
          <div>
            <span>Total Menu Items</span>
            <h3>{items.length}</h3>
          </div>
        </div>

        <div className="menu-stat-card">
          <div className="menu-stat-icon">📂</div>
          <div>
            <span>Active Categories</span>
            <h3>{activeCategories.length}</h3>
          </div>
        </div>

        <div className="menu-stat-card">
          <div className="menu-stat-icon">✓</div>
          <div>
            <span>Available Items</span>
            <h3>{availableItems.length}</h3>
          </div>
        </div>

        <div className="menu-stat-card">
          <div className="menu-stat-icon">⏸</div>
          <div>
            <span>Unavailable Items</span>
            <h3>{unavailableItems}</h3>
          </div>
        </div>
      </div>

      {/* CATEGORY MANAGEMENT */}

      <div className="menu-category-section">
        <div className="menu-section-title">
          <div>
            <h3>Categories</h3>
            <p>Organize your food and beverage items.</p>
          </div>
        </div>

        <div className="menu-category-list">
          <button
            className={`menu-category-chip ${
              selectedCategory === "all" ? "active" : ""
            }`}
            onClick={() => setSelectedCategory("all")}
          >
            All Items
            <span>{items.length}</span>
          </button>

          {categories.map((category) => (
            <button
              key={category.id}
              className={`menu-category-chip ${
                String(selectedCategory) === String(category.id)
                  ? "active"
                  : ""
              }`}
              onClick={() =>
                setSelectedCategory(String(category.id))
              }
            >
              {category.name}

              <span>
                {
                  items.filter(
                    (item) =>
                      String(item.category_id) === String(category.id)
                  ).length
                }
              </span>

              <small
                className={`category-status ${
                  category.is_active
                    ? "active-status"
                    : "inactive-status"
                }`}
              >
                {category.is_active ? "Active" : "Inactive"}
              </small>
            </button>
          ))}
        </div>

        {/* SELECTED CATEGORY ACTIONS */}

        {selectedCategoryData && (
          <div className="menu-selected-category-actions">
            <div>
              <strong>{selectedCategoryData.name}</strong>

              <span
                className={`category-status ${
                  selectedCategoryData.is_active
                    ? "active-status"
                    : "inactive-status"
                }`}
              >
                {selectedCategoryData.is_active
                  ? "Active"
                  : "Inactive"}
              </span>
            </div>

            <div className="category-action-buttons">
              <button
                onClick={() =>
                  openEditCategory(selectedCategoryData)
                }
              >
                ✎ Edit
              </button>

              <button
                onClick={() =>
                  toggleCategory(selectedCategoryData)
                }
              >
                {selectedCategoryData.is_active
                  ? "⏸ Deactivate"
                  : "▶ Activate"}
              </button>

              <button
                className="menu-delete-text"
                onClick={() =>
                  deleteCategory(selectedCategoryData)
                }
              >
                🗑 Delete
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MENU ITEMS */}

      <div className="menu-items-section">
        <div className="menu-items-toolbar">
          <div>
            <h3>Menu Items</h3>
            <p>{filteredItems.length} items found</p>
          </div>

          <div className="menu-filters">
            <input
              type="text"
              placeholder="Search menu items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
            >
              <option value="all">All Availability</option>
              <option value="available">Available</option>
              <option value="unavailable">Unavailable</option>
            </select>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="menu-empty">
            <div>🍽️</div>
            <h3>No menu items found</h3>
            <p>Add your first menu item or change your filters.</p>

            <button
              className="menu-primary-btn"
              onClick={() => openAddItem()}
              disabled={activeCategories.length === 0}
            >
              + Add Menu Item
            </button>
          </div>
        ) : (
          <div className="menu-item-grid">
  {filteredItems.map((item) => {
    const category = categories.find(
      (cat) =>
        String(cat.id) === String(item.category_id)
    );

    return (
      <div className="menu-item-card" key={item.id}>

        {/* AVAILABILITY - TOP RIGHT */}

        <span
          className={`menu-item-status ${
            item.is_available
              ? "available"
              : "unavailable"
          }`}
        >
          {item.is_available ? "Available" : "Unavailable"}
        </span>

        {/* ITEM DETAILS */}

        <div className="menu-item-details">

          <div className="menu-item-category">
            {category?.name || "Uncategorized"}
          </div>

          <h3>{item.name}</h3>

          {/* PRICE AND ACTIONS */}

          <div className="menu-item-bottom">

            <strong>
              ₹{Number(item.price).toFixed(2)}
            </strong>

            <div className="menu-item-actions">

              <button
                title="Edit item"
                onClick={() => openEditItem(item)}
              >
                ✎
              </button>

              <button
                title={
                  item.is_available
                    ? "Mark unavailable"
                    : "Mark available"
                }
                onClick={() => toggleAvailability(item)}
              >
                {item.is_available ? "⏸" : "▶"}
              </button>

              <button
                title="Delete item"
                className="delete"
                onClick={() => deleteItem(item)}
              >
                🗑
              </button>

            </div>
          </div>

        </div>
      </div>
    );
  })}
</div>
        )}
      </div>

      {/* ADD / EDIT MENU ITEM MODAL */}

      {showItemModal && (
        <div
          className="menu-modal-overlay"
          onClick={() => setShowItemModal(false)}
        >
          <div
            className="menu-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="menu-modal-header">
              <div>
                <h3>
                  {editingItem ? "Edit Menu Item" : "Add Menu Item"}
                </h3>
                <p>Enter the menu item details below.</p>
              </div>

              <button onClick={() => setShowItemModal(false)}>
                ×
              </button>
            </div>

            <form onSubmit={saveItem}>
              <label>Item Name *</label>

              <input
                type="text"
                value={form.name}
                onChange={(e) =>
                  setForm({ ...form, name: e.target.value })
                }
                placeholder="Enter food item name"
                maxLength={150}
                required
              />

              <div className="menu-form-row">
                <div>
                  <label>Category *</label>

                  <select
                    value={form.category_id}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category_id: e.target.value,
                      })
                    }
                    required
                  >
                    <option value="">Select category</option>

                    {activeCategories.map((category) => (
                      <option
                        key={category.id}
                        value={category.id}
                      >
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label>Price (₹) *</label>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) =>
                      setForm({ ...form, price: e.target.value })
                    }
                    placeholder="0.00"
                    required
                  />
                </div>
              </div>

             

              {editingItem && (
                <label className="menu-checkbox">
                  <input
                    type="checkbox"
                    checked={form.is_available}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        is_available: e.target.checked,
                      })
                    }
                  />
                  Item is available for ordering
                </label>
              )}

              <div className="menu-modal-actions">
                <button
                  type="button"
                  className="menu-cancel-btn"
                  onClick={() => setShowItemModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="menu-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingItem
                    ? "Update Item"
                    : "Save Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CATEGORY MODAL */}

      {showCategoryModal && (
        <div
          className="menu-modal-overlay"
          onClick={() => setShowCategoryModal(false)}
        >
          <div
            className="menu-modal menu-category-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="menu-modal-header">
              <div>
                <h3>
                  {editingCategory ? "Edit Category" : "Add Category"}
                </h3>
                <p>Manage your menu categories.</p>
              </div>

              <button onClick={() => setShowCategoryModal(false)}>
                ×
              </button>
            </div>

            <form onSubmit={saveCategory}>
              <label>Category Name *</label>

              <input
                type="text"
                value={categoryForm.name}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    name: e.target.value,
                  })
                }
                placeholder="e.g. Pizza, Burger, Beverages"
                maxLength={100}
                required
              />

              <label>Display Order</label>

              <input
                type="number"
                value={categoryForm.sort_order}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    sort_order: Number(e.target.value),
                  })
                }
              />

              <div className="menu-modal-actions">
                <button
                  type="button"
                  className="menu-cancel-btn"
                  onClick={() => setShowCategoryModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="menu-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingCategory
                    ? "Update Category"
                    : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
