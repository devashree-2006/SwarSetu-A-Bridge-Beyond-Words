const isBrowser = typeof window !== "undefined";
const isViteDevOrigin =
  import.meta.env.DEV &&
  isBrowser &&
  Boolean(window.location?.port) &&
  window.location.port !== "5000";

const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (isViteDevOrigin ? "" : import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/+$/, "");

const STAFF_TOKEN_KEY = "swarsetu-staff-token";

export function getStoredStaffToken() {
  try {
    return sessionStorage.getItem(STAFF_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredStaffToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(STAFF_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(STAFF_TOKEN_KEY);
    }
  } catch {
    // Ignore sessionStorage failures; cookie auth still works where permitted.
  }
}

export function formatApiError(
  err,
  { networkError, serverError, fallback } = {}
) {
  if (!err) {
    return fallback || "";
  }

  const rawMsg = typeof err.message === "string" ? err.message : "";
  const looksLikeNetworkFailure =
    Boolean(err.isNetworkError) ||
    (!err.status &&
      /failed to fetch|networkerror|load failed|network request failed/i.test(
        rawMsg
      ));

  if (looksLikeNetworkFailure) {
    return (
      networkError ||
      fallback ||
      "Unable to connect to the hospital server right now. Please check your connection and try again."
    );
  }

  if (err.isServerError && !err.isApiPayloadMessage) {
    return (
      serverError ||
      fallback ||
      "The hospital server is temporarily unavailable. Please try again in a moment."
    );
  }

  return rawMsg || fallback || "";
}

const DEFAULT_REQUEST_TIMEOUT_MS = 15000;

async function apiRequest(path, options = {}) {
  const {
    headers = {},
    includeStaffAuth = false,
    sessionToken,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    signal: callerSignal,
    ...rest
  } = options;

  const finalHeaders = {
    ...(rest.body ? { "Content-Type": "application/json" } : {}),
    ...headers
  };

  if (includeStaffAuth) {
    const token = getStoredStaffToken();
    if (token && !finalHeaders.Authorization) {
      finalHeaders.Authorization = `Bearer ${token}`;
    }
  }

  if (sessionToken && !finalHeaders["X-Session-Token"]) {
    finalHeaders["X-Session-Token"] = sessionToken;
  }

  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  const timeoutId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      signal: controller.signal,
      credentials: "include",
      headers: finalHeaders
    });
  } catch (networkErr) {
    if (networkErr?.name === "AbortError" && !timedOut) {
      throw networkErr;
    }
    console.warn(
      "[SwarSetu API] Network request failed:",
      path,
      timedOut ? "timeout" : networkErr?.message || networkErr
    );
    const error = new Error(timedOut ? "REQUEST_TIMEOUT" : "NETWORK_ERROR");
    error.isNetworkError = true;
    error.isTimeout = timedOut;
    error.originalMessage = networkErr?.message || "";
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (callerSignal) {
      callerSignal.removeEventListener("abort", onCallerAbort);
    }
  }

  const contentType = String(response.headers?.get?.("content-type") || "");
  const payload = await response.json().catch(() => null);

  if (!payload || typeof payload !== "object") {
    const error = new Error(
      response.ok
        ? "API returned a non-JSON response. Please check your backend/VITE_API_URL configuration."
        : `Request failed with status ${response.status}`
    );
    error.status = response.status;
    error.isServerError = response.status >= 500 || (response.ok && !contentType.includes("json"));
    throw error;
  }

  if (!response.ok || payload.success === false) {
    const apiMessage = payload.error || payload.message || "";
    const error = new Error(
      apiMessage || `Request failed with status ${response.status}`
    );
    error.status = response.status;
    error.retryAfterSeconds = payload.retryAfterSeconds;
    error.isApiPayloadMessage = Boolean(apiMessage);
    error.isServerError = response.status >= 500;
    throw error;
  }

  return payload;
}

// Staff Auth APIs
export async function loginStaff({ username, password }) {
  const payload = await apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password })
  });

  if (payload.data?.token) {
    setStoredStaffToken(payload.data.token);
  }

  return payload.data;
}

