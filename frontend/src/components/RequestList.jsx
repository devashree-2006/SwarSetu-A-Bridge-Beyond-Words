import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Mail,
  RefreshCw,
  Search
} from "lucide-react";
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
  refreshing = false,
  staffLanguage = "en",
  searchQuery = "",
  statusFilter = "all",
  urgencyFilter = "all",
  sortOrder = "urgent_first",
  onSearchChange,
  onStatusFilterChange,
  onUrgencyFilterChange,
  onSortOrderChange,
  onRefresh,
  t,
  onSelect
}) {
  const statusMap = {
    submitted: { label: t.statusSubmitted, className: "new" },
    received: { label: t.statusReceived, className: "new" },
    in_progress: { label: t.statusInProgress, className: "awaiting" },
    staff_responded: { label: t.statusStaffResponded, className: "awaiting" },
    completed: { label: t.statusCompleted, className: "responded" },
    repeat_requested: { label: t.statusRepeatRequested, className: "repeat" },
    clarification_needed: { label: t.statusClarificationNeeded, className: "clarification" },
    further_assistance: { label: t.statusFurtherAssistance, className: "help-required" }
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

        <div className="panel-heading-meta">
          <span className="request-count">
            {requests.length} {countLabel}
          </span>
          {onRefresh && (
            <button
              type="button"
              className="refresh-button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label={t.refreshLabel}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{t.refreshLabel}</span>
            </button>
          )}
        </div>
      </div>

      <div className="request-filters">
        <div className="search-field">
          <Search size={16} aria-hidden="true" />
          <input
            id="staff-request-search"
            name="requestSearch"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchLabel}
          />
        </div>

        <div className="filter-select-row">
          <select
            id="staff-filter-status"
            name="statusFilter"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange?.(e.target.value)}
            aria-label={t.filterStatusLabel}
          >
            <option value="all">{t.allStatuses}</option>
            <option value="submitted">{t.statusSubmitted}</option>
            <option value="received">{t.statusReceived}</option>
            <option value="in_progress">{t.statusInProgress}</option>
            <option value="staff_responded">{t.statusStaffResponded}</option>
            <option value="clarification_needed">{t.statusClarificationNeeded}</option>
            <option value="repeat_requested">{t.statusRepeatRequested}</option>
            <option value="further_assistance">{t.statusFurtherAssistance}</option>
            <option value="completed">{t.statusCompleted}</option>
          </select>

          <select
            id="staff-filter-urgency"
            name="urgencyFilter"
            value={urgencyFilter}
            onChange={(e) => onUrgencyFilterChange?.(e.target.value)}
            aria-label={t.filterUrgencyLabel}
          >
            <option value="all">{t.allUrgencies}</option>
            <option value="urgent">{t.urgentOnly}</option>
            <option value="normal">{t.normalOnly}</option>
          </select>

          <select
            id="staff-sort-order"
            name="sortOrder"
            value={sortOrder}
            onChange={(e) => onSortOrderChange?.(e.target.value)}
            aria-label={t.sortLabel}
          >
            <option value="urgent_first">{t.sortUrgentFirst}</option>
            <option value="newest">{t.sortNewest}</option>
            <option value="oldest">{t.sortOldest}</option>
          </select>
        </div>
      </div>

      <div className="request-list">
        {loading && requests.length === 0 && (
          <p className="empty-state">{t.loadingRequests}</p>
        )}

        {requests.map((request) => {
          const statusInfo = statusMap[request.status] || {
            label: request.status || t.statusSubmitted,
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
          const isUrgent =
            request.priority === "urgent" && request.status !== "completed";
          const needsClarification =
            Boolean(request.needsClarification) ||
            request.status === "clarification_needed";

          return (
            <button
              type="button"
              key={request.id}
              className={`request-item ${
                selectedRequest?.id === request.id ? "selected" : ""
              } ${isUrgent ? "urgent-item" : ""} ${
                needsClarification ? "clarification-item" : ""
              }`}
              aria-current={selectedRequest?.id === request.id ? "true" : undefined}
              onClick={() => onSelect(request)}
            >
              <div className="request-avatar">
                {getSessionTag(request.sessionId)}
              </div>

              <div className="request-details">
                <div className="request-title">
                  <div className="request-title-left">
                    <strong>{request.sessionId}</strong>
                    {isUrgent && (
                      <span className="urgent-pill">
                        <AlertTriangle size={12} aria-hidden="true" />
                        {t.urgentBadge}
                      </span>
                    )}
                    {needsClarification && (
                      <span className="clarification-pill">
                        <AlertTriangle size={12} aria-hidden="true" />
                        {t.clarificationBadge}
                      </span>
                    )}
                    {request.parentRequestId && (
                      <span className="followup-pill">
                        {t.followUpBadge}
                      </span>
                    )}
                    {request.status === "submitted" && (
                      <span className="unread-pill">
                        <Mail size={12} aria-hidden="true" />
                        {t.unreadBadge}
                      </span>
                    )}
                    {(request.status === "staff_responded" || request.status === "completed") && (
                      <span className="responded-pill">
                        <CheckCircle2 size={12} aria-hidden="true" />
                        {t.respondedBadge}
                      </span>
                    )}
                  </div>

                  <span className={`status ${statusInfo.className}`}>
                    {statusInfo.label}
                  </span>
                </div>

                <p>{displayMessage}</p>
                {request.parentMessage && (
                  <small className="request-parent-note">
                    {t.originalRequestLabel}: {request.parentMessage}
                  </small>
                )}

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
