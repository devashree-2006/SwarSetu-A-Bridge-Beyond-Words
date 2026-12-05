import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Languages, MessageSquare, Send } from "lucide-react";
import {
  SUPPORTED_LANGUAGES,
  getLanguageDisplayName
} from "../../../shared/translations.js";
import {
  STAFF_QUICK_REPLIES,
  getTranslatedPatientRequest
} from "../../../shared/phrases.js";

function formatDateTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function ResponsePanel({
  panelRef = null,
  queueCount = 0,
  onBackToQueue = null,
  selectedRequest,
  parentRequest = null,
  followUpRequests = [],
  responses = [],
  history = [],
  sending = false,
  updatingStatus = false,
  sendError = "",
  actionSuccess = "",
  staffLanguage = "en",
  t,
  onSendResponse,
  onUpdateStatus,
  onSelectRequest
}) {
  const [response, setResponse] = useState("");
  const [language, setLanguage] = useState("en");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    const reqLang = selectedRequest?.language;
    if (reqLang === "en" || reqLang === "hi" || reqLang === "kn") {
      setLanguage(reqLang);
    } else {
      setLanguage("en");
    }
    setValidationError("");
  }, [selectedRequest?.id, selectedRequest?.language]);

  async function handleSend() {
    if (!response.trim()) {
      setValidationError(t.validationEmpty);
      return;
    }

    setValidationError("");
    const flaggedResp = responses.find(
      (item) => item.needsClarification && !item.clarificationResolved
    );
    const ok = await onSendResponse(
      selectedRequest,
      response.trim(),
      language,
      flaggedResp?.id
    );
    if (ok) {
      setResponse("");
    }
  }

  if (!selectedRequest) {
    return (
      <section className="panel response-panel empty-response">
        <MessageSquare size={40} aria-hidden="true" />
        <h2>{t.emptyPanelTitle}</h2>
        <p>{t.emptyPanelSubtitle}</p>
      </section>
    );
  }

  const statusLabels = {
    submitted: t.statusSubmitted,
    received: t.statusReceived,
    in_progress: t.statusInProgress,
    staff_responded: t.statusStaffResponded,
    completed: t.statusCompleted,
    repeat_requested: t.statusRepeatRequested,
    clarification_needed: t.statusClarificationNeeded,
    further_assistance: t.statusFurtherAssistance
  };

  const confirmationLabels = {
    understood: t.confirmUnderstood,
    repeat: t.confirmRepeat,
    clarification: t.confirmClarification,
    help: t.confirmHelp
  };

  const messageResponses = responses.filter(
    (item) => item.messageId === selectedRequest.id
  );
  const unresolvedClarificationResp = messageResponses.find(
    (item) => item.needsClarification && !item.clarificationResolved
  );
  const hasClarificationPending =
    Boolean(selectedRequest.needsClarification) ||
    selectedRequest.status === "clarification_needed" ||
    Boolean(unresolvedClarificationResp);

  const accessibilityModes =
    Array.isArray(selectedRequest.accessibilityMode) &&
    selectedRequest.accessibilityMode.length > 0
      ? selectedRequest.accessibilityMode
      : [];

  const hasHearingMode =
    accessibilityModes.includes("Hearing") ||
    accessibilityModes.includes("Visual Mode");
  const hasSpeechMode = accessibilityModes.some((mode) =>
    mode.startsWith("Speech")
  );
  const hasVoiceControls =
    accessibilityModes.includes("Voice Controls") ||
    accessibilityModes.includes("Voice-First");
  const hasMotorMode = accessibilityModes.includes("Motor Support");

  const translatedMeaning = getTranslatedPatientRequest(
    selectedRequest.message,
    staffLanguage
  );

  const isUrgent =
    selectedRequest.priority === "urgent" &&
    selectedRequest.status !== "completed";

  return (
    <section
      id="staff-response-panel"
      ref={panelRef}
      className="panel response-panel"
    >
      {onBackToQueue && (
        <button
          type="button"
          className="mobile-back-queue-btn"
          onClick={onBackToQueue}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>
            {t.incomingTitle} ({queueCount})
          </span>
        </button>
      )}

      <div className="panel-heading">
        <div>
          <h2>{t.panelTitle}</h2>
          <p>{t.panelSubtitle}</p>
        </div>

        {isUrgent && (
          <span className="urgent-pill">
            <AlertTriangle size={14} aria-hidden="true" />
            {t.urgentBadge}
          </span>
        )}
      </div>

      <div className={`patient-message ${isUrgent ? "urgent-box" : ""}`}>
        <strong>
          {t.sessionLabel}: {selectedRequest.sessionId}
        </strong>

        <div className="patient-original-box">
          <small>{t.originalMessageLabel}:</small>
          <p>{selectedRequest.message}</p>
        </div>

        {translatedMeaning && translatedMeaning !== selectedRequest.message && (
          <div className="translated-meaning">
            <small>{t.translatedMeaningLabel}:</small>
            <p>{translatedMeaning}</p>
          </div>
        )}

        {!translatedMeaning &&
          selectedRequest.language &&
          selectedRequest.language !== staffLanguage && (
            <p className="custom-translation-note">{t.customMessageNote}</p>
          )}

        <div className="patient-meta-grid">
          <small>
            {t.languageLabel}:{" "}
            {getLanguageDisplayName(selectedRequest.language, staffLanguage)}
          </small>
          <small>
            {t.statusLabel}:{" "}
            {statusLabels[selectedRequest.status] || selectedRequest.status}
          </small>
          <small>
            {t.confirmationLabel}:{" "}
            {selectedRequest.confirmation
              ? confirmationLabels[selectedRequest.confirmation] ||
                selectedRequest.confirmation
              : t.confirmNone}
          </small>
          <small>
            {t.receivedLabel}: {formatDateTime(selectedRequest.createdAt)}
          </small>
          {selectedRequest.confirmedAt && (
            <small>
              {t.confirmedAtLabel}:{" "}
              {formatDateTime(selectedRequest.confirmedAt)}
            </small>
          )}
        </div>

        <div className="panel-a11y-row">
          <small>{t.a11yModesLabel}:</small>
          {accessibilityModes.length > 0 ? (
            <div className="a11y-badges">
              {accessibilityModes.map((mode) => (
                <span key={mode} className="a11y-badge">
                  {t.modeLabels?.[mode] || mode}
                </span>
              ))}
            </div>
          ) : (
            <small>{t.a11yStandard}</small>
          )}
        </div>

        {(hasHearingMode || hasSpeechMode || hasVoiceControls || hasMotorMode) && (
          <p className="a11y-staff-hint">
            {[
              hasHearingMode ? t.hintHearing : "",
              hasSpeechMode ? t.hintSpeech : "",
              hasVoiceControls ? t.hintVoice : "",
              hasMotorMode ? t.hintMotor : ""
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
      </div>

      {hasClarificationPending && (
        <div className="clarification-alert-box" role="status">
          <strong>
            <AlertTriangle size={16} aria-hidden="true" />{" "}
            {t.clarificationAlertTitle}
          </strong>
          {(selectedRequest.clarificationNote ||
            unresolvedClarificationResp?.clarificationNote) && (
            <p>
              {selectedRequest.clarificationNote ||
                unresolvedClarificationResp?.clarificationNote}
            </p>
          )}
        </div>
      )}

      {parentRequest && (
        <div className="linked-context-box">
          <div className="linked-context-header">
            <strong>{t.originalRequestLabel}</strong>
            {onSelectRequest && (
              <button
                type="button"
                className="status-action-btn"
                onClick={() => onSelectRequest(parentRequest)}
              >
                {parentRequest.message}
              </button>
            )}
          </div>
          <p>{parentRequest.message}</p>
          {Array.isArray(parentRequest.responses) &&
            parentRequest.responses.length > 0 && (
              <small>
                {parentRequest.responses[parentRequest.responses.length - 1].message}
              </small>
            )}
        </div>
      )}

      <div className="staff-actions-workbench">
        <div className="status-action-bar">
          <span className="status-actions-title">{t.statusActionsLabel}</span>
          <div className="status-actions-buttons">
            <button
              type="button"
              className="status-action-btn"
              onClick={() => onUpdateStatus?.(selectedRequest, "received")}
              disabled={updatingStatus || selectedRequest.status === "received"}
            >
              {t.markReceived}
            </button>
            <button
              type="button"
              className="status-action-btn"
              onClick={() => onUpdateStatus?.(selectedRequest, "in_progress")}
              disabled={updatingStatus || selectedRequest.status === "in_progress"}
            >
              {updatingStatus ? t.updatingStatus : t.markInProgress}
            </button>
            <button
              type="button"
              className="status-action-btn success"
              onClick={() => onUpdateStatus?.(selectedRequest, "completed")}
              disabled={updatingStatus || selectedRequest.status === "completed"}
            >
              {t.markCompleted}
            </button>
            <button
              type="button"
              className="status-action-btn warn"
              onClick={() => onUpdateStatus?.(selectedRequest, "further_assistance")}
              disabled={updatingStatus || selectedRequest.status === "further_assistance"}
            >
              {t.askMoreInfo}
            </button>
          </div>
        </div>

        <div className="staff-reply-composer">
          <label htmlFor="response-language">
            <Languages size={17} aria-hidden="true" /> {t.responseLanguageLabel}
          </label>

          <select
            id="response-language"
            name="responseLanguage"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            disabled={sending}
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} ({getLanguageDisplayName(lang.code, staffLanguage)})
              </option>
            ))}
          </select>

          <div className="quick-replies-box">
            <span className="quick-replies-title">{t.quickRepliesLabel}</span>
            <p className="quick-replies-note">{t.quickRepliesNote}</p>

            <div className="quick-replies-grid">
              {STAFF_QUICK_REPLIES.map((reply) => {
                const replyText = reply.text[language] || reply.text.en;
                const meaningText = reply.text[staffLanguage];

                return (
                  <button
                    type="button"
                    key={reply.id}
                    className="quick-reply-btn"
                    onClick={() => {
                      setResponse(replyText);
                      if (validationError) setValidationError("");
                    }}
                    disabled={sending}
                  >
                    <span>{replyText}</span>
                    {staffLanguage !== language && meaningText && (
                      <small>{meaningText}</small>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <label htmlFor="staff-response">{t.yourResponseLabel}</label>

          <textarea
            id="staff-response"
            name="staffResponse"
            placeholder={t.responsePlaceholder}
            value={response}
            onChange={(e) => {
              setResponse(e.target.value);
              if (validationError) setValidationError("");
            }}
            rows="4"
            disabled={sending}
          />

          {(validationError || sendError) && (
            <p className="panel-error" role="alert">
              {validationError || sendError}
            </p>
          )}

          {actionSuccess && !validationError && !sendError && (
            <p className="panel-success" role="status" aria-live="polite">
              {actionSuccess}
            </p>
          )}

          <button
            type="button"
            className="send-button"
            onClick={handleSend}
            disabled={sending}
          >
            <Send size={17} aria-hidden="true" />
            {sending
              ? t.sendingButton
              : hasClarificationPending
                ? t.sendClarificationButton
                : t.sendButton}
          </button>
        </div>
      </div>

      {followUpRequests.length > 0 && (
        <div className="linked-context-box">
          <strong>{t.linkedFollowUpsTitle} ({followUpRequests.length})</strong>
          <div className="linked-followup-list">
            {followUpRequests.map((item) => (
              <button
                key={item.id}
                type="button"
                className="status-action-btn"
                onClick={() => onSelectRequest?.(item)}
              >
                <span>{item.message}</span>
                <small>{statusLabels[item.status] || item.status}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {messageResponses.length > 0 && (
        <div className="response-history">
          <h3>
            {t.sentResponsesTitle} ({messageResponses.length})
          </h3>
          {messageResponses.map((item) => (
            <div
              key={item.id}
              className={`response-history-item ${
                item.needsClarification && !item.clarificationResolved
                  ? "needs-clarification"
                  : ""
              }`}
            >
              <div className="response-history-row">
                <p>{item.message}</p>
                {item.needsClarification && !item.clarificationResolved && (
                  <span className="clarification-pill">
                    {t.clarificationBadge}
                  </span>
                )}
                {item.needsClarification && item.clarificationResolved && (
                  <span className="responded-pill">
                    {t.clarificationResolvedBadge}
                  </span>
                )}
              </div>
              {item.clarificationNote && (
                <p className="clarification-note-text">{item.clarificationNote}</p>
              )}
              <small>
                {getLanguageDisplayName(item.language, staffLanguage)} ·{" "}
                {formatDateTime(item.createdAt)}
              </small>
            </div>
          ))}
        </div>
      )}

      {history.length > 0 && (
        <div className="response-history">
          <h3>{t.timelineTitle}</h3>
          {history.map((item) => (
            <div key={item.id} className="response-history-item">
              <p>
                {statusLabels[item.status] || item.status}
              </p>
              <small>{formatDateTime(item.createdAt)}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default ResponsePanel;
