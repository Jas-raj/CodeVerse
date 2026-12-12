
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Hotel,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  LoaderCircle,
  CircleAlert,
  Star,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import "../styles/theme.css";
import "../styles/login.css";

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submitting) return;

    setError("");

    if (!username.trim() || !password) {
      setError("Please enter your username and password.");
      return;
    }

    try {
      setSubmitting(true);

      await login(username.trim(), password);

      navigate("/dashboard", { replace: true });
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : err.message || "Unable to login. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="gs-login">

      {/* Login section */}

      <section className="gs-login-panel">

        <div className="gs-login-content">

          {/* Branding */}

          <div className="gs-login-brand">
            <div className="gs-login-brand-icon">
              <Hotel size={32} strokeWidth={1.5} />
            </div>

            <div>
              <h1>GrandStay</h1>
              <span>EXCELLENCE IN HOSPITALITY</span>
            </div>
          </div>

          {/* Welcome message */}

          <div className="gs-login-heading">
            <span className="gs-login-eyebrow">
              HOTEL MANAGEMENT SYSTEM
            </span>

            <h2>Welcome back.</h2>

            <p>
              Sign in to your account and deliver
              exceptional hospitality.
            </p>
          </div>

          {/* Error message */}

          {error && (
            <div className="gs-login-error" role="alert">
              <CircleAlert size={19} />
              <span>{error}</span>
            </div>
          )}

          {/* Login form */}

          <form
            className="gs-login-form"
            onSubmit={handleSubmit}
          >

            <div className="gs-login-field">

              <label htmlFor="username">
                Username
              </label>

              <div className="gs-login-input-wrapper">

                <UserRound
                  size={19}
                  className="gs-login-input-icon"
                />

                <input
                  id="username"
                  name="username"
                  type="text"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(event) =>
                    setUsername(event.target.value)
                  }
                  autoComplete="username"
                  disabled={submitting}
                  required
                />

              </div>

            </div>

            <div className="gs-login-field">

              <label htmlFor="password">
                Password
              </label>

              <div className="gs-login-input-wrapper">

                <LockKeyhole
                  size={19}
                  className="gs-login-input-icon"
                />

                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  autoComplete="current-password"
                  disabled={submitting}
                  required
                />

                <button
                  type="button"
                  className="gs-login-password-toggle"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>

              </div>

            </div>

            <button
              type="submit"
              className="gs-login-submit"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <LoaderCircle
                    size={20}
                    className="gs-login-spinner"
                  />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight size={19} />
                </>
              )}
            </button>

          </form>

          {/* Security information */}

          <div className="gs-login-security">
            <ShieldCheck size={17} />
            <span>Authorized hotel personnel only</span>
          </div>

          <div className="gs-login-footer">
            © {new Date().getFullYear()} GrandStay.
            All rights reserved.
          </div>

        </div>

      </section>

      {/* Hotel photograph section */}

      <section className="gs-login-visual">

        <div className="gs-login-visual-overlay" />

        <div className="gs-login-visual-top">
          <span>THE ART OF HOSPITALITY</span>
        </div>

        <div className="gs-login-visual-content">

          <div className="gs-login-stars">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={18}
                fill="currentColor"
                strokeWidth={1}
              />
            ))}
          </div>

          <h2>
            Exceptional
            <br />
            hospitality.
          </h2>

          <div className="gs-login-gold-line" />

          <p>
            Seamless management.
            Extraordinary experiences.
          </p>

          <div className="gs-login-visual-features">
            <span>Reservations</span>
            <span>Guest Experience</span>
            <span>Hotel Operations</span>
          </div>

        </div>

      </section>

    </main>
  );
}
