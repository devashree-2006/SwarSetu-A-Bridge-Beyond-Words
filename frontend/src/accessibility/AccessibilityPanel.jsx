
import React from "react";
import {
  useAccessibility,
  LANGUAGES
} from "./AccessibilityProvider";

import "./accessibility.css";

export function AccessibilityPanel({
  id = "a11y-panel",
  headingRef = null,
  onReplayOnboarding
}) {
  const {
    language,
    setLanguage,
    fontScale,
    increaseText,
    decreaseText,
    highContrast,
    setHighContrast,
    reduceMotion,
    setReduceMotion,
    audioAssistance,
    setAudioAssistance,
    speechMode,
    setSpeechMode,
    voiceControls,
    setVoiceControls,
    setMicConsentGiven,
    hearingMode,
    setHearingMode,
    motorMode,
    setMotorMode,
    caregiverMode,
    setCaregiverMode,
    replayOnboarding,
    speechSupported,
    speechRecognitionSupported,
    micPermissionState,
    requestMicrophonePermission,
    voiceAvailableForLanguage,
    isSpeaking,
    stopSpeaking,
    speechError,
    t
  } = useAccessibility();

  const micStatusText =
    micPermissionState === "granted"
      ? t("micGranted")
      : micPermissionState === "denied"
        ? t("micDenied")
        : micPermissionState === "unsupported" || micPermissionState === "unavailable"
          ? t("micUnsupported")
          : t("micPrompt");

  const handleReplay = () => {
    replayOnboarding();
    onReplayOnboarding?.();
  };

  return (
    <section
      id={id}
      className="a11y-panel"
      aria-labelledby="a11y-heading"
    >
      <h2 id="a11y-heading" ref={headingRef} tabIndex={-1}>
        {t("accessibilityTitle")}
      </h2>

      <div className="a11y-setting">
        <label htmlFor="a11y-language">
          {t("language")}
        </label>

        <select
          id="a11y-language"
          name="a11yLanguage"
          value={language}
          onChange={e => setLanguage(e.target.value)}
        >
          {LANGUAGES.map(item => (
            <option key={item.code} value={item.code}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      <div className="a11y-setting">
        <span>{t("textSize")}</span>

        <div className="a11y-buttons">
          <button
            type="button"
            onClick={decreaseText}
            disabled={fontScale <= 1}
            aria-label={t("smallerText")}
          >
            A−
          </button>

          <span>{Math.round(fontScale * 100)}%</span>

          <button
            type="button"
            onClick={increaseText}
            disabled={fontScale >= 1.5}
            aria-label={t("largerText")}
          >
            A+
          </button>
        </div>
      </div>

      <label className="a11y-toggle">
        <input
          id={`${id}-high-contrast`}
          name="highContrast"
          type="checkbox"
          checked={highContrast}
          onChange={e => setHighContrast(e.target.checked)}
        />
        <span>{t("highContrast")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          id={`${id}-reduce-motion`}
          name="reduceMotion"
          type="checkbox"
          checked={reduceMotion}
          onChange={e => setReduceMotion(e.target.checked)}
        />
        <span>{t("reduceMotion")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          id={`${id}-audio-assistance`}
          name="audioAssistance"
          type="checkbox"
          checked={audioAssistance}
          onChange={e => setAudioAssistance(e.target.checked)}
        />
        <span>{t("audioAssistance")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          id={`${id}-speech-mode`}
          name="speechMode"
          type="checkbox"
          checked={speechMode}
          onChange={e => setSpeechMode(e.target.checked)}
        />
        <span>{t("speechMode")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          id={`${id}-voice-controls`}
          name="voiceControls"
          type="checkbox"
          checked={voiceControls}
          disabled={!speechRecognitionSupported && !voiceControls}
          onChange={e => {
            const checked = e.target.checked;
            setVoiceControls(checked);
            if (checked && !speechMode) {
              setMicConsentGiven(true);
            }
          }}
        />
        <span>{t("voiceControls")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          id={`${id}-hearing-mode`}
          name="hearingMode"
          type="checkbox"
          checked={hearingMode}
          onChange={e => setHearingMode(e.target.checked)}
        />
        <span>{t("hearingMode")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          id={`${id}-motor-mode`}
          name="motorMode"
          type="checkbox"
          checked={motorMode}
          onChange={e => {
            const checked = e.target.checked;
            setMotorMode(checked);
            if (
              checked &&
              !speechMode &&
              speechRecognitionSupported &&
              (micPermissionState === "prompt" || micPermissionState === "unknown")
            ) {
              requestMicrophonePermission();
            }
          }}
        />
        <span>{t("motorMode")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          id={`${id}-caregiver-mode`}
          name="caregiverMode"
          type="checkbox"
          checked={caregiverMode}
          onChange={e => setCaregiverMode(e.target.checked)}
        />
        <span>{t("caregiverMode")}</span>
      </label>

      {(!speechSupported || !voiceAvailableForLanguage) && (
        <p role="status" className="a11y-voice-note">
          {!speechSupported ? t("speechUnavailable") : t("voiceUnavailableForLang")}
        </p>
      )}

      {!speechRecognitionSupported && (
        <p role="status" className="a11y-voice-note">
          {t("voiceInputUnavailable")}
        </p>
      )}

      {speechRecognitionSupported && !speechMode && (
        <p role="status" className="a11y-voice-note">
          {t("micStatusLabel")}: {micStatusText}
        </p>
      )}

      <div className="a11y-panel-actions">
        {speechRecognitionSupported && !speechMode && micPermissionState !== "granted" && (
          <button
            type="button"
            className="a11y-replay"
            onClick={() => requestMicrophonePermission()}
          >
            {t("enableMicButton")}
          </button>
        )}

        {isSpeaking && (
          <button
            type="button"
            className="a11y-stop"
            onClick={stopSpeaking}
          >
            {t("stopReading")}
          </button>
        )}

        <button
          type="button"
          className="a11y-replay"
          onClick={handleReplay}
        >
          {t("replayOnboarding")}
        </button>
      </div>

      {speechError && (
        <p role="alert" className="a11y-error">
          {speechError}
        </p>
      )}
    </section>
  );
}

export function SpeakButton({ text, label }) {
  const { speak, stopSpeaking, isSpeaking, t } =
    useAccessibility();

  const handleClick = () => {
    if (isSpeaking) {
      stopSpeaking();
    } else {
      speak(text);
    }
  };

  return (
    <button
      type="button"
      className="a11y-speak-button"
      onClick={handleClick}
      disabled={!String(text ?? "").trim()}
      aria-pressed={isSpeaking}
    >
      {isSpeaking ? t("stopReading") : (label || t("readAloud"))}
    </button>
  );
}
