import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

export default function Register({ onLogin }) {
  const [form, setForm] = useState({
    restaurant_name: "",
    full_name: "",
    email: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function updateField(e) {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/auth/register", form);
      onLogin(response.data);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Registration failed"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card register-card" onSubmit={handleSubmit}>
        <div className="auth-logo">R</div>

        <h1>Create your restaurant account</h1>
        <p>Set up your restaurant management workspace</p>

        <label>Restaurant name</label>
        <input
          name="restaurant_name"
          value={form.restaurant_name}
          onChange={updateField}
          placeholder="Your restaurant name"
          required
        />

        <label>Owner's full name</label>
        <input
          name="full_name"
          value={form.full_name}
          onChange={updateField}
          placeholder="Your full name"
          required
        />

        <label>Email address</label>
        <input
          type="email"
          name="email"
          value={form.email}
          onChange={updateField}
          placeholder="owner@example.com"
          required
        />

        <label>Password</label>
        <input
          type="password"
          name="password"
          value={form.password}
          onChange={updateField}
          placeholder="Minimum 8 characters"
          minLength={8}
          required
        />

        {error && <div className="error-message">{error}</div>}

        <button className="primary-button" disabled={loading}>
          {loading ? "Creating account..." : "Create account"}
        </button>

        <div className="auth-footer">
          Already registered? <Link to="/login">Sign in</Link>
        </div>
      </form>
    </div>
  );
}