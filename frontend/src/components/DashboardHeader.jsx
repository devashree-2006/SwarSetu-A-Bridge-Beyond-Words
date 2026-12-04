
import { Bell, HeartPulse, Languages, UserRound } from "lucide-react";
import { SUPPORTED_LANGUAGES } from "../../../shared/translations.js";

function DashboardHeader({ staffLanguage = "en", onLanguageChange, t }) {
  return (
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
            value={staffLanguage}
            onChange={(e) => onLanguageChange?.(e.target.value)}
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
          className="icon-button"
          aria-label={t.notificationsLabel}
        >
          <Bell size={21} aria-hidden="true" />
        </button>

        <div className="staff-profile">
          <div className="profile-icon">
            <UserRound size={20} aria-hidden="true" />
          </div>

          <div>
            <strong>{t.staffName}</strong>
            <span>{t.staffRole}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export default DashboardHeader;
