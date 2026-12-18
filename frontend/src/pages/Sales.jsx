
import { useEffect, useState } from "react";
import { salesApi } from "../services/api";
import "./Sales.css";

function todayString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function formatDate(value) {
  if (!value) return "-";

  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

export default function Sales({ onLock, branding, businessDate, setSelectedBusinessDate, }) {
  const [period, setPeriod] = useState(null);
  const reportDate = businessDate;
  const [report, setReport] = useState(null);
  const [selectedBill, setSelectedBill] = useState(null);
  const [customStartDate, setCustomStartDate] = useState(
  businessDate || todayString()
);
const [customEndDate, setCustomEndDate] = useState(
  businessDate || todayString()
);

  const [loading, setLoading] = useState(false);
  const [billLoading, setBillLoading] = useState(false);
  const [error, setError] = useState("");

  const periodLabels = {
    daily: "Daily Report",
    weekly: "Weekly Report",
    monthly: "Monthly Report",
    custom: "Custom Date Range Report"
  };

  async function loadReport(selectedPeriod, selectedDate = reportDate) {
    setLoading(true);
    setError("");
    setReport(null);

    try {
      const response = await salesApi.get(
        `/sales/reports/${selectedPeriod}`,
        {
          params: {
            report_date: selectedDate
          }
        }
      );

      setReport(response.data);
    } catch (err) {
      if (
        err.response?.status === 401 ||
        err.response?.status === 403
      ) {
        onLock();
        return;
      }

      setError(
        err.response?.data?.detail ||
        "Unable to load sales report."
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadCustomReport() {
  if (!customStartDate || !customEndDate) {
    setError("Please select both dates.");
    return;
  }

  if (customStartDate > customEndDate) {
    setError("From Date cannot be after To Date.");
    return;
  }

  setLoading(true);
  setError("");
  setReport(null);

  try {
    const response = await salesApi.get(
      "/sales/custom-range",
      {
        params: {
          start_date: customStartDate,
          end_date: customEndDate
        }
      }
    );

    setReport(response.data);
  } catch (err) {
    if (
      err.response?.status === 401 ||
      err.response?.status === 403
    ) {
      onLock();
      return;
    }

    setError(
      err.response?.data?.detail ||
      "Unable to load custom sales report."
    );
  } finally {
    setLoading(false);
  }
}

  useEffect(() => {
  if (period && period !== "custom" && reportDate) {
    loadReport(period, reportDate);
  }
}, [period, reportDate]);

  async function showBill(orderId) {
    setBillLoading(true);
    setSelectedBill(null);
    setError("");

    try {
      const response = await salesApi.get(
        `/sales/orders/${orderId}`
      );

      setSelectedBill(response.data);
    } catch (err) {
      if (
        err.response?.status === 401 ||
        err.response?.status === 403
      ) {
        onLock();
        return;
      }

      setError(
        err.response?.data?.detail ||
        "Unable to load bill details."
      );
    } finally {
      setBillLoading(false);
    }
  }

  function exportReportCsv() {
    if (!report || !report.bills) return;

    const headers = [
      "Bill Number",
      "Order Date",
      "Payment Time",
      "Table Number",
      "Items Sold",
      "Items Count",
      "Subtotal",
      "Discount",
      "Round Off",
      "Tax",
      "Total Amount",
      "Payment Method",
      "Payment Date"
    ];

    const escapeCsv = (value) => {
      let text = String(value ?? "");

      // Prevent spreadsheet formula injection in text fields
      if (/^[\t\r =+\-@]/.test(text)) {
        text = "'" + text;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = report.bills.map((bill) => [
      bill.bill_number,
      bill.date,
      bill.time,
      bill.table,
      bill.items_sold,
      bill.items_count,
      bill.subtotal,
      bill.discount,
      bill.round_off,
      bill.tax,
      bill.total,
      bill.payment_method,
      bill.payment_date
    ]);

    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((row) => row.map(escapeCsv).join(","))
        .join("\r\n");

    const blob = new Blob(
      [csvContent],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download =
      `sales-${period}-${report.start_date}-to-${report.end_date}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printBill() {
    window.print();
  }

  function goBack() {
    setPeriod(null);
    setReport(null);
    setSelectedBill(null);
    setError("");
  }

  // =====================================
  // CUSTOMER BILL DETAILS
  // =====================================

  if (selectedBill) {
    return (
      <div className="sales-page">

        <div className="sales-topbar no-print">

          <button
            className="sales-back-btn"
            onClick={() => setSelectedBill(null)}
          >
            ← Back to Report
          </button>

          <button
            className="sales-print-btn"
            onClick={printBill}
          >
            Print Bill
          </button>

        </div>

        <div className="sales-bill" id="printable-bill">

          <div className="bill-heading">
            <h2>{branding?.restaurant_name || "Restaurant"}</h2>

            <p className="bill-number">
              Bill No: {selectedBill.bill_number}
            </p>

            <p>
              {selectedBill.date} · {selectedBill.time}
            </p>
          </div>

          <div className="bill-info">
            <span>Table</span>
            <strong>{selectedBill.table}</strong>
          </div>

          <div className="sales-bill-items">

            <div className="sales-bill-row sales-bill-header">
              <span>Item</span>
              <span>Qty</span>
              <span>Price</span>
              <span>Total</span>
            </div>

            {selectedBill.items.map((item, index) => (
              <div className="sales-bill-row" key={index}>
                <span>{item.item_name}</span>
                <span>{item.quantity}</span>
                <span>{money(item.unit_price)}</span>
                <span>{money(item.line_total)}</span>
              </div>
            ))}

          </div>

          <div className="bill-total-section">

  <div>
    <span>Subtotal</span>
    <strong>{money(selectedBill.subtotal)}</strong>
  </div>

  <div>
    <span>Discount</span>
    <strong>{money(selectedBill.discount)}</strong>
  </div>

  <div>
    <span>Round Off</span>
    <strong>{money(selectedBill.round_off)}</strong>
  </div>

  <div>
    <span>Tax</span>
    <strong>{money(selectedBill.tax)}</strong>
  </div>

  <div className="bill-final-total">
    <span>Grand Total</span>
    <strong>{money(selectedBill.total)}</strong>
  </div>

</div>

          <div className="bill-payment-info">
            <span>Payment Method</span>
            <strong>{selectedBill.payment_method}</strong>
          </div>

          <p className="bill-thank-you">
            Thank you! Visit Again.
          </p>

        </div>

      </div>
    );
  }

  // =====================================
  // DAILY / WEEKLY / MONTHLY REPORT
  // =====================================

  if (period) {
    return (
      <div className="sales-page">

        <div className="sales-heading-row">

          <div>
            <button
              className="sales-back-btn"
              onClick={goBack}
            >
              ← Back to Sales
            </button>

            <h2>{periodLabels[period]}</h2>

            <p>
              View your restaurant sales and payment details.
            </p>
          </div>

          <button
            className="sales-lock-btn"
            onClick={onLock}
          >
            🔒 Lock Sales
          </button>

        </div>

        {error && (
          <div className="sales-error">
            {error}
          </div>
        )}

        {/* TOTAL SALES + DATE FILTER */}

        <div className="sales-summary-row">

          {report && (
            <div className="sales-total-card">

              <div>
                <span>Total Sales</span>

                <h1>{money(report.total_sales)}</h1>

                <small>
                  {formatDate(report.start_date)}

                  {report.start_date !== report.end_date &&
                    ` — ${formatDate(report.end_date)}`}
                </small>
              </div>

              <div className="sales-total-icon">
                ₹
              </div>

            </div>
          )}

          <div className="sales-filter">

  {period === "custom" ? (
    <>
      <div>
        <label htmlFor="custom-start-date">
          From Date
        </label>

        <input
          id="custom-start-date"
          type="date"
          value={customStartDate}
          onChange={(e) => setCustomStartDate(e.target.value)}
          max={todayString()}
        />
      </div>

      <div>
        <label htmlFor="custom-end-date">
          To Date
        </label>

        <input
          id="custom-end-date"
          type="date"
          value={customEndDate}
          onChange={(e) => setCustomEndDate(e.target.value)}
          min={customStartDate}
          max={todayString()}
        />
      </div>

      <button
        className="sales-export-btn"
        onClick={loadCustomReport}
        disabled={loading || !customStartDate || !customEndDate}
      >
        Search
      </button>
    </>
  ) : (
    <>
      <label htmlFor="report-date">
        Select Date
      </label>

      <input
        id="report-date"
        type="date"
        value={reportDate}
        onChange={(e) => setSelectedBusinessDate(e.target.value)}
        max={todayString()}
      />
    </>
  )}

</div>

        </div>

        {/* REPORT LOADING */}

        {loading ? (
          <div className="sales-loading">
            Loading report...
          </div>
        ) : report ? (
          <>

            {/* PAYMENT STATISTICS */}

            <div className="sales-stats-grid">

              <div className="sales-stat-card">
                <span>Cash Collection</span>
                <h3>{money(report.payment_summary.cash)}</h3>
              </div>

              <div className="sales-stat-card">
                <span>UPI Collection</span>
                <h3>{money(report.payment_summary.upi)}</h3>
              </div>

              <div className="sales-stat-card">
                <span>Card Collection</span>
                <h3>{money(report.payment_summary.card)}</h3>
              </div>
              <div className="sales-stat-card">
                <span>Other Collection</span>
                <h3>{money(report.payment_summary.other)}</h3>
              </div>

              <div className="sales-stat-card">
                <span>Total Bills</span>
                <h3>{report.total_bills}</h3>
              </div>

            </div>

            {/* BILLS PANEL */}

            <div className="sales-bills-panel">

              <div className="sales-bills-heading">

                <div>
                  <h3>
                    {period === "daily"
  ? "Today's Bills"
  : period === "custom"
    ? "Bills in Selected Date Range"
    : "Bills"}
                  </h3>

                  <p>
                    Completed and paid orders
                  </p>
                </div>

                <div className="sales-bills-actions">

                  <span>
                    {report.total_bills} Bills
                  </span>

                  <button
                    className="sales-export-btn"
                    onClick={exportReportCsv}
                    disabled={!report.bills || report.bills.length === 0}
                  >
                    ↓ Export CSV
                  </button>

                </div>

              </div>

              {/* BILLS TABLE */}

              <div className="sales-table-wrapper">

                <table className="sales-table">

                  <thead>
                    <tr>
                      <th>Bill</th>
                      <th>Date</th>
                      <th>Table</th>
                      <th>Items</th>
                      <th>Payment</th>
                      <th>Total</th>
                      <th>Order</th>
                    </tr>
                  </thead>

                  <tbody>

                    {report.bills.length > 0 ? (
                      report.bills.map((bill) => (
                        <tr key={bill.order_id}>

                          <td className="bill-number">
                            {bill.bill_number}
                          </td>

                          <td>
                            {formatDate(bill.date)}
                          </td>

                          <td>
                            {bill.table}
                          </td>

                          <td>
                            {bill.items_count} items
                          </td>

                          <td>
                            <span
                              className={`payment-badge ${bill.payment_method.toLowerCase()}`}
                            >
                              {bill.payment_method}
                            </span>
                          </td>

                          <td className="bill-amount">
                            {money(bill.total)}
                          </td>

                          <td>
                            <button
                              className="show-order-btn"
                              onClick={() => showBill(bill.order_id)}
                            >
                              Show Order
                            </button>
                          </td>

                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="7" className="sales-empty">
                          No completed bills found for this period.
                        </td>
                      </tr>
                    )}

                  </tbody>

                </table>

              </div>

            </div>

          </>
        ) : null}

        {billLoading && (
          <div className="sales-loading">
            Loading bill details...
          </div>
        )}

      </div>
    );
  }

  // =====================================
  // MAIN SALES PAGE
  // =====================================

  return (
    <div className="sales-page">

      <div className="sales-heading-row">

        <div>
          <h2>Sales & Reports</h2>

          <p>
            Track your restaurant revenue and payment collections.
          </p>
        </div>

        <button
          className="sales-lock-btn"
          onClick={onLock}
        >
          🔒 Lock Sales
        </button>

      </div>

      <div className="sales-report-grid">

        {[
          {
            key: "daily",
            title: "Daily Reports",
            description: "View today's sales, payments and bills",
            icon: "📅"
          },
          {
            key: "weekly",
            title: "Weekly Reports",
            description: "View this week's sales and collections",
            icon: "📊"
          },
          {
            key: "monthly",
            title: "Monthly Reports",
            description: "View monthly revenue and bill history",
            icon: "📈"
          },
          {
            key: "custom",
            title: "Custom Date Range",
            description: "Search sales between any two dates",
            icon: "📆"
          }
        ].map((item) => (
          <button
            className="sales-report-card"
            key={item.key}
            onClick={() => setPeriod(item.key)}
          >

            <span className="sales-card-icon">
              {item.icon}
            </span>

            <span className="sales-card-title">
              {item.title}
            </span>

            <span className="sales-card-description">
              {item.description}
            </span>

            <span className="sales-card-link">
              View Report →
            </span>

          </button>
        ))}

      </div>

    </div>
  );
}
