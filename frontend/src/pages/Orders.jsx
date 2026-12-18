
import { useEffect, useMemo, useState } from "react";
import Confetti from "react-confetti";

import {
  ShoppingBag,
  Search,
  CheckCircle,
  LoaderCircle,
  Printer,
  X,
  ArrowLeft,
  Save,
} from "lucide-react";

import api from "../services/api";

const API_ORIGIN = import.meta.env.VITE_API_URL;

export default function Order({ table, onBack, onOrderSettled,  businessDate, }) {
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [order, setOrder] = useState(null);

  const [categoryId, setCategoryId] = useState("all");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settling, setSettling] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showCelebration, setShowCelebration] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [discount, setDiscount] = useState("0");

  const [roundOffInput, setRoundOffInput] = useState(null);
  const [roundOffEnabled, setRoundOffEnabled] = useState(true);
  const [savingKot, setSavingKot] = useState(false);

  // =========================================
  // RESTORE BILLING SETTINGS
  // =========================================

  function restoreBillingSettings(orderData) {
  try {
    const saved = sessionStorage.getItem(
      `order_billing_${orderData.id}`
    );

    const settings = saved ? JSON.parse(saved) : {};

    setDiscount(String(orderData.discount ?? 0));

    // Always calculate automatic Round Off initially.
    setRoundOffInput(null);

    setRoundOffEnabled(
      settings.roundOffEnabled !== undefined
        ? settings.roundOffEnabled
        : true
    );

    setPaymentMethod(settings.paymentMethod ?? "Cash");

  } catch (err) {
    console.error("Unable to restore billing settings:", err);
  }
}

  // =========================================
  // SAVE SETTINGS TO SESSION STORAGE
  // =========================================

  useEffect(() => {
    if (!order?.id) return;

    sessionStorage.setItem(
      `order_billing_${order.id}`,
      JSON.stringify({
        discount,
        roundOffInput,
        roundOffEnabled,
        paymentMethod,
      })
    );
  }, [
    order?.id,
    discount,
    roundOffInput,
    roundOffEnabled,
    paymentMethod,
  ]);

  // =========================================
  // LOAD ORDER
  // =========================================

  async function loadOrder(orderId) {
    const response = await api.get(`/orders/${orderId}`);
    setOrder(response.data);
    return response.data;
  }

  // =========================================
  // INITIALIZE TABLE AND MENU
  // =========================================

  async function initialize() {
    setLoading(true);
    setError("");

    try {
      const [categoryResponse, menuResponse] = await Promise.all([
        api.get("/menu/categories"),
        api.get("/menu/items"),
      ]);

      setCategories(categoryResponse.data);
      setMenuItems(menuResponse.data);

      let loadedOrder;

      if (table.status === "Occupied" && table.active_order_id) {
        loadedOrder = await loadOrder(table.active_order_id);
      } else {
        const response = await api.post(`/orders/table/${table.id}`);

        const orderId =
          response.data?.order?.id ??
          response.data?.order_id ??
          response.data?.id;

        if (!orderId) {
          throw new Error("Order ID was not returned by the server.");
        }

        loadedOrder = await loadOrder(orderId);
      }

      restoreBillingSettings(loadedOrder);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.message ||
        "Unable to open this table."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    initialize();
  }, [table.id]);

  // =========================================
  // FILTER MENU ITEMS
  // =========================================

  
// =========================================
// FILTER MENU ITEMS (ALPHABETICAL ORDER)
// =========================================

const filteredItems = useMemo(() => {
  return menuItems
    .filter((item) => {
      const categoryMatch =
        categoryId === "all" ||
        String(item.category_id) === String(categoryId);

      const searchMatch = item.name
        .toLowerCase()
        .includes(search.toLowerCase());

      return item.is_available && categoryMatch && searchMatch;
    })
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        sensitivity: "base",
        numeric: true,
      })
    );
}, [menuItems, categoryId, search]);


  // =========================================
  // BILL CALCULATIONS
  // =========================================

  const orderItems = order?.items || [];

  const subtotal = orderItems.reduce(
    (sum, item) => sum + Number(item.line_total || 0),
    0
  );

  const discountAmount = Math.min(
    subtotal,
    Math.max(0, Number(discount) || 0)
  );

  const amountAfterDiscount = Math.max(
    0,
    subtotal - discountAmount
  );

const suggestedRoundOff = Number(
  (
    Math.ceil((amountAfterDiscount - 0.000001) / 5) * 5 -
    amountAfterDiscount
  ).toFixed(2)
);

const roundOff = !roundOffEnabled
  ? 0
  : roundOffInput === null || roundOffInput === ""
    ? suggestedRoundOff
    : Math.max(0, Number(roundOffInput) || 0);

