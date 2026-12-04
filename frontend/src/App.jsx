
import React, { useEffect, useMemo, useRef, useState } from "react";
import StaffDashboard from "./StaffDashboard";
import { useAccessibility } from "./accessibility/AccessibilityProvider";
import { AccessibilityPanel } from "./accessibility/AccessibilityPanel";
import {
  SUPPORTED_LANGUAGES,
  UI_TRANSLATIONS,
  getLanguageDisplayName,
  translate
} from "../../shared/translations.js";
import {
  confirmPatientResponse,
  createPatientRequest,
  fetchStaffResponses
} from "./services/api";
import {
  Heart, Droplets, Utensils, Stethoscope, Pill,
  HelpCircle, Volume2, Mic, MicOff,
  Languages, CheckCircle2, RotateCcw,
  MessageCircle, Accessibility, Send, Home, AlertTriangle, ArrowLeft
} from "lucide-react";

const POLL_INTERVAL_MS = 2500;

const requests = [
  { id: "water", icon: Droplets, color: "#dff3ff", foreground: "#0878bb" },
  { id: "food", icon: Utensils, color: "#fff0d9", foreground: "#bd751b" },
  { id: "doctor", icon: Stethoscope, color: "#e5e1ff", foreground: "#6653bb" },
  { id: "medicine", icon: Pill, color: "#e0f5e9", foreground: "#258454" },
  { id: "help", icon: HelpCircle, color: "#ffe4e8", foreground: "#d64e69" },
  { id: "emergency", icon: Heart, color: "#ffdddd", foreground: "#d33b3b" }
];

