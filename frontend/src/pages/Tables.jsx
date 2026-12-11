
import { useEffect, useState } from "react";
import {
  Utensils,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  CheckCircle,
  XCircle,
  Settings2,
  X,
} from "lucide-react";
import api from "../services/api";

export default function Tables({ onSelectTable }) {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [manageMode, setManageMode] = useState(false);
  const [tableNumber, setTableNumber] = useState("");
  const [editId, setEditId] = useState(null);
  const [editNumber, setEditNumber] = useState("");
  const [saving, setSaving] = useState(false);

  async function fetchTables() {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/tables/");
      setTables(response.data);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to load tables."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTables();
  }, []);

  async function addTable(e) {
    e.preventDefault();

    if (!tableNumber.trim()) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await api.post("/tables/", {
        table_number: tableNumber.trim(),
      });

      setTableNumber("");
      setSuccess("Table added successfully.");
      await fetchTables();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to add table."
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateTable(e) {
    e.preventDefault();

    if (!editNumber.trim()) return;

    setSaving(true);
    setError("");

    try {
      await api.put(`/tables/${editId}`, {
        table_number: editNumber.trim(),
      });

      setEditId(null);
      setEditNumber("");
      setSuccess("Table updated successfully.");
      await fetchTables();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to update table."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleTable(table) {
    if (
      table.status === "Occupied" &&
      table.is_active
    ) {
      setError("An occupied table cannot be deactivated.");
      return;
    }

    try {
      await api.put(`/tables/${table.id}`, {
        is_active: !table.is_active,
      });

      setSuccess("Table status updated.");
      await fetchTables();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to update table."
      );
    }
  }

  async function deleteTable(table) {
    if (table.status === "Occupied") {
      setError("Settle the bill before deleting this table.");
      return;
    }

    if (
      !window.confirm(
        `Delete Table ${table.table_number}?`
      )
    ) return;

    try {
      await api.delete(`/tables/${table.id}`);
      setSuccess("Table deleted successfully.");
      await fetchTables();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to delete table."
      );
    }
  }

  const activeTables = tables.filter(t => t.is_active);

  const available = activeTables.filter(
    t => t.status === "Available"
  ).length;

  const occupied = activeTables.filter(
    t => t.status === "Occupied"
  ).length;

  return (
    <div className="tables-page compact-tables-page">

      
<div className="compact-tables-topbar">

  {/* Left: Page heading */}
  <div className="compact-tables-heading">
    <div>
      <h2>Select a Table</h2>
      <p>Select a table to start taking an order.</p>
    </div>
  </div>

  {/* Center: Table summary */}
  <div className="compact-table-summary">
    <div>
      <span>Total Tables</span>
      <strong>{activeTables.length}</strong>
    </div>

    <div className="summary-available">
      <span>Available</span>
      <strong>{available}</strong>
    </div>

    <div className="summary-occupied">
      <span>Occupied</span>
      <strong>{occupied}</strong>
    </div>
  </div>

  {/* Right: Manage Tables */}
  <div className="table-heading-actions">
    <button
      className="manage-tables-button"
      onClick={() => {
        setManageMode(!manageMode);
        setError("");
        setSuccess("");
      }}
      type="button"
    >
      {manageMode ? <X size={16} /> : <Settings2 size={16} />}
      {manageMode ? "Close Management" : "Manage Tables"}
    </button>
  </div>

</div>

      

      {error && <div className="tables-alert error">{error}</div>}
      {success && <div className="tables-alert success">{success}</div>}

      {manageMode && (
        <div className="table-management-panel">
          <h3>Table Configuration</h3>

          <form onSubmit={addTable} className="add-table-form">
            <input
              placeholder="Enter table number (e.g. T31)"
              value={tableNumber}
              onChange={e => setTableNumber(e.target.value)}
              maxLength={50}
              required
            />
            <button className="primary-button" disabled={saving}>
              <Plus size={16} />
              Add Table
            </button>
          </form>
        </div>
      )}

      {loading ? (
        <div className="tables-empty">Loading tables...</div>
      ) : activeTables.length === 0 ? (
        <div className="tables-empty">
          <Utensils size={32} />
          <h3>No active tables</h3>
          <p>Add or activate tables using Manage Tables.</p>
        </div>
      ) : (
        <div className="compact-tables-grid">
          {activeTables.map(table => {
            const isOccupied = table.status === "Occupied";

            return (
              <div
                key={table.id}
                className={`compact-table-card ${
                  isOccupied ? "compact-occupied" : "compact-available"
                }`}
              >
                {editId === table.id ? (
                  <form onSubmit={updateTable} className="compact-edit-form">
                    <input
                      value={editNumber}
                      onChange={e => setEditNumber(e.target.value)}
                      autoFocus
                      required
                    />
                    <button className="primary-button" disabled={saving}>
                      Save
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setEditId(null)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className="compact-table-select"
                      onClick={() => onSelectTable(table)}
                      disabled={!table.is_active}
                      title={`Open Table ${table.table_number}`}
                    >
                      <div className="compact-table-icon">
                        <Utensils size={23} />
                      </div>

                      <strong>Table {table.table_number}</strong>

                      <span className={`compact-status ${
                        isOccupied ? "occupied-status" : "available-status"
                      }`}>
                        {isOccupied ? "Occupied" : "Available"}
                      </span>

                     
                    </button>

                    {manageMode && (
                      <div className="compact-manage-actions">
                        <button
                          type="button"
                          title="Edit table"
                          onClick={() => {
                            setEditId(table.id);
                            setEditNumber(table.table_number);
                          }}
                        >
                          <Pencil size={14} />
                        </button>

                        <button
                          type="button"
                          title="Deactivate table"
                          disabled={isOccupied}
                          onClick={() => toggleTable(table)}
                        >
                          {table.is_active
                            ? <XCircle size={14} />
                            : <CheckCircle size={14} />}
                        </button>

                        <button
                          type="button"
                          title="Delete table"
                          disabled={isOccupied}
                          onClick={() => deleteTable(table)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {manageMode && tables.some(t => !t.is_active) && (
        <div className="inactive-tables-section">
          <h3>Inactive Tables</h3>
          {tables.filter(t => !t.is_active).map(table => (
            <div className="inactive-table-row" key={table.id}>
              <span>Table {table.table_number}</span>
              <button
                type="button"
                onClick={() => toggleTable(table)}
              >
                <CheckCircle size={14} /> Activate
              </button>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
