
import { useEffect, useState } from "react";
import {
  Wallet,
  TrendingDown,
  CalendarDays,
  Receipt,
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  Filter,
  IndianRupee,
  RefreshCw,
} from "lucide-react";

import api from "../services/api";
import "./Expenses.css";

const categories = [
  "Grocery",
  "Electricity",
  "Salary",
  "Rent",
  "Maintenance",
  "Equipment",
  "Transportation",
  "Marketing",
  "Other",
];

const paymentMethods = ["Cash", "UPI", "Card", "Other"];

const emptyForm = {
  title: "",
  category: "Grocery",
  amount: "",
  payment_method: "Cash",
  expense_date: new Date().toISOString().slice(0, 10),
  description: "",
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function Expenses() {
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({
    total_expenses: 0,
    monthly_expenses: 0,
    today_expenses: 0,
    category_summary: [],
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      setError("");

      const params = {};

      if (categoryFilter) params.category = categoryFilter;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const [expenseRes, summaryRes] = await Promise.all([
        api.get("/expenses/", { params }),
        api.get("/expenses/summary"),
      ]);

      setExpenses(expenseRes.data);
      setSummary(summaryRes.data);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to load expenses."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, [categoryFilter, startDate, endDate]);

  const openAddModal = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      expense_date: new Date().toISOString().slice(0, 10),
    });
    setShowModal(true);
  };

  const openEditModal = (expense) => {
    setEditingId(expense.id);
    setForm({
      title: expense.title,
      category: expense.category,
      amount: expense.amount,
      payment_method: expense.payment_method,
      expense_date: expense.expense_date,
      description: expense.description || "",
    });
    setShowModal(true);
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.title.trim() || Number(form.amount) <= 0) {
      setError("Please enter a valid expense title and amount.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        ...form,
        title: form.title.trim(),
        amount: Number(form.amount),
      };

      if (editingId) {
        await api.put(`/expenses/${editingId}`, payload);
      } else {
        await api.post("/expenses/", payload);
      }

      setShowModal(false);
      setForm(emptyForm);
      setEditingId(null);

      await fetchExpenses();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to save expense."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this expense?")) {
      return;
    }

    try {
      await api.delete(`/expenses/${id}`);
      await fetchExpenses();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to delete expense."
      );
    }
  };

  const filteredExpenses = expenses.filter((expense) =>
    `${expense.title} ${expense.category}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="expenses-page">

      {/* PAGE HEADER */}
      <div className="expenses-header">
        <div>
          <h2>Expenses</h2>
          <p>Track and manage your restaurant expenses.</p>
        </div>

        <button className="expense-add-btn" onClick={openAddModal}>
          <Plus size={18} />
          Add Expense
        </button>
      </div>

      {/* SUMMARY CARDS */}
      <div className="expense-summary-grid">

        <div className="expense-summary-card">
          <div className="expense-card-icon green">
            <Wallet size={22} />
          </div>
          <div>
            <p>Total Expenses</p>
            <h3>₹{money(summary.total_expenses)}</h3>
            <span>All recorded expenses</span>
          </div>
        </div>

        <div className="expense-summary-card">
          <div className="expense-card-icon orange">
            <TrendingDown size={22} />
          </div>
          <div>
            <p>This Month</p>
            <h3>₹{money(summary.monthly_expenses)}</h3>
            <span>Monthly spending</span>
          </div>
        </div>

        <div className="expense-summary-card">
          <div className="expense-card-icon blue">
            <CalendarDays size={22} />
          </div>
          <div>
            <p>Today's Expenses</p>
            <h3>₹{money(summary.today_expenses)}</h3>
            <span>Today's spending</span>
          </div>
        </div>

        <div className="expense-summary-card">
          <div className="expense-card-icon purple">
            <Receipt size={22} />
          </div>
          <div>
            <p>Total Transactions</p>
            <h3>{expenses.length}</h3>
            <span>Currently filtered records</span>
          </div>
        </div>

      </div>

      {/* CATEGORY SUMMARY */}
      {summary.category_summary?.length > 0 && (
        <div className="expense-category-panel">
          <h3>Category-wise Expenses</h3>

          <div className="expense-category-list">
            {summary.category_summary.map((item) => (
              <div className="expense-category-item" key={item.category}>
                <span>{item.category}</span>
                <strong>₹{money(item.amount)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TABLE SECTION */}
      <div className="expense-table-panel">

        <div className="expense-table-heading">
          <div>
            <h3>Expense History</h3>
            <p>View and manage all your expenses.</p>
          </div>

          <button
            className="expense-refresh-btn"
            onClick={fetchExpenses}
            title="Refresh"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        {/* FILTERS */}
        <div className="expense-filters">

          <div className="expense-search">
            <Search size={17} />
            <input
              placeholder="Search expenses..."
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
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="Start date"
          />

          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => setEndDate(e.target.value)}
            title="End date"
          />

          <button
            className="expense-clear-btn"
            onClick={() => {
              setSearch("");
              setCategoryFilter("");
              setStartDate("");
              setEndDate("");
            }}
          >
            <Filter size={15} />
            Clear
          </button>

        </div>

        {error && <div className="expense-error">{error}</div>}

        {/* EXPENSE TABLE */}
        <div className="expense-table-wrapper">
          <table className="expense-table">
            <thead>
              <tr>
                <th>Expense</th>
                <th>Category</th>
                <th>Date</th>
                <th>Payment</th>
                <th>Amount</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="expense-empty">
                    Loading expenses...
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan="6" className="expense-empty">
                    No expenses found.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>
                      <strong>{expense.title}</strong>
                      {expense.description && (
                        <small>{expense.description}</small>
                      )}
                    </td>

                    <td>
                      <span className="expense-category-badge">
                        {expense.category}
                      </span>
                    </td>

                    <td>
                      {new Date(
                        `${expense.expense_date}T00:00:00`
                      ).toLocaleDateString("en-IN")}
                    </td>

                    <td>{expense.payment_method}</td>

                    <td className="expense-amount">
                      ₹{money(expense.amount)}
                    </td>

                    <td>
                      <div className="expense-actions">
                        <button
                          onClick={() => openEditModal(expense)}
                          title="Edit"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          className="delete"
                          onClick={() => handleDelete(expense.id)}
                          title="Delete"
                        >
                          <Trash2 size={16} />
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

      {/* ADD / EDIT MODAL */}
      {showModal && (
        <div
          className="expense-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowModal(false);
          }}
        >
          <div className="expense-modal">

            <div className="expense-modal-header">
              <div>
                <h3>{editingId ? "Edit Expense" : "Add Expense"}</h3>
                <p>Enter your expense details below.</p>
              </div>

              <button onClick={() => setShowModal(false)}>
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="expense-form-grid">

                <div className="expense-form-group full">
                  <label>Expense Title *</label>
                  <input
                    name="title"
                    value={form.title}
                    onChange={handleChange}
                    placeholder="Enter expense title"
                    required
                  />
                </div>

                <div className="expense-form-group">
                  <label>Category *</label>
                  <select
                    name="category"
                    value={form.category}
                    onChange={handleChange}
                    required
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="expense-form-group">
                  <label>Amount (₹) *</label>
                  <input
                    type="number"
                    name="amount"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={handleChange}
                    placeholder="Enter amount"
                    required
                  />
                </div>

                <div className="expense-form-group">
                  <label>Payment Method *</label>
                  <select
                    name="payment_method"
                    value={form.payment_method}
                    onChange={handleChange}
                  >
                    {paymentMethods.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="expense-form-group">
                  <label>Expense Date *</label>
                  <input
                    type="date"
                    name="expense_date"
                    value={form.expense_date}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="expense-form-group full">
                  <label>Description</label>
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    placeholder="Enter additional details..."
                    rows="3"
                  />
                </div>

              </div>

              <div className="expense-modal-footer">
                <button
                  type="button"
                  className="expense-cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="expense-save-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Expense"
                    : "Save Expense"}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}