const total = Number(
  (amountAfterDiscount + roundOff).toFixed(2)
);

  const totalQuantity = orderItems.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  // =========================================
  // SAVE BILLING DETAILS TO DATABASE
  // =========================================

  async function saveBillingDetails() {
    if (!order?.id) return;

    try {
      const response = await api.put(
        `/orders/${order.id}/billing`,
        {
          discount: Number(discountAmount.toFixed(2)),
          round_off: Number(roundOff.toFixed(2)),
        }
      );

      if (response.data?.order) {
        setOrder(response.data.order);
      }

      setError("");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to save billing details."
      );
    }
  }

  // =========================================
  // ROUND OFF ON / OFF TOGGLE
  // =========================================

  async function toggleRoundOff() {
  if (!order?.id || settling || orderItems.length === 0) return;

  const nextEnabled = !roundOffEnabled;

  const nextRoundOff = nextEnabled
    ? (
        roundOffInput === null || roundOffInput === ""
          ? suggestedRoundOff
          : Math.max(0, Number(roundOffInput) || 0)
      )
    : 0;

  try {
    const response = await api.put(
      `/orders/${order.id}/billing`,
      {
        discount: Number(discountAmount.toFixed(2)),
        round_off: Number(nextRoundOff.toFixed(2)),
      }
    );

    setRoundOffEnabled(nextEnabled);

    if (response.data?.order) {
      setOrder(response.data.order);
    }

    setError("");
  } catch (err) {
    setError(
      err.response?.data?.detail ||
      "Unable to update Round Off."
    );
  }
}

  // =========================================
  // ADD ITEM
  // =========================================

  async function addItem(menuItem) {
  if (!order?.id || saving) return;

  setSaving(true);
  setError("");
  setNotice("");

  try {
    const response = await api.post(`/orders/${order.id}/items`, {
      menu_item_id: menuItem.id,
      quantity: 1,
    });

    if (response.data?.order) {
      setOrder(response.data.order);
    } else {
      await loadOrder(order.id);
    }
  } catch (err) {
    setError(
      err.response?.data?.detail || "Unable to add item."
    );
  } finally {
    setSaving(false);
  }
}

  // =========================================
  // CHANGE ITEM QUANTITY
  // =========================================

  async function changeQuantity(item, amount) {
    if (!order?.id || saving) return;

    const newQuantity = item.quantity + amount;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      let response;

      if (newQuantity <= 0) {
        response = await api.delete(
          `/orders/${order.id}/items/${item.id}`
        );
      } else {
        response = await api.put(
          `/orders/${order.id}/items/${item.id}`,
          { quantity: newQuantity }
        );
      }

      if (response.data?.order) {
        setOrder(response.data.order);
      } else {
        await loadOrder(order.id);
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to update quantity."
      );
    } finally {
      setSaving(false);
    }
  }


  // =========================================
  // SAVE KOT
  // =========================================

  async function saveKot() {
    if (!order?.id || savingKot || saving) return;

    const pendingItems = order.pending_items ??
      orderItems.filter((item) => !item.kot_batch_id);

    if (pendingItems.length === 0) {
      setError("No new items available to save.");
      return;
    }

    setSavingKot(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post(
        `/orders/${order.id}/kot`
      );

      if (response.data?.order) {
        setOrder(response.data.order);
      } else {
        await loadOrder(order.id);
      }

      setNotice(
        `KOT #${response.data.kot_number} saved successfully.`
      );

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to save KOT."
      );
    } finally {
      setSavingKot(false);
    }
  }

  // =========================================
// CANCEL INDIVIDUAL KOT
// =========================================

