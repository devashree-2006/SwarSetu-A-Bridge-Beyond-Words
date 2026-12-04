import { ArrowLeft, HeartPulse, Languages, LogOut, UserRound } from "lucide-react";
import { SUPPORTED_LANGUAGES } from "../../../shared/translations.js";

function DashboardHeader({
  staffUser,
  staffLanguage = "en",
  onLanguageChange,
  onLogout,
  onBackToPatient,
  t
}) {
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
            id="staff-dashboard-language"
            name="staffDashboardLanguage"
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

        {onBackToPatient && (
          <button
            type="button"
            className="header-nav-button"
            onClick={onBackToPatient}
          >
            <ArrowLeft size={17} aria-hidden="true" />
            <span>{t.backToPatient}</span>
          </button>
        )}

        <div className="staff-profile">
          <div className="profile-icon">
            <UserRound size={20} aria-hidden="true" />
          </div>

          <div>
            <strong>{staffUser?.displayName || t.staffName}</strong>
            <span>{staffUser?.username || t.staffRole}</span>
          </div>
        </div>

        {onLogout && (
          <button
            type="button"
            className="logout-button"
            onClick={onLogout}
          >
            <LogOut size={17} aria-hidden="true" />
            <span>{t.logoutButton}</span>
          </button>
        )}
      </div>
    </header>
  );
}

export default DashboardHeader;
