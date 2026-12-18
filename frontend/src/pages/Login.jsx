
import { useState } from "react";
import api from "../services/api";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/auth/login", {
        email,
        password,
      });

      onLogin(response.data);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to login"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>

        {/* HishobMitra Application Branding */}
        <div className="auth-brand">
          <img
            src="/hishobmitra-symbol.webp"
            alt="HishobMitra Logo"
            className="auth-brand-icon"
          />

          <div className="auth-brand-text">
            <div className="auth-brand-name">
              <span>Hishob</span><span className="brand-orange">Mitra</span>
            </div>
            <div className="auth-brand-tagline">
              RESTRO & CAFE MANAGEMENT
            </div>
          </div>
        </div>

        <h1>Welcome back</h1>
        <p>Sign in to manage your restaurant</p>

        <label>Email address</label>
        <input
          type="email"
          placeholder="owner@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label>Password</label>
        <input
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {error && <div className="error-message">{error}</div>}

        <button className="primary-button" disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </button>

      </form>
    </div>
  );
}