async function cancelKot(batch) {
  if (!order?.id || saving || savingKot || settling) return;

  const confirmed = window.confirm(
    `Cancel KOT #${batch.kot_number}?\n\nAll items in this KOT will be excluded from the bill. This action cannot be undone.`
  );

  if (!confirmed) return;

  setSaving(true);
  setError("");
  setNotice("");

  try {
    const response = await api.post(
      `/orders/${order.id}/kot/${batch.id}/cancel`
    );

    if (response.data?.order) {
  setOrder(response.data.order);
} else {
  await loadOrder(order.id);
}

// Refresh billing values after cancelled items are excluded.
setDiscount(String(response.data?.order?.discount ?? 0));
setRoundOffInput(null);
setError("");

    setNotice(
      `KOT #${batch.kot_number} cancelled successfully.`
    );
  } catch (err) {
    setError(
      err.response?.data?.detail || "Unable to cancel KOT."
    );
  } finally {
    setSaving(false);
  }
}

  // =========================================
  // CANCEL ORDER WORKSPACE
  // =========================================

  function cancelOrder() {
    const confirmed = window.confirm(
      "Close this order? Your saved items will remain on this table."
    );

    if (confirmed) {
      onBack();
    }
  }

  // =========================================
  // ESCAPE HTML
  // =========================================

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);
  }

  // =========================================
  // PRINT BILL
  // =========================================

  function printBill() {
    if (orderItems.length === 0) {
      setError("Add items before printing the bill.");
      return;
    }

    const printWindow = window.open(
      "",
      "_blank",
      "width=420,height=700"
    );

    if (!printWindow) {
      setError("Please allow pop-ups to print the bill.");
      return;
    }

    const rows = orderItems.map((item) => `
      <tr>
        <td>${escapeHtml(item.item_name)}</td>
        <td>${item.quantity}</td>
        <td>â‚¹${Number(item.unit_price).toFixed(2)}</td>
        <td>â‚¹${Number(item.line_total).toFixed(2)}</td>
      </tr>
    `).join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Customer Bill - Table ${escapeHtml(table.table_number)}</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 24px;
            color: #17211e;
          }
          .receipt {
            max-width: 380px;
            margin: auto;
          }
          h2, p {
            text-align: center;
          }
          h2 { margin-bottom: 5px; }
          .muted { color: #718078; font-size: 12px; }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
          }
          th, td {
            padding: 9px 4px;
            border-bottom: 1px solid #ddd;
            text-align: left;
            font-size: 12px;
          }
          .bill-breakdown {
            margin-top: 16px;
            font-size: 13px;
          }
          .bill-breakdown div {
            display: flex;
            justify-content: space-between;
            padding: 5px 0;
          }
          .total {
            display: flex;
            justify-content: space-between;
            font-size: 20px;
            font-weight: bold;
            margin-top: 18px;
            border-top: 1px solid #ddd;
            padding-top: 12px;
          }
          .footer {
            text-align: center;
            margin-top: 28px;
            font-size: 12px;
          }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <div class="receipt">
          <h2>Restaurant Bill</h2>
          <p class="muted">Table ${escapeHtml(table.table_number)}</p>
          <p class="muted">${new Date().toLocaleString()}</p>

          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>

          <div class="bill-breakdown">
            <div>
              <span>Subtotal</span>
              <span>â‚¹${subtotal.toFixed(2)}</span>
            </div>
            <div>
              <span>Discount</span>
              <span>- â‚¹${discountAmount.toFixed(2)}</span>
            </div>
            <div>
              <span>Round Off</span>
              <span>${roundOff >= 0 ? "+" : "-"} â‚¹${Math.abs(roundOff).toFixed(2)}</span>
            </div>
          </div>

          <div class="total">
            <span>Grand Total</span>
            <span>â‚¹${total.toFixed(2)}</span>
          </div>

          <div class="footer">
            <p>Thank you for visiting!</p>
          </div>
        </div>

        <script>
          window.onload = () => {
            window.print();
          };
        <\/script>
      </body>
      </html>
    `);

    printWindow.document.close();
    setError("");
  }

  // =========================================
  // SETTLE BILL
  // =========================================

  async function settleBill() {
    if (!order?.id || orderItems.length === 0 || settling) return;

    setSettling(true);
    setError("");

    try {
      // Save latest billing values before settlement.
      await api.put(`/orders/${order.id}/billing`, {
        discount: Number(discountAmount.toFixed(2)),
        round_off: Number(roundOff.toFixed(2)),
      });

      await api.post(`/payments/orders/${order.id}/settle`, {
        payment_method: paymentMethod.toLowerCase(),
        discount: Number(discountAmount.toFixed(2)),
        round_off: Number(roundOff.toFixed(2)),
        business_date: businessDate,
      });

      setShowCelebration(true);

      setTimeout(() => {
        onOrderSettled();
      }, 1100);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to settle the bill."
      );
    } finally {
      setSettling(false);
    }
  }

  // =========================================
  // IMAGE URL
  // =========================================

  function getImageUrl(path) {
    if (!path) return null;
    if (path.startsWith("http")) return path;

    return `${API_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
  }


  // =========================================
  // RENDER KOT ITEM
  // =========================================

  function renderKotItem(item) {
    return (
      <div className="pending-item-row" key={item.id}>

        <span className="pending-item-name">
          {item.item_name}
        </span>

        <div className="pending-item-actions">

          <div className="quantity-control">

            <button
              type="button"
              onClick={() => changeQuantity(item, -1)}
              disabled={saving || savingKot || settling}
            >
              âˆ’
            </button>

            <strong>{item.quantity}</strong>

            <button
              type="button"
              onClick={() => changeQuantity(item, 1)}
              disabled={saving || savingKot || settling}
            >
              +
            </button>

            <button
              type="button"
              className="kot-remove-button"
              onClick={() =>
                changeQuantity(item, -item.quantity)
              }
              disabled={saving || savingKot || settling}
              title="Remove item"
            >
              <X size={13} />
            </button>

          </div>

          <strong className="pending-item-price">
            â‚¹{Number(item.line_total).toFixed(2)}
          </strong>

        </div>

      </div>
    );
  }



  // =========================================
  // LOADING SCREEN
  // =========================================

  if (loading) {
    return (
      <div className="order-loading">
        <LoaderCircle size={30} />
        <p>Opening table and loading menu...</p>
      </div>
    );
  }

  // =========================================
  // ERROR SCREEN
  // =========================================

  if (error && !order) {
    return (
      <div className="order-error-panel">
        <h3>Unable to open table</h3>
        <p>{error}</p>

        <button className="primary-button" onClick={initialize}>
          Try Again
        </button>

        <button className="secondary-button" onClick={onBack}>
          Go Back
        </button>
      </div>
    );
  }

  // =========================================
  // MAIN UI
  // =========================================

  return (
    <div className="order-page">

      {showCelebration && (
        <div className="celebration-overlay">
          <Confetti
            width={window.innerWidth}
            height={window.innerHeight}
            numberOfPieces={150}
            recycle={false}
            tweenDuration={0.5}
            gravity={0.35}
            initialVelocityY={20}
            initialVelocityX={8}
          />
        </div>
      )}

      {error && (
        <div className="tables-alert error order-alert">
          {error}
        </div>
      )}

      
      <div className="order-workspace">

        {/* LEFT: MENU */}

        <section className="order-menu-panel">

          <div className="order-page-header">

            <button
              type="button"
              className="order-back-button"
              onClick={onBack}
            >
              <ArrowLeft size={16} />
              Tables
            </button>

            <div className="order-title-info">
              <h2>Table {table.table_number}</h2>

              <span className="order-active-label">
                <i /> Order in progress
              </span>
            </div>

          </div>

          <div className="menu-search">
            <Search size={17} />
            <input
              placeholder="Search menu items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="menu-category-list">

            <button
              className={categoryId === "all" ? "selected" : ""}
              onClick={() => setCategoryId("all")}
            >
              All Items
            </button>

            {categories.filter((c) => c.is_active).map((category) => (
              <button
                key={category.id}
                className={
                  String(categoryId) === String(category.id)
                    ? "selected"
                    : ""
                }
                onClick={() => setCategoryId(category.id)}
              >
                {category.name}
              </button>
            ))}

          </div>

          <div className="order-menu-items">

            {filteredItems.length === 0 ? (
              <div className="order-no-items">
                No menu items found.
              </div>
            ) : (
              filteredItems.map((item) => (
                <button
                  type="button"
                  className="order-menu-item"
                  key={item.id}
                  onClick={() => addItem(item)}
                  disabled={saving}
                >
                  <div className="order-food-details">
                    <strong>{item.name}</strong>
                    <span>â‚¹{Number(item.price).toFixed(2)}</span>
                  </div>
                </button>
              ))
            )}

          </div>
        </section>

        {/* RIGHT: BILLING PANEL */}

        <section className="order-bill-panel">

          <div className="current-order-header">
            <h3>Current Order</h3>

            <span className="current-order-count">
              {totalQuantity} {totalQuantity === 1 ? "Item" : "Items"}
            </span>
          </div>

          <div className="bill-items-heading">
            <span>Item</span>
            <span>Qty / Amount</span>
          </div>

          
<div className="bill-items-list">

  {orderItems.length === 0 ? (

    <div className="empty-bill">
      <ShoppingBag size={30} />
      <strong>No items added</strong>
      <p>Select menu items to start this order.</p>
    </div>

  ) : (

    <>

      {/* SAVED KOT BATCHES */}

      {(order.kot_batches || []).map((batch) => (

        <div className="kot-batch-card" key={batch.id}>

          <div className="kot-batch-header">

  <div className="kot-header-info">
    <strong>KOT #{batch.kot_number}</strong>

    <span>
      {batch.created_at
        ? new Date(batch.created_at).toLocaleString(
            "en-IN",
            {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: true
            }
          )
        : ""}
    </span>
  </div>

  <button
    type="button"
    className="kot-cancel-button"
    onClick={() => cancelKot(batch)}
    disabled={saving || savingKot || settling}
    title={`Cancel KOT #${batch.kot_number}`}
  >
    <X size={14} />
    Cancel KOT
  </button>

</div>

          <div className="kot-batch-items">

            {batch.items.map((item) =>
              renderKotItem(item)
            )}

          </div>

        </div>

      ))}

      {/* NEW ITEMS NOT YET SAVED */}

      {(order.pending_items || []).length > 0 && (

        <div className="kot-batch-card pending-kot-card">

          <div className="kot-batch-header">
            <strong>New Items</strong>
            <span>Not Saved</span>
          </div>

          <div className="kot-batch-items">

            {order.pending_items.map((item) =>
              renderKotItem(item)
            )}

          </div>

        </div>

      )}

    </>

  )}

</div>


          {/* BILL SUMMARY AND ACTIONS */}

          <div className="bill-fixed-footer">

            <div className="bill-summary">

              <div className="bill-discount-round-row">

                {/* DISCOUNT */}

                <div className="bill-discount-field">
                  <label htmlFor="bill-discount">
                    Discount (â‚¹)
                  </label>

                  <input
                    id="bill-discount"
                    type="number"
                    min="0"
                    max={subtotal}
                    step="0.01"
                    value={discount}
                    onBlur={saveBillingDetails}
                    onChange={(e) => setDiscount(e.target.value)}
                    disabled={settling || orderItems.length === 0}
                  />
                </div>

                {/* ROUND OFF */}

                <div className="bill-roundoff-field">

                  <div className="bill-roundoff-label-row">

                    <label htmlFor="bill-roundoff">
                      Round Off (â‚¹)
                    </label>

                    <button
                      type="button"
                      className={`roundoff-toggle ${
                        roundOffEnabled ? "active" : "inactive"
                      }`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={toggleRoundOff}
                      disabled={settling || orderItems.length === 0}
                      aria-pressed={roundOffEnabled}
                    >
                      {roundOffEnabled ? "ON" : "OFF"}
                    </button>

                  </div>

                  <input
                    id="bill-roundoff"
                    type="number"
                    min="0"
                    step="0.01"
                    onBlur={saveBillingDetails}
                    value={
                      !roundOffEnabled
                        ? "0.00"
                        : roundOffInput === null
                          ? suggestedRoundOff.toFixed(2)
                          : roundOffInput
                    }
                    onChange={(e) => setRoundOffInput(e.target.value)}
                    disabled={
                      !roundOffEnabled ||
                      settling ||
                      orderItems.length === 0
                    }
                  />

                </div>

              </div>

              <div className="bill-grand-total">
                <span>Total Amount</span>
                <strong>â‚¹{total.toFixed(2)}</strong>
              </div>

            </div>

            {/* PAYMENT METHOD */}

            <div className="payment-section">
              <h4>Payment Method</h4>

              <div className="payment-method-options">

                {["Cash", "UPI", "Card", "Other"].map((method) => (
                  <button
                    type="button"
                    key={method}
                    className={
                      paymentMethod === method ? "selected" : ""
                    }
                    onClick={() => setPaymentMethod(method)}
                  >
                    {method === "Cash" && "ðŸ’µ"}
                    {method === "UPI" && "ðŸ“±"}
                    {method === "Card" && "ðŸ’³"}
                    {method === "Other" && ""}

                    {method}
                  </button>
                ))}

              </div>
            </div>

            {/* ACTION BUTTONS */}

            <div className="bill-action-buttons">

              <button
                type="button"
                className="bill-action cancel-action"
                onClick={cancelOrder}
                disabled={settling}
              >
                <X size={18} />
                Cancel
              </button>

              <button
                type="button"
                className="bill-action settle-action"
                onClick={settleBill}
                disabled={
                  settling || saving || orderItems.length === 0
                }
              >
                {settling ? (
                  <LoaderCircle size={18} className="spin-icon" />
                ) : (
                  <CheckCircle size={18} />
                )}
                Settle
              </button>

              <button
                type="button"
                className="bill-action print-action"
                onClick={printBill}
                disabled={orderItems.length === 0}
              >
                <Printer size={18} />
                Print Bill
              </button>

<button
  type="button"
  className="bill-action save-action"
  onClick={saveKot}
  disabled={
    savingKot ||
    saving ||
    settling ||
    orderItems.length === 0 ||
    (order.pending_items || []).length === 0
  }
>
  {savingKot ? (
    <LoaderCircle
      size={17}
      className="spin-icon"
    />
  ) : (
    <Save size={17} />
  )}

  {savingKot ? "Saving..." : "Save KOT"}
</button>


            </div>

          </div>
        </section>
      </div>
    </div>
  );
}

