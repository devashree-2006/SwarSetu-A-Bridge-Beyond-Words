import { useCallback, useEffect, useMemo, useState } from "react";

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
  fetchPatientRequests,
  fetchStaffResponses,
  sendStaffResponse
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

function StaffDashboard() {
  const [staffLanguage, setStaffLanguage] = useState(loadStaffLanguage);
  const [requests, setRequests] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [selectedResponses, setSelectedResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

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

  const loadRequests = useCallback(async ({ signal, initial = false } = {}) => {
    if (initial) {
      setLoading(true);
    }

    try {
      const data = await fetchPatientRequests({}, { signal });
      const sorted = [...data].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );

      setRequests(sorted);
      setError("");
      setSelectedRequestId((previousId) => {
        if (previousId && sorted.some((item) => item.id === previousId)) {
          return previousId;
        }
        return sorted[0]?.id ?? null;
      });
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err.message || t.loadError);
    } finally {
      if (initial) {
        setLoading(false);
      }
    }
  }, [t.loadError]);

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

  const loadSelectedResponses = useCallback(
    async (sessionId, signal) => {
      if (!sessionId) {
        setSelectedResponses([]);
        return;
      }

      try {
        const data = await fetchStaffResponses(sessionId, { signal });
        setSelectedResponses(data);
      } catch (err) {
        if (err.name === "AbortError") return;
        setSelectedResponses([]);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadSelectedResponses(selectedRequest?.sessionId, controller.signal);

    return () => controller.abort();
  }, [
    selectedRequest?.sessionId,
    selectedRequest?.responseId,
    loadSelectedResponses
  ]);

  async function handleSendResponse(request, message, language) {
    if (!request || sending) return false;

    setSending(true);
    setSendError("");

    try {
      await sendStaffResponse({
        sessionId: request.sessionId,
        messageId: request.id,
        message,
        language
      });

      await Promise.all([
        loadRequests(),
        loadSelectedResponses(request.sessionId)
      ]);
      return true;
    } catch (err) {
      setSendError(err.message || t.sendError);
      return false;
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="app staff-dashboard">
      <DashboardHeader
        staffLanguage={staffLanguage}
        onLanguageChange={setStaffLanguage}
        t={t}
      />

      <main className="dashboard">
        <div className="welcome-section">
          <h1>{t.dashboardTitle}</h1>
          <p>{t.dashboardSubtitle}</p>
        </div>

        {error && (
          <div className="dashboard-alert" role="alert">
            {error}
          </div>
        )}

        <StatsCards requests={requests} t={t} />

        <div className="dashboard-content">
          <RequestList
            requests={requests}
            selectedRequest={selectedRequest}
            loading={loading}
            staffLanguage={staffLanguage}
            t={t}
            onSelect={(request) => {
              setSelectedRequestId(request.id);
              setSendError("");
            }}
          />

          <ResponsePanel
            selectedRequest={selectedRequest}
            responses={selectedResponses}
            sending={sending}
            sendError={sendError}
            staffLanguage={staffLanguage}
            t={t}
            onSendResponse={handleSendResponse}
          />
        </div>
      </main>
    </div>
  );
}

export default StaffDashboard;
