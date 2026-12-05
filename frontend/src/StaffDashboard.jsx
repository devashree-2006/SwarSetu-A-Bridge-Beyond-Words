import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import DashboardHeader from "./components/DashboardHeader";
import StatsCards from "./components/StatsCards";
import RequestList from "./components/RequestList";
import ResponsePanel from "./components/ResponsePanel";
import {
  UI_TRANSLATIONS,
  VALID_LANGUAGE_CODES,
  translate
} from "../../shared/translations.js";
import {
  fetchMessageDetail,
  fetchPatientRequests,
  formatApiError,
  sendStaffResponse,
  updateMessageStatus
} from "./services/api";
import "./staffDashboard.css";

const POLL_INTERVAL_MS = 2500;
const STAFF_LANG_STORAGE_KEY = "swarsetu-staff-language";

function loadStaffLanguage() {
  try {
    const saved = localStorage.getItem(STAFF_LANG_STORAGE_KEY);
    return VALID_LANGUAGE_CODES.includes(saved) ? saved : "en";
  } catch {
    return "en";
  }
}

function StaffDashboard({
  staffUser,
  onLogout,
  onAuthExpired,
  onBackToPatient
}) {
  const [staffLanguage, setStaffLanguage] = useState(loadStaffLanguage);
  const [requests, setRequests] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [urgencyFilter, setUrgencyFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("urgent_first");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [sendError, setSendError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [mobileActivePane, setMobileActivePane] = useState("actions");
  const responsePanelRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_LANG_STORAGE_KEY, staffLanguage);
    } catch {
      // Staff language still works in current session.
    }
  }, [staffLanguage]);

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

  const loadRequests = useCallback(
    async ({ signal, initial = false, manual = false } = {}) => {
      if (initial) {
        setLoading(true);
      } else if (manual) {
        setRefreshing(true);
      }

      try {
        const data = await fetchPatientRequests(
          { sort: "newest" },
          { signal }
        );

        setRequests(data);
        setError("");
        setSelectedRequestId((previousId) => {
          if (previousId && data.some((item) => item.id === previousId)) {
            return previousId;
          }
          const urgentPending = data.find(
            (item) => item.priority === "urgent" && item.status !== "completed"
          );
          return urgentPending?.id ?? data[0]?.id ?? null;
        });
      } catch (err) {
        if (err.name === "AbortError") return;
        if (err.status === 401) {
          onAuthExpired?.();
          return;
        }
        setError(
          formatApiError(err, {
            networkError: t.networkError,
            serverError: t.serverError,
            fallback: t.loadError
          })
        );
      } finally {
        if (initial) {
          setLoading(false);
        }
        if (manual) {
          setRefreshing(false);
        }
      }
    },
    [onAuthExpired, t.loadError, t.networkError, t.serverError]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRequests({ signal: controller.signal, initial: true });

    const intervalId = setInterval(() => {
      loadRequests({ signal: controller.signal });
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      clearInterval(intervalId);
    };
  }, [loadRequests]);

  const selectedRequest = requests.find(
    (request) => request.id === selectedRequestId
  );

  const loadSelectedDetail = useCallback(
    async (messageId, signal) => {
      if (!messageId) {
        setSelectedDetail(null);
        return;
      }

      try {
        const detail = await fetchMessageDetail(messageId, { signal });
        setSelectedDetail(detail);
      } catch (err) {
        if (err.name === "AbortError") return;
        if (err.status === 401) {
          onAuthExpired?.();
          return;
        }
        setSelectedDetail(null);
      }
    },
    [onAuthExpired]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadSelectedDetail(selectedRequest?.id, controller.signal);

    return () => controller.abort();
  }, [
    selectedRequest?.id,
    selectedRequest?.updatedAt,
    selectedRequest?.responseId,
    loadSelectedDetail
  ]);

  const filteredRequests = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();

    const filtered = requests.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (urgencyFilter !== "all" && item.priority !== urgencyFilter) {
        return false;
      }
      if (needle) {
        const matches =
          item.message.toLowerCase().includes(needle) ||
          item.sessionId.toLowerCase().includes(needle) ||
          (item.category || "").toLowerCase().includes(needle);
        if (!matches) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === "oldest") {
        return new Date(a.createdAt) - new Date(b.createdAt);
      }
      if (sortOrder === "urgent_first") {
        const aUrgent = a.priority === "urgent" && a.status !== "completed" ? 0 : 1;
        const bUrgent = b.priority === "urgent" && b.status !== "completed" ? 0 : 1;
        if (aUrgent !== bUrgent) return aUrgent - bUrgent;
      }
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }, [requests, searchQuery, statusFilter, urgencyFilter, sortOrder]);

  async function handleSendResponse(request, message, language, inReplyToResponseId) {
    if (!request || sending) return false;

    setSending(true);
    setSendError("");
    setActionSuccess("");

    try {
      await sendStaffResponse({
        sessionId: request.sessionId,
        messageId: request.id,
        message,
        language,
        inReplyToResponseId
      });

      await Promise.all([
        loadRequests(),
        loadSelectedDetail(request.id)
      ]);
      setActionSuccess(t.responseSentSuccess);
      return true;
    } catch (err) {
      if (err.status === 401) {
        onAuthExpired?.();
        return false;
      }
      setSendError(
        formatApiError(err, {
          networkError: t.networkError,
          serverError: t.serverError,
          fallback: t.sendError
        })
      );
      return false;
    } finally {
      setSending(false);
    }
  }

  async function handleStatusUpdate(request, status) {
    if (!request || updatingStatus) return;

    setUpdatingStatus(true);
    setSendError("");
    setActionSuccess("");

    try {
      await updateMessageStatus({
        messageId: request.id,
        status
      });

      await Promise.all([
        loadRequests(),
        loadSelectedDetail(request.id)
      ]);
      setActionSuccess(t.statusUpdatedSuccess);
    } catch (err) {
      if (err.status === 401) {
        onAuthExpired?.();
        return;
      }
      setSendError(
        formatApiError(err, {
          networkError: t.networkError,
          serverError: t.serverError,
          fallback: t.statusUpdateError
        })
      );
    } finally {
      setUpdatingStatus(false);
    }
  }

  const selectRequestAndFocusActions = useCallback((reqItem) => {
    if (!reqItem) return;
    setSelectedRequestId(reqItem.id);
    setSendError("");
    setActionSuccess("");
    setMobileActivePane("actions");
    if (typeof window !== "undefined" && window.innerWidth <= 980) {
      requestAnimationFrame(() => {
        responsePanelRef.current?.scrollIntoView?.({
          behavior: "smooth",
          block: "start"
        });
      });
    }
  }, []);

  return (
    <div className="app staff-dashboard">
      <DashboardHeader
        staffUser={staffUser}
        staffLanguage={staffLanguage}
        onLanguageChange={setStaffLanguage}
        onLogout={onLogout}
        onBackToPatient={onBackToPatient}
        t={t}
      />

      <main className="dashboard">
        <div className="welcome-section">
          <h1>{t.dashboardTitle}</h1>
          <p>{t.dashboardSubtitle}</p>
        </div>

        {error && (
          <div className="dashboard-alert" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="refresh-button"
              onClick={() => loadRequests({ manual: true })}
            >
              {t.retryLoadButton}
            </button>
          </div>
        )}

        <StatsCards requests={requests} t={t} />

        {(requests.some(
          (r) =>
            (r.needsClarification || r.status === "clarification_needed") &&
            r.status !== "completed"
        ) ||
          requests.some((r) => r.status === "further_assistance")) && (
          <div className="staff-followup-alerts" role="status" aria-live="polite">
            {requests.filter(
              (r) =>
                (r.needsClarification || r.status === "clarification_needed") &&
                r.status !== "completed"
            ).length > 0 && (
              <span className="clarification-pill">
                {t.alertsBannerClarification.replace(
                  "{count}",
                  String(
                    requests.filter(
                      (r) =>
                        (r.needsClarification || r.status === "clarification_needed") &&
                        r.status !== "completed"
                    ).length
                  )
                )}
              </span>
            )}
            {requests.filter((r) => r.status === "further_assistance").length > 0 && (
              <span className="followup-pill">
                {t.alertsBannerHelp.replace(
                  "{count}",
                  String(requests.filter((r) => r.status === "further_assistance").length)
                )}
              </span>
            )}
          </div>
        )}

        <div className="mobile-pane-switcher" role="tablist" aria-label={t.panelTitle}>
          <button
            type="button"
            role="tab"
            aria-selected={mobileActivePane === "queue" || !selectedRequest}
            className={`mobile-pane-tab ${
              mobileActivePane === "queue" || !selectedRequest ? "active" : ""
            }`}
            onClick={() => setMobileActivePane("queue")}
          >
            <span>{t.incomingTitle}</span>
            <span className="mobile-pane-count">{filteredRequests.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mobileActivePane === "actions" && Boolean(selectedRequest)}
            className={`mobile-pane-tab ${
              mobileActivePane === "actions" && selectedRequest ? "active" : ""
            } ${
              selectedRequest?.priority === "urgent" &&
              selectedRequest?.status !== "completed"
                ? "has-urgent"
                : ""
            }`}
            onClick={() => setMobileActivePane("actions")}
            disabled={!selectedRequest}
          >
            <span>{t.statusActionsLabel}</span>
            {selectedRequest && (
              <span className="mobile-pane-dot" aria-hidden="true" />
            )}
          </button>
        </div>

        <div
          className={`dashboard-content ${
            mobileActivePane === "actions" && selectedRequest
              ? "mobile-pane-actions"
              : "mobile-pane-queue"
          }`}
        >
          <RequestList
            requests={filteredRequests}
            selectedRequest={selectedRequest}
            loading={loading}
            refreshing={refreshing}
            staffLanguage={staffLanguage}
            searchQuery={searchQuery}
            statusFilter={statusFilter}
            urgencyFilter={urgencyFilter}
            sortOrder={sortOrder}
            onSearchChange={setSearchQuery}
            onStatusFilterChange={setStatusFilter}
            onUrgencyFilterChange={setUrgencyFilter}
            onSortOrderChange={setSortOrder}
            onRefresh={() => loadRequests({ manual: true })}
            t={t}
            onSelect={selectRequestAndFocusActions}
          />

          <ResponsePanel
            panelRef={responsePanelRef}
            queueCount={filteredRequests.length}
            onBackToQueue={() => setMobileActivePane("queue")}
            selectedRequest={selectedRequest}
            parentRequest={selectedDetail?.parentRequest || null}
            followUpRequests={selectedDetail?.followUpRequests || []}
            responses={selectedDetail?.responses || []}
            history={selectedDetail?.history || []}
            sending={sending}
            updatingStatus={updatingStatus}
            sendError={sendError}
            actionSuccess={actionSuccess}
            staffLanguage={staffLanguage}
            t={t}
            onSendResponse={handleSendResponse}
            onUpdateStatus={handleStatusUpdate}
            onSelectRequest={selectRequestAndFocusActions}
          />
        </div>
      </main>
    </div>
  );
}

export default StaffDashboard;
