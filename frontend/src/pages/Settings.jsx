
import { useState } from "react";
import {
  RotateCcw,
  Trash2,
  AlertTriangle,
  CheckCircle,
  X,
  Loader2,
} from "lucide-react";
import api from "../services/api";
import "./Settings.css";

export default function Settings() {
  const [confirmAction, setConfirmAction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const actions = {
    sales: {
      title: "Reset All Sales",
      description:
        "This will permanently delete all sales records. Your menu items and inventory will not be deleted.",
      endpoint: "/settings/reset-sales",
      buttonText: "Reset Sales",
    },
    menu: {
      title: "Reset All Menu Items",
      description:
        "This will permanently remove all menu items. This action cannot be undone.",
      endpoint: "/settings/reset-menu",
      buttonText: "Reset Menu",
    },
  };

  const handleReset = async () => {
    if (!confirmAction) return;

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const action = actions[confirmAction];
      const response = await api.delete(action.endpoint);

      setMessage(
        response.data?.message || `${action.title} completed successfully.`
      );
      setConfirmAction(null);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to complete the operation. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="settings-page">
      <div className="settings-heading">
        <div>
          <h2>Settings</h2>
          <p>Manage your restaurant data.</p>
        </div>
      </div>

      {message && (
        <div className="settings-alert success">
          <CheckCircle size={18} />
          <span>{message}</span>
          <button onClick={() => setMessage("")}>
            <X size={17} />
          </button>
        </div>
      )}

      {error && (
        <div className="settings-alert error">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}

      <div className="settings-section">
       

        <div className="settings-card">
          <div className="settings-card-icon sales-icon">
            <RotateCcw size={23} />
          </div>

          <div className="settings-card-content">
            <h4>Reset All Sales</h4>
            <p>
              Delete all sales records from the system. Menu items, inventory,
              and other restaurant settings will remain unchanged.
            </p>
          </div>

          <button
            className="settings-reset-button"
            onClick={() => setConfirmAction("sales")}
          >
            Reset Sales
          </button>
        </div>

        <div className="settings-card">
          <div className="settings-card-icon menu-icon">
            <Trash2 size={23} />
          </div>

          <div className="settings-card-content">
            <h4>Reset All Menu Items</h4>
            <p>
              Permanently delete all menu items from your restaurant menu.
              Other restaurant settings will remain unchanged.
            </p>
          </div>

          <button
            className="settings-reset-button"
            onClick={() => setConfirmAction("menu")}
          >
            Reset Menu
          </button>
        </div>
      </div>

      {confirmAction && (
        <div className="settings-confirm-overlay">
          <div className="settings-confirm-modal">
            <div className="settings-confirm-icon">
              <AlertTriangle size={28} />
            </div>

            <button
              className="settings-modal-close"
              onClick={() => setConfirmAction(null)}
              disabled={loading}
            >
              <X size={19} />
            </button>

            <h3>{actions[confirmAction].title}?</h3>

            <p>{actions[confirmAction].description}</p>

            <p className="settings-warning-text">
              This operation is permanent and cannot be undone.
            </p>

            <div className="settings-confirm-actions">
              <button
                className="settings-cancel-button"
                onClick={() => setConfirmAction(null)}
                disabled={loading}
              >
                Cancel
              </button>

              <button
                className="settings-confirm-button"
                onClick={handleReset}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 size={17} className="settings-spinner" />
                    Processing...
                  </>
                ) : (
                  actions[confirmAction].buttonText
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
