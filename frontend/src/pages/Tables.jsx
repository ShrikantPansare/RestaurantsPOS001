
import { useEffect, useState, useRef } from "react";
import {
  Utensils,
  Plus,
  Pencil,
  Trash2,
  CheckCircle,
  XCircle,
  Settings2,
  X,
  RefreshCw,
  ShoppingBag,
  Receipt,
} from "lucide-react";

import api from "../services/api";

export default function Tables({ onSelectTable, onInitialTablesLoaded, }) {
  const [tables, setTables] = useState([]);
  const initialTablesChecked = useRef(false);
  const [loading, setLoading] = useState(true);
  const [recentBillLoading, setRecentBillLoading] = useState(false);
  const [recentBill, setRecentBill] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [manageMode, setManageMode] = useState(false);
  const [tableNumber, setTableNumber] = useState("");
  const [editId, setEditId] = useState(null);
  const [editNumber, setEditNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const recentBillRequestId = useRef(0);

  // =========================================
  // FETCH LATEST OPEN ORDER
  // =========================================

  
// =========================================
// FETCH MOST RECENT OCCUPIED TABLE BILL
// =========================================


async function fetchRecentBill(tableList) {
  const requestId = ++recentBillRequestId.current;

  const occupiedTables = tableList.filter(
    (table) =>
      table.is_active &&
      table.status === "Occupied" &&
      table.active_order_id
  );

  if (occupiedTables.length === 0) {
    setRecentBill(null);
    setRecentBillLoading(false);
    return;
  }

  setRecentBillLoading(true);

  try {
    // Fetch all open orders with their billable items.
    const response = await api.get("/orders/");
    const openOrders = response.data || [];

    if (requestId !== recentBillRequestId.current) return;

    // Match only the active order belonging to each occupied table.
    const orderTableMap = new Map(
      occupiedTables.map((table) => [
        Number(table.active_order_id),
        table
      ])
    );

    const candidates = openOrders
      .filter(
        (order) =>
          order.status?.toLowerCase() === "open" &&
          orderTableMap.has(Number(order.id))
      )
      .map((order) => {
        const table = orderTableMap.get(Number(order.id));

        // Find the latest item added to this order.
        const latestItemTimestamp = (order.items || [])
          .reduce((latest, item) => {
            const timestamp = item.created_at
              ? new Date(item.created_at).getTime()
              : 0;

            return Math.max(latest, timestamp);
          }, 0);

        return {
          order,
          table,
          latestItemTimestamp
        };
      })
      .filter(
        (entry) => entry.latestItemTimestamp > 0
      );

    // Sort by actual latest item activity, not order ID.
    candidates.sort(
      (a, b) =>
        b.latestItemTimestamp - a.latestItemTimestamp
    );

    const latest = candidates[0];

    if (!latest) {
      setRecentBill(null);
      return;
    }

    // Fetch complete details for the latest active order.
    const orderResponse = await api.get(
      `/orders/${latest.order.id}`
    );

    if (requestId !== recentBillRequestId.current) return;

    setRecentBill({
      table: latest.table,
      order: orderResponse.data
    });

  } catch (err) {
    if (requestId !== recentBillRequestId.current) return;

    console.error("Unable to fetch recent occupied bill:", err);
    setRecentBill(null);

  } finally {
    if (requestId === recentBillRequestId.current) {
      setRecentBillLoading(false);
    }
  }
}



  // =========================================
  // FETCH TABLES
  // =========================================

  async function fetchTables(showLoader = true) {
    if (showLoader) {
      setLoading(true);
    }

    setError("");

    try {
      const response = await api.get("/tables/");
      const tableData = response.data || [];


      setTables(tableData);

// Check initial table status only once.
if (!initialTablesChecked.current) {
  initialTablesChecked.current = true;

  onInitialTablesLoaded?.(tableData);
}

await fetchRecentBill(tableData);


    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load tables."
      );

    } finally {
      setLoading(false);
    }
  }

  // Initial fetch and automatic refresh.
  useEffect(() => {
    fetchTables();

    const interval = setInterval(() => {
      fetchTables(false);
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  // =========================================
  // ADD TABLE
  // =========================================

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
      // setSuccess("Table added successfully.");

      await fetchTables();

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to add table."
      );

    } finally {
      setSaving(false);
    }
  }

  // =========================================
  // UPDATE TABLE
  // =========================================

async function updateTable(e) {
  e.preventDefault();

  const selectedTable = tables.find(
    (table) => table.id === editId
  );

  if (selectedTable?.status === "Occupied") {
    setError("Settle the bill before editing this table.");
    return;
  }

  if (!editNumber.trim()) return;

  setSaving(true);
  setError("");

  try {
    await api.put(`/tables/${editId}`, {
      table_number: editNumber.trim(),
    });

    setEditId(null);
    setEditNumber("");
    // setSuccess("Table updated successfully.");

    await fetchTables();

  } catch (err) {
    setError(
      err.response?.data?.detail ||
      "Unable to update table."
    );

  } finally {
    setSaving(false);
  }
}

  // =========================================
  // ACTIVATE / DEACTIVATE TABLE
  // =========================================

  async function toggleTable(table) {
    if (
      table.status === "Occupied" &&
      table.is_active
    ) {
      setError(
        "An occupied table cannot be deactivated."
      );
      return;
    }

    try {
      await api.put(`/tables/${table.id}`, {
        is_active: !table.is_active,
      });

      // setSuccess("Table status updated.");

      await fetchTables();

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to update table."
      );
    }
  }

  // =========================================
  // DELETE TABLE
  // =========================================

  async function deleteTable(table) {
    if (table.status === "Occupied") {
      setError(
        "Settle the bill before deleting this table."
      );
      return;
    }

    if (
      !window.confirm(
        `Delete Table ${table.table_number}?`
      )
    ) {
      return;
    }

    try {
      await api.delete(`/tables/${table.id}`);

      // setSuccess("Table deleted successfully.");

      await fetchTables();

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to delete table."
      );
    }
  }

  // =========================================
  // TABLE SUMMARY
  // =========================================

  const activeTables = tables.filter(
    (table) => table.is_active
  );

  const available = activeTables.filter(
    (table) => table.status === "Available"
  ).length;

  const occupied = activeTables.filter(
    (table) => table.status === "Occupied"
  ).length;

  // =========================================
  // RECENT BILL DETAILS
  // =========================================

  const recentOrder = recentBill?.order;
  const recentTable = recentBill?.table;

  const recentItems = recentOrder?.items || [];

  // =========================================
  // SUBTOTAL
  // =========================================

  const subtotal = recentItems.reduce(
    (sum, item) =>
      sum + Number(item.line_total || 0),
    0
  );

  // =========================================
  // RESTORE BILLING SETTINGS
  // SAME SETTINGS AS Orders.jsx
  // =========================================

  let savedBillingSettings = {};

  try {
    if (recentOrder?.id) {
      savedBillingSettings = JSON.parse(
        sessionStorage.getItem(
          `order_billing_${recentOrder.id}`
        ) || "{}"
      );
    }
  } catch (err) {
    console.error(
      "Unable to read billing settings:",
      err
    );
  }

  // =========================================
  // DISCOUNT
  // =========================================

  const discountAmount = Math.min(
    subtotal,
    Math.max(
      0,
      Number(recentOrder?.discount ?? 0)
    )
  );

  // =========================================
  // AMOUNT AFTER DISCOUNT
  // =========================================

  const amountAfterDiscount = Math.max(
    0,
    subtotal - discountAmount
  );

  // =========================================
  // AUTOMATIC ROUND OFF
  // EXACT SAME FORMULA AS Orders.jsx
  // =========================================

  const suggestedRoundOff = Number(
    (
      Math.ceil(
        (amountAfterDiscount - 0.000001) / 5
      ) * 5 -
      amountAfterDiscount
    ).toFixed(2)
  );

  // =========================================
  // ROUND OFF ON / OFF
  // =========================================

  const roundOffEnabled =
    savedBillingSettings.roundOffEnabled !== undefined
      ? savedBillingSettings.roundOffEnabled
      : true;

  // =========================================
  // MANUAL ROUND OFF VALUE
  // =========================================

  const roundOffInput =
    savedBillingSettings.roundOffInput ?? null;

  // =========================================
  // FINAL ROUND OFF
  // =========================================

  const roundOff = !roundOffEnabled
    ? 0
    : roundOffInput === null || roundOffInput === ""
      ? suggestedRoundOff
      : Math.max(
          0,
          Number(roundOffInput) || 0
        );

  // =========================================
  // GRAND TOTAL
  // =========================================

  const grandTotal = Number(
    (amountAfterDiscount + roundOff).toFixed(2)
  );

  // =========================================
  // TOTAL QUANTITY
  // =========================================

  const totalQuantity = recentItems.reduce(
    (sum, item) =>
      sum + Number(item.quantity || 0),
    0
  );

  // =========================================
  // BILL NUMBER
  // =========================================

  const billNumber =
    recentOrder?.bill_number ||
    recentItems[0]?.bill_number ||
    recentOrder?.id;

  // =========================================
  // ORDER TIME
  // =========================================


  // =========================================
  // RENDER
  // =========================================

  return (
    <div
  className={`tables-page compact-tables-page ${
    manageMode ? "management-open" : ""
  }`}
>

      {/* TOP HEADER */}

      <div className="compact-tables-topbar">

        <div className="compact-tables-heading">
          <div>
            <h2>Select a Table</h2>
            <p>
              Select a table to start taking an order.
            </p>
          </div>
        </div>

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
            {manageMode ? (
              <X size={16} />
            ) : (
              <Settings2 size={16} />
            )}

            {manageMode
              ? "Close Management"
              : "Manage Tables"}

          </button>

        </div>

      </div>

      {/* ALERTS */}

      {error && (
        <div className="tables-alert error">
          {error}
        </div>
      )}

      {/* {success && (
        <div className="tables-alert success">
          {success}
        </div>
      )} */}

      {/* TABLE MANAGEMENT */}

      {manageMode && (
        <div className="table-management-panel">

          <h3>Table Configuration</h3>

          <form
            onSubmit={addTable}
            className="add-table-form"
          >

            <input
              placeholder="Enter table number (e.g. T31)"
              value={tableNumber}
              onChange={(e) =>
                setTableNumber(e.target.value)
              }
              maxLength={50}
              required
            />

            <button
              className="primary-button"
              disabled={saving}
            >
              <Plus size={16} />
              Add Table
            </button>

          </form>

        </div>
      )}

      {/* MAIN TABLE + BILL LAYOUT */}

      <div className="tables-content-layout">

        {/* LEFT: TABLE GRID */}

        <section className="tables-left-panel">

          {loading ? (

            <div className="tables-empty">
              Loading tables...
            </div>

          ) : activeTables.length === 0 ? (

            <div className="tables-empty">
              <Utensils size={32} />
              <h3>No active tables</h3>
              <p>
                Add or activate tables using Manage Tables.
              </p>
            </div>

          ) : (

            <div className={`compact-tables-grid ${manageMode ? "management-active" : ""}`}>

              {activeTables.map((table) => {

                const isOccupied =
                  table.status === "Occupied";

                return (
                  <div
                    key={table.id}
                    className={`compact-table-card ${
                      isOccupied
                        ? "compact-occupied"
                        : "compact-available"
                    }`}
                  >

                    {editId === table.id ? (

                      <form
                        onSubmit={updateTable}
                        className="compact-edit-form"
                      >

                        <input
                          value={editNumber}
                          onChange={(e) =>
                            setEditNumber(e.target.value)
                          }
                          autoFocus
                          required
                        />

                        <button
                          className="primary-button"
                          disabled={saving}
                        >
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

                          <strong>
                            Table {table.table_number}
                          </strong>

                          <span
                            className={`compact-status ${
                              isOccupied
                                ? "occupied-status"
                                : "available-status"
                            }`}
                          >
                            {isOccupied
                              ? "Occupied"
                              : "Available"}
                          </span>

                        </button>

                        {manageMode && editId !== table.id && (
  <div className="compact-manage-actions">

    <button
      type="button"
      title="Edit table"
      disabled={isOccupied || saving}
      onClick={() => {
        setError("");
        setSuccess("");
        setEditId(table.id);
        setEditNumber(table.table_number);
      }}
    >
      <Pencil size={15} />
    </button>

    <button
      type="button"
      title="Deactivate table"
      disabled={isOccupied || saving}
      onClick={() => toggleTable(table)}
    >
      <XCircle size={15} />
    </button>

    <button
      type="button"
      title="Delete table"
      disabled={isOccupied || saving}
      onClick={() => deleteTable(table)}
    >
      <Trash2 size={15} />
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

        </section>

        {/* RIGHT: RECENT OCCUPIED BILL */}

        <aside className="recent-bill-panel">

          

          {/* BILL CONTENT */}

          {recentBillLoading && !recentBill ? (

            <div className="recent-bill-empty">
              <RefreshCw size={28} />
              <p>Loading recent bill...</p>
            </div>

          ) : !recentBill ? (

            <div className="recent-bill-empty">

              <div className="recent-bill-empty-icon">
                <ShoppingBag size={30} />
              </div>

              <h4>No occupied bills</h4>

              <p>
                When a table becomes occupied,
                its latest active bill will appear here.
              </p>

            </div>

          ) : (

            <div className="recent-bill-details">

              {/* TABLE INFORMATION */}


{/* TABLE INFORMATION */}

<div className="recent-bill-table-info">

  <h2>
    Table {recentTable.table_number}
  </h2>

  <div className="recent-bill-status-group">

    <span className="recent-bill-occupied-badge">
      {totalQuantity} Items
    </span>

    <span className="recent-bill-occupied-badge">
      Occupied
    </span>

  </div>

</div>

              {/* BILL INFORMATION */}

             

              {/* ITEM HEADER */}

              <div className="recent-bill-items-heading">
                <span>Item</span>
                <span>Qty</span>
                <span>Amount</span>
              </div>

              {/* ITEM LIST */}

              <div className="recent-bill-items">

                {recentItems.length === 0 ? (

                  <div className="recent-bill-no-items">
                    No items added to this order yet.
                  </div>

                ) : (

                  recentItems.map((item) => (

                    <div
                      className="recent-bill-item-row"
                      key={item.id}
                    >

                      <span className="recent-bill-item-name">
                        {item.item_name}
                      </span>

                      <span className="recent-bill-item-qty">
                        {item.quantity}
                      </span>

                      <strong>
                        ₹{Number(
                          item.line_total || 0
                        ).toFixed(2)}
                      </strong>

                    </div>

                  ))

                )}

              </div>

              {/* FIXED BILL FOOTER */}

<div className="recent-bill-fixed-footer">

  {/* BILL SUMMARY */}

  <div className="recent-bill-summary">

    <div>
      <span>Subtotal</span>
      <strong>
        ₹{subtotal.toFixed(2)}
      </strong>
    </div>

    <div>
      <span>Discount</span>
      <strong>
        - ₹{discountAmount.toFixed(2)}
      </strong>
    </div>

    <div>
      <span>Round Off</span>
      <strong>
        {roundOff < 0 ? "- " : "+ "}
        ₹{Math.abs(roundOff).toFixed(2)}
      </strong>
    </div>

    <div className="recent-bill-grand-total">

      <span>Grand Total</span>

      <strong>
        ₹{grandTotal.toFixed(2)}
      </strong>

    </div>

  </div>

  {/* OPEN ORDER BUTTON */}

  <button
    type="button"
    className="recent-bill-open-button"
    onClick={() => onSelectTable(recentTable)}
  >
    <ShoppingBag size={16} />
    Open This Order
  </button>

</div>

            </div>

          )}

        </aside>

      </div>

      {/* INACTIVE TABLES */}

      {manageMode && tables.some(
        (table) => !table.is_active
      ) && (

        <div className="inactive-tables-section">

          <h3>Inactive Tables</h3>

          {tables
            .filter((table) => !table.is_active)
            .map((table) => (

              <div
                className="inactive-table-row"
                key={table.id}
              >

                <span>
                  Table {table.table_number}
                </span>

                <button
                  type="button"
                  onClick={() => toggleTable(table)}
                >
                  <CheckCircle size={14} />
                  Activate
                </button>

              </div>

            ))}

        </div>

      )}

    </div>
  );
}
