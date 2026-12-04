const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

async function apiRequest(path, options = {}) {
  const { headers, ...rest } = options;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      ...(rest.body ? { "Content-Type": "application/json" } : {}),
      ...headers
    }
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || payload.success === false) {
    throw new Error(
      payload.error ||
        payload.message ||
        `Request failed with status ${response.status}`
    );
  }

  return payload;
}

export async function createPatientRequest({
  sessionId,
  message,
  language = "en",
  accessibilityMode = []
}) {
  const payload = await apiRequest("/api/messages", {
    method: "POST",
    body: JSON.stringify({
      sessionId,
      message,
      language,
      accessibilityMode
    })
  });

  return payload.data;
}

export async function fetchPatientRequests(
  { sessionId, status } = {},
  { signal } = {}
) {
  const params = new URLSearchParams();

  if (sessionId) {
    params.set("sessionId", sessionId);
  }

  if (status) {
    params.set("status", status);
  }

  const query = params.toString();
  const payload = await apiRequest(
    `/api/messages${query ? `?${query}` : ""}`,
    { method: "GET", signal }
  );

  return payload.data || [];
}

export async function fetchStaffResponses(sessionId, { signal } = {}) {
  const params = new URLSearchParams({ sessionId });
  const payload = await apiRequest(`/api/responses?${params.toString()}`, {
    method: "GET",
    signal
  });

  return payload.data || [];
}

export async function sendStaffResponse({
  sessionId,
  messageId,
  message,
  language = "en"
}) {
  const payload = await apiRequest("/api/responses", {
    method: "POST",
    body: JSON.stringify({
      sessionId,
      messageId,
      message,
      language
    })
  });

  return payload.data;
}

export async function confirmPatientResponse({ messageId, status }) {
  const payload = await apiRequest(
    `/api/messages/${encodeURIComponent(messageId)}/confirmation`,
    {
      method: "POST",
      body: JSON.stringify({ status })
    }
  );

  return payload.data;
}

export { API_BASE_URL };
