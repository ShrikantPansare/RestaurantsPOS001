
import { useEffect, useMemo, useState } from "react";

import Confetti from "react-confetti";

import {
  Plus,
  ShoppingBag,
  Search,
  CheckCircle,
  LoaderCircle,
  Printer,
  X,
  ArrowLeft,
} from "lucide-react";

import api from "../services/api";

const API_ORIGIN = "http://127.0.0.1:8000";

export default function Order({ table, onBack, onOrderSettled }) {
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

  async function loadOrder(orderId) {
    const response = await api.get(`/orders/${orderId}`);
    setOrder(response.data);
    return response.data;
  }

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

      if (table.status === "Occupied" && table.active_order_id) {
        await loadOrder(table.active_order_id);
      } else {
        const response = await api.post(`/orders/table/${table.id}`);

        
        const orderId =
    response.data?.order?.id ??
    response.data?.order_id ??
    response.data?.id;



        if (!orderId) {
          throw new Error("Order ID was not returned by the server.");
        }

        await loadOrder(orderId);
      }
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

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      const categoryMatch =
        categoryId === "all" ||
        String(item.category_id) === String(categoryId);

      const searchMatch = item.name
        .toLowerCase()
        .includes(search.toLowerCase());

      return item.is_available && categoryMatch && searchMatch;
    });
  }, [menuItems, categoryId, search]);

 const orderItems = order?.items || [];

const subtotal = orderItems.reduce(
  (sum, item) =>
    sum + Number(item.line_total || 0),
  0
);

const total = subtotal;

  const totalQuantity = orderItems.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

 
async function addItem(menuItem) {
  if (!order?.id || saving) return;

  setSaving(true);
  setError("");
  setNotice("");

  try {
    const existingItem = orderItems.find(
      (item) => Number(item.menu_item_id) === Number(menuItem.id)
    );

    let response;

    if (existingItem) {
      response = await api.put(
        `/orders/${order.id}/items/${existingItem.id}`,
        { quantity: existingItem.quantity + 1 }
      );
    } else {
      response = await api.post(`/orders/${order.id}/items`, {
        menu_item_id: menuItem.id,
        quantity: 1,
      });
    }

    // Immediately update the order using the API response.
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


  // Save KOT: order items are already persisted by the existing API.
 

  // Close the order workspace without deleting the saved draft.
  function cancelOrder() {
    const confirmed = window.confirm(
      "Close this order? Your saved items will remain on this table."
    );

    if (confirmed) {
      onBack();
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);
  }

  // Generate a printable customer receipt.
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
        <td>₹${Number(item.unit_price).toFixed(2)}</td>
        <td>₹${Number(item.line_total).toFixed(2)}</td>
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

          <div class="total">
            <span>Grand Total</span>
            <span>₹${total.toFixed(2)}</span>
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

 
async function settleBill() {
  if (!order?.id || orderItems.length === 0 || settling) return;

  setSettling(true);
  setError("");

  try {
    await api.post(`/payments/orders/${order.id}/settle`, {
      payment_method: paymentMethod.toLowerCase(),
    });

    // Show celebration animation
    setShowCelebration(true);

    // Redirect to Tables after 1.5 seconds
    setTimeout(() => {
      onOrderSettled();
    }, 1100);

  } catch (err) {
    setError(
      err.response?.data?.detail || "Unable to settle the bill."
    );
  } finally {
    setSettling(false);
  }
}
 async function addTableFromOrder() {
  const newTableNumber = window.prompt(
    "Enter new table number (e.g. 03):"
  );

  if (!newTableNumber?.trim()) return;

  try {
    await api.post("/tables/", {
      table_number: newTableNumber.trim(),
    });

    setNotice(`Table ${newTableNumber.trim()} added successfully.`);
    setError("");
  } catch (err) {
    setError(
      err.response?.data?.detail || "Unable to add table."
    );
  }
}

  function getImageUrl(path) {
    if (!path) return null;
    if (path.startsWith("http")) return path;

    return `${API_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
  }

  if (loading) {
    return (
      <div className="order-loading">
        <LoaderCircle size={30} />
        <p>Opening table and loading menu...</p>
      </div>
    );
  }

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

      {/* ORDER HEADER */}





      {error && (
        <div className="tables-alert error order-alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="tables-alert success order-alert">
          {notice}
        </div>
      )}

      {/* TWO-PANEL WORKSPACE */}

      <div className="order-workspace">

        {/* LEFT: MENU */}

        <section className="order-menu-panel">
          {/* TABLE HEADER */}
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

          {/* ONLY THIS GRID SCROLLS */}

          <div className="order-menu-items">
                {filteredItems.length === 0 ? (
    <div className="order-no-items">
      No menu items found.
    </div>
  ) : (
    filteredItems.map(item => (
      <button
        type="button"
        className="order-menu-item"
        key={item.id}
        onClick={() => addItem(item)}
        disabled={saving}
      >
        

        <div className="order-food-details">
          <strong>{item.name}</strong>
          <span>₹{Number(item.price).toFixed(2)}</span>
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


          {/* ONLY THE ITEM LIST SCROLLS */}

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
      

      {orderItems.map(item => (
        <div className="pending-item-row" key={item.id}>

          <span className="pending-item-name">
            {item.item_name}
          </span>

          <div className="pending-item-actions">

            <div className="quantity-control">
              <button
                onClick={() => changeQuantity(item, -1)}
                disabled={saving}
              >
                −
              </button>

              <strong>{item.quantity}</strong>

              <button
                onClick={() => changeQuantity(item, 1)}
                disabled={saving}
              >
                +
              </button>
            </div>

            <strong className="pending-item-price">
              ₹{Number(item.line_total).toFixed(2)}
            </strong>

          </div>

        </div>
      ))}
    </>
  )}

</div>

          {/* FIXED BILL SUMMARY AND ACTIONS */}

          <div className="bill-fixed-footer">

            <div className="bill-summary">
                <div className="bill-grand-total">
                  <span>Total Amount</span>
                  <strong>₹{total.toFixed(2)}</strong>
                </div>

            </div>

           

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
        {method === "Cash" && "💵"}
        {method === "UPI" && "📱"}
        {method === "Card" && "💳"}
        {method === "Other" && ""}

        {method}
      </button>
    ))}
  </div>

            </div>

            {/* FOUR COMPACT ACTION BUTTONS */}

            
{/* THREE ACTION BUTTONS */}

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
    disabled={settling || saving || orderItems.length === 0}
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

</div>


          </div>
        </section>
      </div>
    </div>
  );
}
