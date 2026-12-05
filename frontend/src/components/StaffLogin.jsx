import { useMemo, useState } from "react";
import { ArrowLeft, HeartPulse, Languages, Lock, LogIn } from "lucide-react";
import {
  SUPPORTED_LANGUAGES,
  UI_TRANSLATIONS,
  VALID_LANGUAGE_CODES,
  translate
} from "../../../shared/translations.js";
import { formatApiError, loginStaff } from "../services/api";
import "../staffDashboard.css";

const STAFF_LANG_STORAGE_KEY = "swarsetu-staff-language";

function loadStaffLanguage() {
  try {
    const saved = localStorage.getItem(STAFF_LANG_STORAGE_KEY);
    return VALID_LANGUAGE_CODES.includes(saved) ? saved : "en";
  } catch {
    return "en";
  }
}

function StaffLogin({ onLoginSuccess, onBackToPatient, sessionExpired = false }) {
  const [staffLanguage, setStaffLanguage] = useState(loadStaffLanguage);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const t = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(UI_TRANSLATIONS.en.staff).map((key) => [
          key,
          translate(staffLanguage, "staff", key)
        ])
      ),
    [staffLanguage]
  );

  function handleLanguageChange(lang) {
    setStaffLanguage(lang);
    try {
      localStorage.setItem(STAFF_LANG_STORAGE_KEY, lang);
    } catch {
      // Non-critical storage error
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    if (!username.trim() || !password) {
      setError(t.loginRequiredError);
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const data = await loginStaff({
        username: username.trim(),
        password
      });
      setPassword("");
      onLoginSuccess?.(data.user);
    } catch (err) {
      setError(
        formatApiError(err, {
          networkError: t.networkError,
          serverError: t.serverError,
          fallback: t.loginRequiredError
        })
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app staff-dashboard">
      <header className="dashboard-header">
        <div className="brand">
          <div className="brand-icon">
            <HeartPulse size={25} aria-hidden="true" />
          </div>

          <div>
            <h1>{t.brandTitle}</h1>
            <p>{t.portalSubtitle}</p>
          </div>
        </div>

        <div className="header-actions">
          <div className="staff-language-picker">
            <Languages size={18} aria-hidden="true" />
            <select
              id="staff-login-language"
              name="staffLoginLanguage"
              value={staffLanguage}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label={t.selectLanguage}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="header-nav-button"
            onClick={onBackToPatient}
          >
            <ArrowLeft size={17} aria-hidden="true" />
            <span>{t.backToPatient}</span>
          </button>
        </div>
      </header>

      <main className="login-main">
        <section className="login-card" aria-labelledby="staff-login-heading">
          <div className="login-icon">
            <Lock size={30} aria-hidden="true" />
          </div>

          <h2 id="staff-login-heading">{t.loginTitle}</h2>
          <p className="login-subtitle">{t.loginSubtitle}</p>

          {sessionExpired && !error && (
            <p className="panel-error" role="alert">
              {t.sessionExpiredError}
            </p>
          )}

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <label htmlFor="staff-username">{t.usernameLabel}</label>
            <input
              id="staff-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t.usernamePlaceholder}
              disabled={submitting}
              required
            />

            <label htmlFor="staff-password">{t.passwordLabel}</label>
            <input
              id="staff-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.passwordPlaceholder}
              disabled={submitting}
              required
            />

            {error && (
              <p className="panel-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="send-button"
              disabled={submitting}
            >
              <LogIn size={18} aria-hidden="true" />
              <span>{submitting ? t.signingIn : t.signInButton}</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

export default StaffLogin;
