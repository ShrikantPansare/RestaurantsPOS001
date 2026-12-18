import { useState } from "react";
import { Upload, Palette, Save } from "lucide-react";
import api from "../services/api";

const API_URL = import.meta.env.VITE_API_URL;

export default function Branding({ branding, setBranding, logoVersion, setLogoVersion }) {
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");


  function changeColor(field, value) {
    setBranding((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function handleLogoUpload(e) {
    const file = e.target.files?.[0];

    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      setError("Please select a logo smaller than 3 MB.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setUploading(true);
    setMessage("");
    setError("");

    try {
      const response = await api.post(
        "/restaurant/upload-logo",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );

      setBranding((previous) => ({
        ...previous,
        logo_url: response.data.logo_url,
        primary_color: response.data.primary_color,
        secondary_color: response.data.secondary_color,
        background_color: response.data.background_color,
      }));
      setLogoVersion(Date.now());

      setMessage("Logo uploaded and theme generated successfully.");
    } catch (err) {
      setError(
        err.response?.data?.detail || "Logo upload failed."
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function saveTheme() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      await api.put("/restaurant/branding", {
        primary_color: branding.primary_color,
        secondary_color: branding.secondary_color,
        background_color: branding.background_color,
      });

      setMessage("Your restaurant theme has been saved.");
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to save theme."
      );
    } finally {
      setSaving(false);
    }
  }

  const logoSrc = branding.logo_url
  ? `${API_URL}${branding.logo_url}?v=${logoVersion}`
  : null;

  return (
    <div className="branding-page">
      <div className="page-intro">
        <h1>Restaurant Branding</h1>
        <p>Personalise your restaurant's application appearance.</p>
      </div>

      <div className="branding-layout">
        <section className="settings-panel">
          <h3>Restaurant Logo</h3>
          <p className="muted-text">
            Upload your restaurant logo. We'll suggest a matching theme.
          </p>

          <div className="logo-preview">
            {logoSrc ? (
              <img src={logoSrc} alt="Restaurant logo preview" />
            ) : (
              <div className="empty-logo">
                <Upload size={30} />
                <span>No logo uploaded</span>
              </div>
            )}
          </div>

          <label className="upload-button">
            <Upload size={18} />
            {uploading ? "Uploading..." : "Upload Logo"}

            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleLogoUpload}
              disabled={uploading}
              hidden
            />
          </label>

          <small className="muted-text">
            PNG, JPG or WEBP Â· Maximum 3 MB
          </small>
        </section>

        <section className="settings-panel">
          <h3>
            <Palette size={19} /> Theme Customisation
          </h3>

          <p className="muted-text">
            Change your colours or keep the suggested logo theme.
          </p>

          <div className="color-field">
            <label>Primary Colour</label>
            <div className="color-input">
              <input
                type="color"
                value={branding.primary_color}
                onChange={(e) =>
                  changeColor("primary_color", e.target.value)
                }
              />
              <span>{branding.primary_color}</span>
            </div>
          </div>

          <div className="color-field">
            <label>Secondary Colour</label>
            <div className="color-input">
              <input
                type="color"
                value={branding.secondary_color}
                onChange={(e) =>
                  changeColor("secondary_color", e.target.value)
                }
              />
              <span>{branding.secondary_color}</span>
            </div>
          </div>

          <div className="color-field">
            <label>Background Colour</label>
            <div className="color-input">
              <input
                type="color"
                value={branding.background_color}
                onChange={(e) =>
                  changeColor("background_color", e.target.value)
                }
              />
              <span>{branding.background_color}</span>
            </div>
          </div>

          <button
            className="primary-button save-theme"
            onClick={saveTheme}
            disabled={saving}
          >
            <Save size={17} />
            {saving ? "Saving..." : "Save Theme"}
          </button>
        </section>
      </div>

      <section
        className="theme-preview"
        style={{
          "--preview-primary": branding.primary_color,
          "--preview-secondary": branding.secondary_color,
          "--preview-background": branding.background_color,
        }}
      >
        <h3>Live Theme Preview</h3>

        <div className="preview-window">
          <div className="preview-sidebar">
            <strong>{branding.restaurant_name}</strong>
            <span>Dashboard</span>
            <span>Orders</span>
            <span>Tables</span>
            <span>Settings</span>
          </div>

          <div className="preview-content">
            <h4>Welcome to your restaurant</h4>
            <div className="preview-card">
              Your restaurant theme preview
            </div>
            <button>Sample Action Button</button>
          </div>
        </div>
      </section>

      {message && <div className="success-message">{message}</div>}
      {error && <div className="error-message">{error}</div>}
    </div>
  );
}
