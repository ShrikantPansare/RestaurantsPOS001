import { useEffect, useState, useRef } from "react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Branding from "./pages/Branding";
import Tables from "./pages/Tables";
import Order from "./pages/Orders";
import Sales from "./pages/Sales";
import Header from "./components/Header";
import api from "./services/api";
import MenuManagement from "./pages/MenuManagement";
import Expenses from "./pages/Expenses";
import Inventory from "./pages/Inventory";
import Settings from "./pages/Settings";

const pageTitles = {
  dashboard: "Dashboard",
  "new-order": "New Order",
  tables: "Tables",
  "menu-management": "Menu Management",
  bills: "Bills & Payments",
  inventory: "Inventory",
  expenses: "Expenses",
  sales: "Sales & Reports",
  "sales-unlocked": "Sales & Reports",
  branding: "Restaurant Branding",
  settings: "Settings",
};

function MainApplication({ user, onLogout }) {
  const [activePage, setActivePage] = useState("tables");
  const [selectedTable, setSelectedTable] = useState(null);
  const [selectedBusinessDate, setSelectedBusinessDate] = useState(
  () =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
);
  const [showBusinessDatePrompt, setShowBusinessDatePrompt] =
    useState(false);

  const [businessDateDraft, setBusinessDateDraft] =
    useState(selectedBusinessDate);

  const businessDatePromptChecked = useRef(false);

  const [branding, setBranding] = useState({
    restaurant_name: "Restaurant POS",
    logo_url: null,
    primary_color: "#176B4C",
    secondary_color: "#E3F2E9",
    background_color: "#F5F6F3",
  });

  const [passcode, setPasscode] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [logoVersion, setLogoVersion] = useState(Date.now());
  

  useEffect(() => {
    api.get("/restaurant/branding")
      .then((response) => {
        setBranding(response.data);
      })
      .catch((error) => {
        if (error.response?.status === 401) {
          onLogout();
        }
      });
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--primary",
      branding.primary_color
    );

    document.documentElement.style.setProperty(
      "--secondary",
      branding.secondary_color
    );

    document.documentElement.style.setProperty(
      "--app-background",
      branding.background_color
    );
  }, [branding]);

  function navigateTo(page) {
    setUnlockError("");
    setPasscode("");

    if (page === "sales") {
      sessionStorage.removeItem("sales_access_token");
    }

    if (page !== "new-order") {
      setSelectedTable(null);
    }

    setActivePage(page);
  }

  async function unlockSales(e) {
    e.preventDefault();

    setUnlocking(true);
    setUnlockError("");

    try {
      const response = await api.post(
        "/sales-security/unlock",
        { passcode }
      );

      sessionStorage.setItem(
        "sales_access_token",
        response.data.sales_access_token
      );

      setActivePage("sales-unlocked");
      setPasscode("");
    } catch (error) {
      setUnlockError(
        error.response?.data?.detail || "Unable to unlock sales"
      );
    } finally {
      setUnlocking(false);
    }
  }

function handleInitialTablesLoaded(tableData) {
  if (businessDatePromptChecked.current) return;

  businessDatePromptChecked.current = true;

  const activeTables = tableData.filter(
    (table) => table.is_active
  );

  const allTablesEmpty =
    activeTables.length > 0 &&
    activeTables.every(
      (table) => table.status === "Available"
    );

  if (allTablesEmpty) {
    setBusinessDateDraft(selectedBusinessDate);
    setShowBusinessDatePrompt(true);
  }
}

function continueWithPreviousDate() {
  setShowBusinessDatePrompt(false);
}