export async function logoutStaff() {
  try {
    await apiRequest("/api/auth/logout", {
      method: "POST",
      includeStaffAuth: true
    });
  } finally {
    setStoredStaffToken("");
  }
}

export async function fetchCurrentStaff({ signal } = {}) {
  try {
    const payload = await apiRequest("/api/auth/me", {
      method: "GET",
      includeStaffAuth: true,
      signal
    });
    return payload.data?.user || null;
  } catch (err) {
    if (err.status === 401) {
      setStoredStaffToken("");
      return null;
    }
    throw err;
  }
}

// Patient APIs
export async function createPatientRequest({
  sessionId,
  sessionToken,
  message,
  category = "custom",
  priority,
  language = "en",
  accessibilityMode = [],
  clientRequestKey,
  parentRequestId
}) {
  const payload = await apiRequest("/api/messages", {
    method: "POST",
    sessionToken,
    body: JSON.stringify({
      sessionId,
      message,
      category,
      ...(priority ? { priority } : {}),
      language,
      accessibilityMode,
      ...(clientRequestKey ? { clientRequestKey } : {}),
      ...(parentRequestId ? { parentRequestId } : {})
    })
  });

  return payload.data;
}

export async function fetchSessionRequests(
  sessionId,
  sessionToken,
  { signal } = {}
) {
  const payload = await apiRequest(
    `/api/messages/session/${encodeURIComponent(sessionId)}`,
    {
      method: "GET",
      sessionToken,
      signal
    }
  );

  return payload.data || [];
}

export async function fetchStaffResponses(
  sessionId,
  { sessionToken, includeStaffAuth = false, signal } = {}
) {
  const params = new URLSearchParams({ sessionId });
  const payload = await apiRequest(`/api/responses?${params.toString()}`, {
    method: "GET",
    sessionToken,
    includeStaffAuth,
    signal
  });

  return payload.data || [];
}

export async function confirmPatientResponse({
  messageId,
  status,
  sessionToken,
  responseId,
  note
}) {
  const payload = await apiRequest(
    `/api/messages/${encodeURIComponent(messageId)}/confirmation`,
    {
      method: "POST",
      sessionToken,
      body: JSON.stringify({
        status,
        ...(responseId ? { responseId } : {}),
        ...(note ? { note } : {})
      })
    }
  );

  return payload.data;
}

// Protected Staff APIs
export async function fetchPatientRequests(
  { sessionId, status, priority, search, sort } = {},
  { signal } = {}
) {
  const params = new URLSearchParams();

  if (sessionId) params.set("sessionId", sessionId);
  if (status && status !== "all") params.set("status", status);
  if (priority && priority !== "all") params.set("priority", priority);
  if (search) params.set("search", search);
  if (sort) params.set("sort", sort);

  const query = params.toString();
  const payload = await apiRequest(
    `/api/messages${query ? `?${query}` : ""}`,
    {
      method: "GET",
      includeStaffAuth: true,
      signal
    }
  );

  return payload.data || [];
}

export async function fetchMessageDetail(messageId, { signal } = {}) {
  const payload = await apiRequest(
    `/api/messages/${encodeURIComponent(messageId)}`,
    {
      method: "GET",
      includeStaffAuth: true,
      signal
    }
  );

  return payload.data;
}

export async function updateMessageStatus({ messageId, status, note }) {
  const payload = await apiRequest(
    `/api/messages/${encodeURIComponent(messageId)}/status`,
    {
      method: "PATCH",
      includeStaffAuth: true,
      body: JSON.stringify({ status, ...(note ? { note } : {}) })
    }
  );

  return payload.data;
}

export async function sendStaffResponse({
  sessionId,
  messageId,
  message,
  language = "en",
  inReplyToResponseId
}) {
  const payload = await apiRequest("/api/responses", {
    method: "POST",
    includeStaffAuth: true,
    body: JSON.stringify({
      sessionId,
      messageId,
      message,
      language,
      ...(inReplyToResponseId ? { inReplyToResponseId } : {})
    })
  });

  return payload.data;
}

export { API_BASE_URL };
