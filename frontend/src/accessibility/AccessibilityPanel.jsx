
import React from "react";
import {
  useAccessibility,
  LANGUAGES
} from "./AccessibilityProvider";

import "./accessibility.css";

export function AccessibilityPanel() {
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
    isSpeaking,
    stopSpeaking,
    speechError,
    t
  } = useAccessibility();

  return (
    <section
      className="a11y-panel"
      aria-labelledby="a11y-heading"
    >
      <h2 id="a11y-heading">
        {t("accessibilityTitle")}
      </h2>

      <div className="a11y-setting">
        <label htmlFor="a11y-language">
          {t("language")}
        </label>

        <select
          id="a11y-language"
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
          type="checkbox"
          checked={highContrast}
          onChange={e => setHighContrast(e.target.checked)}
        />
        <span>{t("highContrast")}</span>
      </label>

      <label className="a11y-toggle">
        <input
          type="checkbox"
          checked={reduceMotion}
          onChange={e => setReduceMotion(e.target.checked)}
        />
        <span>{t("reduceMotion")}</span>
      </label>

      {isSpeaking && (
        <button
          type="button"
          className="a11y-stop"
          onClick={stopSpeaking}
        >
          {t("stopReading")}
        </button>
      )}

      {speechError && (
        <p role="status" className="a11y-error">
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