function changeDateAndContinue() {
  if (!businessDateDraft) return;

  setSelectedBusinessDate(businessDateDraft);
  setShowBusinessDatePrompt(false);
}

  
function renderPage() {
  if (activePage === "dashboard") {
    return (
      <Dashboard
        restaurantName={branding.restaurant_name}
        onNavigate={navigateTo}
      />
    );
  }

  if (activePage === "branding") {
    return (
      <Branding
        branding={branding}
        setBranding={setBranding}
        logoVersion={logoVersion}
        setLogoVersion={setLogoVersion}
      />
    );
  }

  if (activePage === "tables") {
    return (
      <Tables
        onSelectTable={(table) => {
          setSelectedTable(table);
          setActivePage("new-order");
        }}
        onInitialTablesLoaded={handleInitialTablesLoaded}
      />
    );
  }

  if (activePage === "menu-management") {
    return <MenuManagement />;
  }

  if (activePage === "inventory") {
    return <Inventory />;
  }

  if (activePage === "expenses") {
    return <Expenses />;
  }

  if (activePage === "new-order") {
    return selectedTable ? (
      <Order
        table={selectedTable}
        businessDate={selectedBusinessDate}
        onBack={() => navigateTo("tables")}
        onOrderSettled={() => {
          setSelectedTable(null);
          setActivePage("tables");
        }}
      />
    ) : (
      <Tables
        onSelectTable={(table) => {
          setSelectedTable(table);
          setActivePage("new-order");
        }}
        onInitialTablesLoaded={handleInitialTablesLoaded}
      />
    );
  }
  if (activePage === "settings") {
  return <Settings />;
}

  if (activePage === "sales") {
    return (
      <div className="unlock-panel">
        <div className="unlock-icon">ðŸ”’</div>
        <h2>Protected Sales & Reports</h2>
        <p>Enter your sales passcode to continue.</p>

        <form onSubmit={unlockSales}>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="Enter sales passcode"
            value={passcode}
            onChange={(e) =>
              setPasscode(e.target.value.replace(/\D/g, ""))
            }
            required
          />

          {unlockError && (
            <div className="error-message">{unlockError}</div>
          )}

          <button className="primary-button" disabled={unlocking}>
            {unlocking ? "Verifying..." : "Unlock Sales"}
          </button>
        </form>
      </div>
    );
  }

  if (activePage === "sales-unlocked") {
    return (
      <Sales
        branding={branding}
        businessDate={selectedBusinessDate}
        setSelectedBusinessDate={setSelectedBusinessDate}
        onLock={() => {
          sessionStorage.removeItem("sales_access_token");
          setActivePage("sales");
          setPasscode("");
          setUnlockError("");
        }}
      />
    );
  }

  const moduleDescriptions = {
    bills: "Manage customer bills, payments and payment history.",
    settings: "Manage restaurant details and application settings.",
  };

  return (
    <div className="dashboard-panel">
      <h2>{pageTitles[activePage] || "Dashboard"}</h2>
      <p>
        {moduleDescriptions[activePage] ||
          "This module will be developed in the upcoming stages."}
      </p>
    </div>
  );
}


  return (
    <div className="app-layout">
      <main className="main-content">

        <Header
          user={user}
          pageTitle={pageTitles[activePage] || "Dashboard"}
          activePage={activePage}
          onNavigate={navigateTo}
          selectedBusinessDate={selectedBusinessDate}
          setSelectedBusinessDate={setSelectedBusinessDate}
          restaurantName={branding.restaurant_name}
          logoUrl={
            branding.logo_url
              ? `${import.meta.env.VITE_API_URL}${branding.logo_url}?v=${logoVersion}`
              : null
          }
          onLogout={onLogout}
        />

        <div className="page-content">
  {renderPage()}
</div>

{showBusinessDatePrompt && (
  <div className="business-date-overlay">
    <div className="business-date-modal">

      <div className="business-date-modal-header">
        <h2>Select Business Date</h2>
      </div>

      <div className="business-date-modal-body">

        <p>
          All tables are empty. Choose how to continue your
          business date.
        </p>

        <input
          type="date"
          value={businessDateDraft}
          onChange={(e) =>
            setBusinessDateDraft(e.target.value)
          }
          className="business-date-picker"
        />

        <button
          type="button"
          className="business-date-previous-btn"
          onClick={continueWithPreviousDate}
        >
          Continue with Previous Date
        </button>

        <button
          type="button"
          className="business-date-change-btn"
          onClick={changeDateAndContinue}
          disabled={!businessDateDraft}
        >
          Change Date & Continue
        </button>

        <small>
          Choose whether to keep the previous business date
          or change it. No payment history export is performed.
        </small>

      </div>

    </div>
  </div>
)}

      </main>
    </div>
  );
}

export default function App() {
  const navigate = useNavigate();

  const [token, setToken] = useState(
    () => localStorage.getItem("access_token")
  );

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user"));
    } catch {
      return null;
    }
  });

  function handleLogin(data) {
    localStorage.setItem("access_token", data.access_token);
    localStorage.setItem("user", JSON.stringify(data.user));

    setToken(data.access_token);
    setUser(data.user);

    navigate("/");
  }

  function handleLogout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    sessionStorage.removeItem("sales_access_token");

    setToken(null);
    setUser(null);

    navigate("/login");
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          token ? (
            <Navigate to="/" replace />
          ) : (
            <Login onLogin={handleLogin} />
          )
        }
      />

      <Route
        path="/register"
        element={
          token ? (
            <Navigate to="/" replace />
          ) : (
            <Register onLogin={handleLogin} />
          )
        }
      />

      <Route
        path="*"
        element={
          token && user ? (
            <MainApplication
              user={user}
              onLogout={handleLogout}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  );
}

