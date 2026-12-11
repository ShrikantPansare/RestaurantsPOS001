
import {
  LayoutDashboard,
  ShoppingCart,
  Utensils,
  NotebookTabs,
  Receipt,
  Package,
  Wallet,
  ChartNoAxesCombined,
  Palette,
  Settings,
  LockKeyhole,
  LogOut,
} from "lucide-react";

const menuItems = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "new-order",
    label: "New Order",
    icon: ShoppingCart,
  },
  {
    id: "tables",
    label: "Tables",
    icon: Utensils,
  },
  {
    id: "menu-management",
    label: "Menu Management",
    icon: NotebookTabs,
  },
  {
    id: "bills",
    label: "Bills & Payments",
    icon: Receipt,
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: Package,
  },
  {
    id: "expenses",
    label: "Expenses",
    icon: Wallet,
  },
  {
    id: "sales",
    label: "Sales & Reports",
    icon: ChartNoAxesCombined,
    locked: true,
  },
  {
    id: "branding",
    label: "Restaurant Branding",
    icon: Palette,
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
  },
];

export default function Sidebar({
  activePage,
  onNavigate,
  restaurantName,
  logoUrl,
  onLogout,
}) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        {logoUrl ? (
          <img src={logoUrl} alt="Restaurant logo" />
        ) : (
          <div className="brand-placeholder">R</div>
        )}

        <div>
          <strong>{restaurantName || "Restaurant POS"}</strong>
          <small>Management System</small>
        </div>
      </div>

      <div className="sidebar-label">MAIN MENU</div>

      <nav className="sidebar-navigation">
        {menuItems.map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${
                activePage === item.id ? "active" : ""
              }`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={19} />

              <span>{item.label}</span>

              {item.locked && (
                <LockKeyhole
                  size={14}
                  className="lock-icon"
                />
              )}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        className="logout-button"
        onClick={onLogout}
      >
        <LogOut size={18} />
        <span>Logout</span>
      </button>
    </aside>
  );
}
