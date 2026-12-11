import {
  ShoppingBag,
  Utensils,
  Clock,
  ClipboardList,
} from "lucide-react";

const dashboardCards = [
  {
    label: "Active Orders",
    value: "0",
    description: "Orders currently in progress",
    icon: ShoppingBag,
  },
  {
    label: "Occupied Tables",
    value: "0",
    description: "Tables currently occupied",
    icon: Utensils,
  },
  {
    label: "Pending KOT",
    value: "0",
    description: "Orders waiting for kitchen",
    icon: Clock,
  },
  {
    label: "Today's Orders",
    value: "0",
    description: "Total orders created today",
    icon: ClipboardList,
  },
];

export default function Dashboard({ onNavigate, restaurantName }) {
  return (
    <div className="dashboard-page">
      <div className="welcome-section">
        <div>
          <h1>Welcome to {restaurantName}</h1>
          <p>Here's your restaurant operations overview.</p>
        </div>

        <button
          className="primary-button quick-order"
          onClick={() => onNavigate("orders")}
        >
          + Create New Order
        </button>
      </div>

      <div className="dashboard-grid">
        {dashboardCards.map((card) => {
          const Icon = card.icon;

          return (
            <div className="dashboard-card" key={card.label}>
              <div className="dashboard-card-top">
                <span>{card.label}</span>
                <div className="dashboard-icon">
                  <Icon size={21} />
                </div>
              </div>

              <h2>{card.value}</h2>
              <p>{card.description}</p>
            </div>
          );
        })}
      </div>

      <div className="dashboard-panel">
        <h3>Quick Actions</h3>

        <div className="quick-actions">
          <button onClick={() => onNavigate("tables")}>
            Create New Order
          </button>

          <button onClick={() => onNavigate("tables")}>
            Manage Tables
          </button>

          <button onClick={() => onNavigate("menu-management")}>
            Manage Menu
          </button>

          <button onClick={() => onNavigate("kitchen")}>
            Kitchen Display
          </button>
        </div>
      </div>
    </div>
  );
}