function PatientApp() {
  const {
    language,
    setLanguage,
    speak,
    stopSpeaking,
    audioAssistance,
    speechMode,
    voiceControls,
    hearingMode,
    onboardingCompleted,
    completeOnboarding,
    speechSupported,
    speechRecognitionSupported,
    voiceAvailableForLanguage,
    isVoiceAvailableFor,
    isSpeaking,
    speechError,
    activeAccessibilityModes
  } = useAccessibility();

  const [request, setRequest] = useState("");
  const [custom, setCustom] = useState("");
  const [pendingMessage, setPendingMessage] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState("");
  const [response, setResponse] = useState(null);
  const [handledResponseId, setHandledResponseId] = useState("");
  const [screen, setScreen] = useState("home");
  const [status, setStatus] = useState("");
  const [listening, setListening] = useState(false);
  const [listeningCommand, setListeningCommand] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [messageId, setMessageId] = useState("");
  const [showA11yPanel, setShowA11yPanel] = useState(false);

  const hasNavigatedRef = useRef(false);
  const prevScreenRef = useRef("home");
  const prevOnboardingRef = useRef(onboardingCompleted);
  const onboardingHeadingRef = useRef(null);
  const homeHeadingRef = useRef(null);
  const confirmHeadingRef = useRef(null);
  const waitingHeadingRef = useRef(null);
  const completeHeadingRef = useRef(null);
  const a11yHeadingRef = useRef(null);

  const t = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(UI_TRANSLATIONS.en.patient).map((key) => [
          key,
          translate(language, "patient", key)
        ])
      ),
    [language]
  );

  const announce = (msg) => {
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(msg));
  };

  function getSelectedMessage() {
    if (request === "custom") return custom.trim();
    return request ? t[request] : "";
  }

  function startSpeechRecognition(onTranscript, setActiveFlag) {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError(t.voiceUnsupported);
      announce(t.voiceUnsupported);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang =
      language === "hi" ? "hi-IN" :
      language === "kn" ? "kn-IN" : "en-IN";

    recognition.onstart = () => setActiveFlag(true);
    recognition.onend = () => setActiveFlag(false);
    recognition.onerror = () => setActiveFlag(false);

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
      if (transcript) {
        onTranscript(transcript);
      }
    };

    recognition.start();
  }

  function startVoiceInput() {
    startSpeechRecognition((transcript) => {
      setCustom(transcript);
      setRequest("custom");
      setError("");
      announce(`${t.selected}: ${transcript}`);
    }, setListening);
  }

  function handleOnboardingChoice(choice) {
    hasNavigatedRef.current = true;
    setError("");
    setVoiceFeedback("");

    if (choice === "yes") {
      completeOnboarding({ audioAssistance: true });
      announce(t.yesAudio);
      if (!hearingMode) {
        speak(t.yesAudio);
      }
    } else if (choice === "no") {
      completeOnboarding({ audioAssistance: false });
      announce(t.noAudio);
    } else if (choice === "customize") {
      completeOnboarding({});
      setShowA11yPanel(true);
      announce(t.customizeA11y);
    } else {
      completeOnboarding({});
      announce(t.skipSetup);
    }
  }

  function startOnboardingVoice() {
    startSpeechRecognition((transcript) => {
      const text = transcript.toLowerCase();
      setVoiceFeedback(`${t.voiceHeard}: "${transcript}"`);

      if (/(emergency|urgent|तत्काल|ತುರ್ತು)/.test(text)) {
        submitRequest(t.emergency);
      } else if (/(customize|setting|सुगम्यता|ಪ್ರವೇಶ)/.test(text)) {
        handleOnboardingChoice("customize");
      } else if (/(skip|छोड़|ಬಿಟ್ಟು)/.test(text)) {
        handleOnboardingChoice("skip");
      } else if (/(yes|enable|audio|हाँ|हा|ಹೌದು)/.test(text)) {
        handleOnboardingChoice("yes");
      } else if (/(no|without|नहीं|नही|ಇಲ್ಲ)/.test(text)) {
        handleOnboardingChoice("no");
      } else {
        setVoiceFeedback(t.voiceUnrecognized);
        announce(t.voiceUnrecognized);
      }
    }, setListeningCommand);
  }

  function handleVoiceCommand() {
    startSpeechRecognition((transcript) => {
      const text = transcript.toLowerCase();
      setVoiceFeedback(`${t.voiceHeard}: "${transcript}"`);
      setError("");

      if (screen === "confirm") {
        if (/(confirm|send|yes|पुष्टि|भेज|हाँ|ಖಚಿತ|ಕಳುಹಿಸ|ಹೌದು)/.test(text)) {
          submitRequest(pendingMessage);
          return;
        }
        if (/(back|change|edit|cancel|वापस|बदल|ಹಿಂದೆ|ಬದಲ)/.test(text)) {
          hasNavigatedRef.current = true;
          setScreen("home");
          return;
        }
      } else if (screen === "waiting" && response) {
        if (/(understood|समझ|ಅರ್ಥ)/.test(text)) {
          submitConfirmation("understood");
          return;
        }
        if (/(repeat|दोहरा|ಮತ್ತೆ)/.test(text)) {
          submitConfirmation("repeat");
          return;
        }
        if (/(help|मदद|ಸಹಾಯ)/.test(text)) {
          submitConfirmation("help");
          return;
        }
      } else if (screen === "home") {
        if (/(emergency|urgent|तत्काल|ತುರ್ತು)/.test(text)) {
          selectRequest("emergency");
          return;
        }
        if (/(doctor|डॉक्टर|ವೈದ್ಯ)/.test(text)) {
          selectRequest("doctor");
          return;
        }
        if (/(water|पानी|ನೀರು)/.test(text)) {
          selectRequest("water");
          return;
        }
        if (/(food|खाना|ಆಹಾರ)/.test(text)) {
          selectRequest("food");
          return;
        }
        if (/(medicine|दवा|ಔಷಧ)/.test(text)) {
          selectRequest("medicine");
          return;
        }
        if (/(help|मदद|ಸಹಾಯ)/.test(text)) {
          selectRequest("help");
          return;
        }
        if (/(send|next|confirm|भेज|ಕಳುಹಿಸ)/.test(text)) {
          reviewRequest();
          return;
        }

        setCustom(transcript);
        setRequest("custom");
        announce(`${t.selected}: ${transcript}`);
        return;
      }

      setVoiceFeedback(t.voiceUnrecognized);
      announce(t.voiceUnrecognized);
    }, setListeningCommand);
  }

  function selectRequest(id) {
    setRequest(id);
    setCustom("");
    setError("");
    announce(`${t.selected}: ${t[id]}`);
    if ((speechMode || audioAssistance) && !hearingMode) {
      speak(t[id]);
    }
  }

  function reviewRequest() {
    const message = getSelectedMessage();
    if (!message) {
      setError(t.emptyRequest);
      announce(t.emptyRequest);
      return;
    }

    hasNavigatedRef.current = true;
    setError("");
    setVoiceFeedback("");
    setPendingMessage(message);
    setScreen("confirm");
    announce(`${t.confirmRequestTitle}: ${message}`);
    if (audioAssistance && !hearingMode) {
      speak(`${t.confirmRequestTitle}. ${message}`);
    }
  }

  // Send patient request to backend
  async function submitRequest(messageOverride) {
    const message = (messageOverride || pendingMessage || getSelectedMessage()).trim();

    if (!message) {
      setError(t.emptyRequest);
      announce(t.emptyRequest);
      return;
    }

    if (submitting) return;

    hasNavigatedRef.current = true;
    setSubmitting(true);
    setError("");

    const activeSessionId = sessionId || "session-" + Date.now();

    try {
      const created = await createPatientRequest({
        sessionId: activeSessionId,
        message,
        language,
        accessibilityMode: activeAccessibilityModes
      });

      const finalMsg = created.message || message;
      setSessionId(created.sessionId || activeSessionId);
      setMessageId(created.id);
      setSubmittedMessage(finalMsg);
      setPendingMessage("");
      setResponse(null);
      setHandledResponseId("");
      setStatus(created.status || "pending");
      setScreen("waiting");
      announce(`${t.requestSent} ${t.selected}: ${finalMsg}`);
      if (audioAssistance && !hearingMode) {
        speak(`${t.requestSent}. ${t.selected}: ${finalMsg}`);
      }
    } catch (err) {
      console.error("Request submission error:", err);
      const errMsg = err.message || t.error;
      setError(errMsg);
      announce(errMsg);
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (screen !== "waiting" || !sessionId || !messageId || response) {
      return undefined;
    }

    const controller = new AbortController();

    async function pollResponses() {
      try {
        const items = await fetchStaffResponses(sessionId, {
          signal: controller.signal
        });

        const matching = items.filter((item) => item.messageId === messageId);
        const latest = matching[matching.length - 1];

        if (latest && latest.id !== handledResponseId) {
          setResponse(latest);
          setStatus("awaiting_confirmation");
          setError("");
          announce(`${t.response}: ${latest.message}`);
          if (audioAssistance && !hearingMode) {
            speak(latest.message, latest.language || language);
          }
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        console.error("Response polling error:", err);
        setError(err.message || t.error);
      }
    }

    pollResponses();
    const intervalId = setInterval(pollResponses, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      clearInterval(intervalId);
    };
  }, [
    screen,
    sessionId,
    messageId,
    response,
    handledResponseId,
    audioAssistance,
    hearingMode,
    language,
    speak,
    t.error,
    t.response
  ]);

  async function submitConfirmation(value) {
    if (!messageId || confirming) return;

    hasNavigatedRef.current = true;
    setConfirming(true);
    setError("");

    try {
      const updated = await confirmPatientResponse({
        messageId,
        status: value
      });

      if (response?.id) {
        setHandledResponseId(response.id);
      }

      const nextStatus = updated.status || value;
      setStatus(nextStatus);

      if (value === "repeat") {
        setResponse(null);
        announce(t.waiting);
        if (audioAssistance && !hearingMode) {
          speak(t.waiting);
        }
      } else {
        setScreen("complete");
        const doneMsg = value === "help" ? t.helpRecorded : t.thankyou;
        announce(doneMsg);
        if (audioAssistance && !hearingMode) {
          speak(doneMsg);
        }
      }
    } catch (err) {
      console.error("Confirmation error:", err);
      const errMsg = err.message || t.error;
      setError(errMsg);
      announce(errMsg);
    } finally {
      setConfirming(false);
    }
  }

  function reset() {
    hasNavigatedRef.current = true;
    stopSpeaking();
    setRequest("");
    setCustom("");
    setPendingMessage("");
    setSubmittedMessage("");
    setResponse(null);
    setHandledResponseId("");
    setStatus("");
    setError("");
    setVoiceFeedback("");
    setSessionId("");
    setMessageId("");
    setScreen("home");
    announce(t.welcome);
  }

  useEffect(() => {
    if (!hasNavigatedRef.current) {
      prevScreenRef.current = screen;
      prevOnboardingRef.current = onboardingCompleted;
      return;
    }

    const screenChanged = prevScreenRef.current !== screen;
    const onboardingChanged = prevOnboardingRef.current !== onboardingCompleted;

    prevScreenRef.current = screen;
    prevOnboardingRef.current = onboardingCompleted;

    if (!screenChanged && !onboardingChanged) return;

    requestAnimationFrame(() => {
      if (screen === "home" && !onboardingCompleted) {
        onboardingHeadingRef.current?.focus();
      } else if (screen === "home") {
        homeHeadingRef.current?.focus();
      } else if (screen === "confirm") {
        confirmHeadingRef.current?.focus();
      } else if (screen === "waiting") {
        waitingHeadingRef.current?.focus();
      } else if (screen === "complete") {
        completeHeadingRef.current?.focus();
      }
    });
  }, [screen, onboardingCompleted]);

  useEffect(() => {
    if (showA11yPanel) {
      requestAnimationFrame(() => {
        a11yHeadingRef.current?.focus();
      });
    }
  }, [showA11yPanel]);

  return (
    <div className="app">
      <a href="#main-content" className="skip-link">
        {t.skipToContent}
      </a>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Heart size={25} aria-hidden="true" />
          </div>

          <div>
            <h1>{t.title}</h1>
            <p>{t.subtitle}</p>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="a11y-trigger"
            onClick={() => setShowA11yPanel((prev) => !prev)}
            aria-expanded={showA11yPanel}
            aria-controls="patient-a11y-panel"
          >
            <Accessibility size={19} aria-hidden="true" />
            <span>{t.accessibility}</span>
          </button>

          <div className="language-picker">
            <Languages size={19} aria-hidden="true" />

            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                announce(e.target.options[e.target.selectedIndex].text);
              }}
              aria-label={t.selectLanguage}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main id="main-content" className="main-content" tabIndex={-1}>
        {showA11yPanel && (
          <div className="a11y-drawer">
            <AccessibilityPanel
              id="patient-a11y-panel"
              headingRef={a11yHeadingRef}
              onReplayOnboarding={() => {
                hasNavigatedRef.current = true;
                setShowA11yPanel(false);
                setScreen("home");
                if (audioAssistance && !hearingMode) {
                  speak(`${t.onboardingTitle}. ${t.onboardingQuestion}`);
                }
              }}
            />
          </div>
        )}

        {(speechMode || hearingMode || voiceControls) && (
          <div className="visual-alert-banner" role="status" aria-live="polite">
            {speechMode && <p>{t.speechActive}</p>}
            {hearingMode && <p>{t.hearingActive}</p>}
            {voiceControls && <p>{t.voiceControlsActive}</p>}
          </div>
        )}

        {voiceControls && (screen === "home" || screen === "confirm" || (screen === "waiting" && response)) && (
          <section className="voice-command-bar" aria-label={t.voiceControlsActive}>
            {speechRecognitionSupported ? (
              <>
                <div className="voice-command-row">
                  <button
                    type="button"
                    className="voice-button"
                    onClick={handleVoiceCommand}
                  >
                    {listeningCommand ? <MicOff size={20} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
                    <span>{listeningCommand ? t.listening : t.voiceCommandButton}</span>
                  </button>

                  {voiceFeedback && (
                    <p role="status" className="voice-feedback">
                      {voiceFeedback}
                    </p>
                  )}
                </div>
                <p className="voice-command-hint">{t.voiceCommandHint}</p>
              </>
            ) : (
              <p role="status" className="voice-command-hint">
                {t.voiceUnsupported}
              </p>
            )}
          </section>
        )}

        {speechError && (
          <p className="a11y-inline-status" role="status">
            {speechError}
          </p>
        )}

        {screen === "home" && (
          <section className="emergency-bypass" aria-label={t.emergency}>
            <button
              type="button"
              className="emergency-bypass-button"
              onClick={() => submitRequest(t.emergency)}
              disabled={submitting}
            >
              <AlertTriangle size={22} aria-hidden="true" />
              <span>{t.emergencyBypass}</span>
            </button>
          </section>
        )}

        {screen === "home" && !onboardingCompleted && (
          <>
            <section
              className="onboarding-card"
              aria-labelledby="onboarding-heading"
            >
              <div className="welcome-icon">
                <Accessibility size={37} aria-hidden="true" />
              </div>

              <h2 id="onboarding-heading" ref={onboardingHeadingRef} tabIndex={-1}>
                {t.onboardingTitle}
              </h2>

              <p className="onboarding-question">{t.onboardingQuestion}</p>
              <p className="onboarding-hint">{t.onboardingHint}</p>

              <div className="onboarding-audio-actions">
                <button
                  type="button"
                  className="listen-button"
                  onClick={() =>
                    speak(`${t.onboardingTitle}. ${t.onboardingQuestion} ${t.onboardingChoicesCue}`)
                  }
                >
                  <Volume2 size={19} aria-hidden="true" /> {t.listenInstructions}
                </button>

                {isSpeaking && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={stopSpeaking}
                  >
                    {t.stopSpeaking}
                  </button>
                )}

                {speechRecognitionSupported && (
                  <button
                    type="button"
                    className="voice-button"
                    onClick={startOnboardingVoice}
                  >
                    {listeningCommand ? <MicOff size={19} aria-hidden="true" /> : <Mic size={19} aria-hidden="true" />}
                    <span>{listeningCommand ? t.listening : t.answerByVoice}</span>
                  </button>
                )}
              </div>

              {!speechRecognitionSupported && (
                <p role="status" className="a11y-inline-note">
                  {t.voiceUnsupported}
                </p>
              )}

              {voiceFeedback && !voiceControls && (
                <p role="status" className="voice-feedback">
                  {voiceFeedback}
                </p>
              )}

              {(!speechSupported || !voiceAvailableForLanguage) && (
                <p role="status" className="a11y-inline-note">
                  {!speechSupported ? t.speechUnavailable : t.voiceUnavailableForLang}
                </p>
              )}

              <div className="onboarding-choices">
                <button
                  type="button"
                  className="onboarding-choice primary"
                  onClick={() => handleOnboardingChoice("yes")}
                >
                  {t.yesAudio}
                </button>

                <button
                  type="button"
                  className="onboarding-choice"
                  onClick={() => handleOnboardingChoice("no")}
                >
                  {t.noAudio}
                </button>

                <button
                  type="button"
                  className="onboarding-choice"
                  onClick={() => handleOnboardingChoice("customize")}
                >
                  {t.customizeA11y}
                </button>

                <button
                  type="button"
                  className="onboarding-choice subtle"
                  onClick={() => handleOnboardingChoice("skip")}
                >
                  {t.skipSetup}
                </button>
              </div>
            </section>
          </>
        )}

        {screen === "home" && onboardingCompleted && (
          <>
            <section className="welcome">
              <div className="welcome-icon">
                <Accessibility size={37} aria-hidden="true" />
              </div>

              <h2 ref={homeHeadingRef} tabIndex={-1}>{t.welcome}</h2>
              <p>{t.choose}</p>
            </section>

            <section className="request-grid">
              {requests.map((item) => {
                const Icon = item.icon;

                return (
                  <div key={item.id} className="request-card-item">
                    <button
                      type="button"
                      className={`request-card ${
                        request === item.id ? "selected" : ""
                      }`}
                      onClick={() => selectRequest(item.id)}
                      aria-pressed={request === item.id}
                    >
                      <span
                        className="request-icon"
                        style={{
                          backgroundColor: item.color,
                          color: item.foreground
                        }}
                      >
                        <Icon size={39} strokeWidth={1.9} aria-hidden="true" />
                      </span>

                      <span className="request-label">
                        {t[item.id]}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="card-speak"
                      onClick={() => speak(t[item.id])}
                      aria-label={`${t.speak}: ${t[item.id]}`}
                    >
                      <Volume2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </section>

            <section className="custom-section">
              <h3>{t.custom}</h3>

              <textarea
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  setRequest("custom");
                  setError("");
                }}
                placeholder={t.placeholder}
                aria-label={t.custom}
              />

              <div className="custom-actions">
                <button
                  type="button"
                  className="voice-button"
                  onClick={startVoiceInput}
                  disabled={!speechRecognitionSupported}
                >
                  {listening ? <MicOff size={20} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
                  {listening ? t.listening : t.voice}
                </button>

                <button
                  type="button"
                  className="listen-button"
                  onClick={() => speak(custom)}
                  disabled={!custom.trim()}
                >
                  <Volume2 size={19} aria-hidden="true" /> {t.speak}
                </button>
              </div>

              {!speechRecognitionSupported && (
                <p role="status" className="a11y-inline-note">
                  {t.voiceUnsupported}
                </p>
              )}
            </section>

            <button
              type="button"
              className="submit-button"
              onClick={reviewRequest}
              disabled={
                (!request && !custom.trim()) || submitting
              }
            >
              <Send size={21} aria-hidden="true" />
              {submitting ? t.sending : t.send}
            </button>

            {error && (
              <p
                role="alert"
                style={{
                  color: "#d33b3b",
                  textAlign: "center",
                  marginTop: "12px"
                }}
              >
                {error}
              </p>
            )}
          </>
        )}

        {screen === "confirm" && (
          <section className="status-panel confirm-panel" aria-labelledby="confirm-heading">
            <div className="status-icon">
              <Send size={40} aria-hidden="true" />
            </div>

            <h2 id="confirm-heading" ref={confirmHeadingRef} tabIndex={-1}>
              {t.confirmRequestTitle}
            </h2>

            <p className="confirm-hint">{t.confirmRequestHint}</p>

            <p className="request-summary confirm-preview">
              {t.selected}: <strong>{pendingMessage}</strong>
            </p>

            <div className="waiting-actions">
              <button
                type="button"
                className="listen-button"
                onClick={() => speak(pendingMessage)}
              >
                <Volume2 size={20} aria-hidden="true" /> {t.speak}
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  className="listen-button"
                  onClick={stopSpeaking}
                >
                  {t.stopSpeaking}
                </button>
              )}
            </div>

            {error && (
              <p
                role="alert"
                style={{
                  color: "#d33b3b",
                  textAlign: "center",
                  marginTop: "12px"
                }}
              >
                {error}
              </p>
            )}

            <div className="confirm-actions">
              <button
                type="button"
                className="submit-button"
                onClick={() => submitRequest(pendingMessage)}
                disabled={submitting}
              >
                <Send size={21} aria-hidden="true" />
                {submitting ? t.sending : t.confirmAndSend}
              </button>

              <button
                type="button"
                className="secondary-action-button"
                onClick={() => {
                  hasNavigatedRef.current = true;
                  setScreen("home");
                }}
                disabled={submitting}
              >
                <ArrowLeft size={20} aria-hidden="true" />
                {t.backToEdit}
              </button>
            </div>
          </section>
        )}

        {screen === "waiting" && (
          <section className="status-panel" aria-labelledby="waiting-heading">
            <div className="status-icon">
              <MessageCircle size={42} aria-hidden="true" />
            </div>

            <h2 id="waiting-heading" ref={waitingHeadingRef} tabIndex={-1}>
              {t.requestSent}
            </h2>

            <p className="request-summary">
              {t.selected}: {submittedMessage}
            </p>

            <div className="waiting-actions">
              <button
                type="button"
                className="listen-button"
                onClick={() => speak(submittedMessage)}
              >
                <Volume2 size={20} aria-hidden="true" /> {t.speak}
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  className="listen-button"
                  onClick={stopSpeaking}
                >
                  {t.stopSpeaking}
                </button>
              )}
            </div>

            {error && (
              <p
                role="alert"
                style={{
                  color: "#d33b3b",
                  textAlign: "center",
                  marginTop: "12px"
                }}
              >
                {error}
              </p>
            )}

            {response ? (
              <div className="staff-response" aria-live="polite">
                {hearingMode && (
                  <p className="visual-response-badge" role="status">
                    {t.visualAlert}
                  </p>
                )}

                <h3>{t.response}</h3>
                <p>{response.message}</p>
                {response.language && (
                  <p className="demo-note">
                    {t.responseLanguageLabel}:{" "}
                    {getLanguageDisplayName(response.language, language)}
                  </p>
                )}

                {(!speechSupported || !isVoiceAvailableFor(response.language || language)) && (
                  <p role="status" className="a11y-inline-note">
                    {!speechSupported
                      ? translate(response.language || language, "accessibility", "speechUnavailable")
                      : translate(response.language || language, "accessibility", "voiceUnavailableForLang")}
                  </p>
                )}

                <div className="waiting-actions">
                  <button
                    type="button"
                    className="listen-button"
                    onClick={() => speak(response.message, response.language || language)}
                  >
                    <Volume2 size={20} aria-hidden="true" /> {t.speak}
                  </button>

                  {isSpeaking && (
                    <button
                      type="button"
                      className="listen-button"
                      onClick={stopSpeaking}
                    >
                      {t.stopSpeaking}
                    </button>
                  )}
                </div>

                <h3>{t.confirmation}</h3>

                <div className="confirmation-actions">
                  <button
                    type="button"
                    onClick={() => submitConfirmation("understood")}
                    disabled={confirming}
                  >
                    <CheckCircle2 aria-hidden="true" /> {t.understood}
                  </button>

                  <button
                    type="button"
                    onClick={() => submitConfirmation("repeat")}
                    disabled={confirming}
                  >
                    <RotateCcw aria-hidden="true" /> {t.repeat}
                  </button>

                  <button
                    type="button"
                    onClick={() => submitConfirmation("help")}
                    disabled={confirming}
                  >
                    <HelpCircle aria-hidden="true" /> {t.needHelp}
                  </button>
                </div>
              </div>
            ) : (
              <div className="waiting-message" role="status" aria-live="polite">
                <div className="loader" aria-hidden="true" />
                <p>{t.waiting}</p>
                {status === "repeat_requested" && (
                  <p className="demo-note">{t.repeat}</p>
                )}
                <p className="demo-note">{t.noResponse}</p>
              </div>
            )}
          </section>
        )}

        {screen === "complete" && (
          <section className="status-panel" aria-labelledby="complete-heading">
            <div className="status-icon success-icon">
              <CheckCircle2 size={48} aria-hidden="true" />
            </div>

            <h2 id="complete-heading" ref={completeHeadingRef} tabIndex={-1}>
              {status === "help_requested" ? t.helpRecorded : t.thankyou}
            </h2>

            <button type="button" className="submit-button" onClick={reset}>
              <Home size={21} aria-hidden="true" /> {t.back}
            </button>
          </section>
        )}

      </main>

      <footer className="footer">
        <Heart size={16} aria-hidden="true" /> {t.footerText}
      </footer>

    </div>
  );
}

function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return path === "/staff" ? <StaffDashboard /> : <PatientApp />;
}

export default App;
