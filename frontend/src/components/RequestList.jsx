
import { Clock, ChevronRight } from "lucide-react";
import { getLanguageDisplayName } from "../../../shared/translations.js";
import { getTranslatedPatientRequest } from "../../../shared/phrases.js";

function formatTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getSessionTag(sessionId) {
  const value = String(sessionId || "PT");
  return value.slice(-4).toUpperCase();
}

function RequestList({
  requests,
  selectedRequest,
  loading,
  staffLanguage = "en",
  t,
  onSelect
}) {
  const statusMap = {
    pending: { label: t.statusPending, className: "new" },
    awaiting_confirmation: { label: t.statusAwaiting, className: "awaiting" },
    completed: { label: t.statusCompleted, className: "responded" },
    repeat_requested: { label: t.statusRepeat, className: "repeat" },
    help_requested: { label: t.statusHelp, className: "help-required" }
  };

  const countLabel =
    requests.length === 1 ? t.requestCountSingular : t.requestCountPlural;

  return (
    <section className="panel request-panel">
      <div className="panel-heading">
        <div>
          <h2>{t.incomingTitle}</h2>
          <p>{t.incomingSubtitle}</p>
        </div>

        <span className="request-count">
          {requests.length} {countLabel}
        </span>
      </div>

      <div className="request-list">
        {loading && requests.length === 0 && (
          <p className="empty-state">{t.loadingRequests}</p>
        )}

        {requests.map((request) => {
          const statusInfo = statusMap[request.status] || {
            label: request.status || t.statusPending,
            className: "new"
          };
          const languageLabel = getLanguageDisplayName(
            request.language,
            staffLanguage
          );
          const modes =
            Array.isArray(request.accessibilityMode) &&
            request.accessibilityMode.length > 0
              ? request.accessibilityMode
              : [];
          const translatedMeaning = getTranslatedPatientRequest(
            request.message,
            staffLanguage
          );
          const displayMessage =
            translatedMeaning && translatedMeaning !== request.message
              ? `${request.message} (${translatedMeaning})`
              : request.message;

          return (
            <button
              type="button"
              key={request.id}
              className={`request-item ${
                selectedRequest?.id === request.id ? "selected" : ""
              }`}
              onClick={() => onSelect(request)}
            >
              <div className="request-avatar">
                {getSessionTag(request.sessionId)}
              </div>

              <div className="request-details">
                <div className="request-title">
                  <strong>{request.sessionId}</strong>

                  <span className={`status ${statusInfo.className}`}>
                    {statusInfo.label}
                  </span>
                </div>

                <p>{displayMessage}</p>

                <div className="request-meta">
                  <span>{languageLabel}</span>
                  <span>
                    <Clock size={13} aria-hidden="true" />{" "}
                    {formatTime(request.createdAt)}
                  </span>
                </div>

                {modes.length > 0 && (
                  <div className="a11y-badges">
                    {modes.map((mode) => (
                      <span key={mode} className="a11y-badge">
                        {t.modeLabels?.[mode] || mode}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <ChevronRight size={18} aria-hidden="true" />
            </button>
          );
        })}

        {!loading && requests.length === 0 && (
          <p className="empty-state">{t.noRequests}</p>
        )}
      </div>
    </section>
  );
}

export default RequestList;
