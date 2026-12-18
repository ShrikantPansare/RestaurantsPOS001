
import { useEffect, useRef, useState } from "react";

import {
  Home,
  Menu as MenuIcon,
  LayoutDashboard,
  ShoppingCart,
  Utensils,
  NotebookTabs,
  Package,
  Wallet,
  ChartNoAxesCombined,
  Palette,
  Settings,
  LockKeyhole,
  LogOut,
  UserCircle,
  ChevronDown,
} from "lucide-react";

const menuItems = [
  /* { id: "dashboard", label: "Dashboard", icon: LayoutDashboard }, */
  { id: "new-order", label: "New Order", icon: ShoppingCart },
  { id: "menu-management", label: "Menu Management", icon: NotebookTabs },
  { id: "inventory", label: "Inventory", icon: Package },
  { id: "expenses", label: "Expenses", icon: Wallet },
  {
    id: "sales",
    label: "Sales & Reports",
    icon: ChartNoAxesCombined,
    locked: true,
  },
  { id: "branding", label: "Restaurant Branding", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function Header({
  user,
  pageTitle,
  activePage,
  onNavigate,
  restaurantName,
  logoUrl,
  onLogout,
  selectedBusinessDate,
  setSelectedBusinessDate,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function selectPage(page) {
    onNavigate(page);
    setMenuOpen(false);
  }

 /* function getLocalDate() {
    const date = new Date();

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }
*/
  const homeActive =
    activePage === "tables" ||
    activePage === "new-order";

  return (
    <header className="app-header">

      {/* Restaurant Branding */}
      <div className="navbar-brand">
        {logoUrl ? (
          <img src={logoUrl} alt="Restaurant logo" />
        ) : (
          <div className="navbar-brand-placeholder">
            {restaurantName?.charAt(0)?.toUpperCase() || "R"}
          </div>
        )}

        <div className="navbar-brand-details">
          <strong>{restaurantName || "Restaurant POS"}</strong>
          <small>Management System</small>
        </div>
      </div>

      {/* Navigation */}
      <div className="navbar-actions">

        {/* Home Button */}
        <button
          type="button"
          className={`navbar-button ${
            homeActive ? "navbar-active" : ""
          }`}
          onClick={() => selectPage("tables")}
        >
          <Home size={17} />
          <span>Home</span>
        </button>

        {/* Menu Dropdown */}
        <div className="navbar-menu-wrapper" ref={menuRef}>

          <button
            type="button"
            className={`navbar-button menu-trigger ${
              menuOpen ? "navbar-active" : ""
            }`}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="true"
          >
            <MenuIcon size={18} />
            <span>Menu</span>

            <ChevronDown
              size={14}
              className={menuOpen ? "chevron-open" : ""}
            />
          </button>

          {menuOpen && (
            <div className="navbar-dropdown">

              <div className="dropdown-heading">
                <div>
                  <strong>Navigation Menu</strong>
                  <small>Manage your restaurant</small>
                </div>
              </div>

              <div className="dropdown-menu-grid">

                {menuItems.map((item) => {
                  const Icon = item.icon;

                  const isActive =
                    activePage === item.id ||
                    (item.id === "sales" &&
                      activePage === "sales-unlocked");

                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`dropdown-menu-item ${
                        isActive ? "dropdown-item-active" : ""
                      }`}
                      onClick={() => selectPage(item.id)}
                    >
                      <span className="dropdown-icon">
                        <Icon size={18} />
                      </span>

                      <span>{item.label}</span>

                      {item.locked && (
                        <LockKeyhole
                          size={13}
                          className="dropdown-lock"
                        />
                      )}
                    </button>
                  );
                })}

              </div>

              <div className="dropdown-footer">

                <div className="dropdown-user">
                  <UserCircle size={22} />

                  <div>
                    <strong>{user?.full_name || "User"}</strong>
                    <small>{user?.role || "Staff"}</small>
                  </div>
                </div>

                <button
                  type="button"
                  className="dropdown-logout"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  <LogOut size={17} />
                  Logout
                </button>

              </div>

            </div>
          )}

        </div>

        {/* Date */}
        {/* Business Date */}
<div className="navbar-date">
  <span>📅</span>

  <input
    type="date"
    value={selectedBusinessDate}
    onChange={(e) => setSelectedBusinessDate(e.target.value)}
    aria-label="Select business date"
  />
</div>

      </div>
    </header>
  );
}
