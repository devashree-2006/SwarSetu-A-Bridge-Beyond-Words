
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import {
  SUPPORTED_LANGUAGES,
  VALID_LANGUAGE_CODES,
  translate
} from "../../../shared/translations.js";

const AccessibilityContext = createContext(null);

const STORAGE_KEY = "swarsetu-accessibility";

export const LANGUAGES = SUPPORTED_LANGUAGES.map(item => ({
  code: item.code,
  name: item.nativeName,
  speech: item.speech
}));

export const DEFAULT_PREFERENCES = {
  language: "en",
  fontScale: 1,
  highContrast: false,
  reduceMotion: false,
  audioAssistance: false,
  speechMode: false,
  voiceControls: false,
  hearingMode: false,
  motorMode: false,
  micConsentGiven: false,
  onboardingCompleted: false
};

export function sanitizePreferences(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_PREFERENCES };
  }

  const parsedScale = Number(raw.fontScale);
  const clampedScale = Number.isFinite(parsedScale)
    ? Math.min(1.5, Math.max(1, Number(parsedScale.toFixed(1))))
    : DEFAULT_PREFERENCES.fontScale;

  return {
    language: ["en", "hi", "kn"].includes(raw.language)
      ? raw.language
      : DEFAULT_PREFERENCES.language,
    fontScale: clampedScale,
    highContrast: Boolean(raw.highContrast),
    reduceMotion: Boolean(raw.reduceMotion),
    audioAssistance: Boolean(raw.audioAssistance),
    speechMode: Boolean(raw.speechMode),
    voiceControls: Boolean(raw.voiceControls),
    hearingMode: Boolean(raw.hearingMode),
    motorMode: Boolean(raw.motorMode),
    micConsentGiven: Boolean(raw.micConsentGiven),
    onboardingCompleted: Boolean(raw.onboardingCompleted)
  };
}

export function findVoiceForLanguage(voices, langCode) {
  if (!Array.isArray(voices) || voices.length === 0) {
    return null;
  }

  const targetLocale = (
    LANGUAGES.find(item => item.code === langCode)?.speech || langCode
  )
    .toLowerCase()
    .replace("_", "-");
  const normalizedCode = String(langCode || "en").toLowerCase();

  const exactMatch = voices.find(
    voice =>
      typeof voice?.lang === "string" &&
      voice.lang.toLowerCase().replace("_", "-") === targetLocale
  );

  if (exactMatch) {
    return exactMatch;
  }

  return (
    voices.find(voice => {
      if (typeof voice?.lang !== "string") return false;
      const vLang = voice.lang.toLowerCase().replace("_", "-");
      return vLang === normalizedCode || vLang.startsWith(`${normalizedCode}-`);
    }) || null
  );
}

function loadPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function AccessibilityProvider({ children }) {
  const [preferences, setPreferences] = useState(loadPreferences);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState("unknown");
  const speechWatchdogRef = useRef(null);
  const utteranceSeqRef = useRef(0);
  const [availableVoices, setAvailableVoices] = useState(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      return window.speechSynthesis.getVoices();
    }
    return [];
  });

  const {
    language,
    fontScale,
    highContrast,
    reduceMotion,
    audioAssistance,
    speechMode,
    voiceControls,
    hearingMode,
    motorMode,
    micConsentGiven,
    onboardingCompleted
  } = preferences;

  const updatePreference = useCallback((key, value) => {
    setPreferences(prev => ({
      ...prev,
      [key]: value
    }));
  }, []);

  const completeOnboarding = useCallback((overrides = {}) => {
    setPreferences(prev =>
      sanitizePreferences({
        ...prev,
        ...overrides,
        onboardingCompleted: true
      })
    );
  }, []);

  const replayOnboarding = useCallback(() => {
    setPreferences(prev => ({
      ...prev,
      onboardingCompleted: false
    }));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return undefined;
    }

    const syncVoices = () => {
      setAvailableVoices(window.speechSynthesis.getVoices());
    };

    syncVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", syncVoices);

    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", syncVoices);
    };
  }, []);

  const t = useCallback(
    key => translate(language, "accessibility", key),
    [language]
  );

  const increaseText = () => {
    updatePreference(
      "fontScale",
      Math.min(1.5, Number((fontScale + 0.1).toFixed(1)))
    );
  };

  const decreaseText = () => {
    updatePreference(
      "fontScale",
      Math.max(1, Number((fontScale - 0.1).toFixed(1)))
    );
  };

  const clearSpeechWatchdog = useCallback(() => {
    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
  }, []);

  const clearAudioBlocked = useCallback(() => {
    setAudioBlocked(false);
  }, []);

  const stopSpeaking = useCallback(() => {
    utteranceSeqRef.current += 1;
    clearSpeechWatchdog();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [clearSpeechWatchdog]);

  const speechSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const speechRecognitionSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    if (!speechRecognitionSupported) {
      setMicPermissionState("unsupported");
      return undefined;
    }

    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
      setMicPermissionState("prompt");
      return undefined;
    }

    let cancelled = false;
    let permStatus = null;

    const handleChange = () => {
      if (!cancelled && permStatus?.state) {
        setMicPermissionState(permStatus.state);
      }
    };

    navigator.permissions
      .query({ name: "microphone" })
      .then(status => {
        if (cancelled) return;
        permStatus = status;
        setMicPermissionState(status.state || "prompt");
        if (typeof status.addEventListener === "function") {
          status.addEventListener("change", handleChange);
        } else {
          status.onchange = handleChange;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMicPermissionState("prompt");
        }
      });

    return () => {
      cancelled = true;
      if (permStatus) {
        if (typeof permStatus.removeEventListener === "function") {
          permStatus.removeEventListener("change", handleChange);
        } else if (permStatus.onchange === handleChange) {
          permStatus.onchange = null;
        }
      }
    };
  }, [speechRecognitionSupported]);

  const requestMicrophonePermission = useCallback(async () => {
    updatePreference("micConsentGiven", true);

    if (!speechRecognitionSupported) {
      setMicPermissionState("unsupported");
      return { status: "unsupported" };
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setMicPermissionState("unavailable");
      return { status: "unavailable" };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setMicPermissionState("granted");
      return { status: "granted" };
    } catch (err) {
      const errName = String(err?.name || "");
      if (
        errName === "NotAllowedError" ||
        errName === "PermissionDeniedError" ||
        errName === "SecurityError"
      ) {
        setMicPermissionState("denied");
        return { status: "denied", error: errName };
      }
      if (
        errName === "NotFoundError" ||
        errName === "DevicesNotFoundError" ||
        errName === "NotReadableError"
      ) {
        setMicPermissionState("unavailable");
        return { status: "unavailable", error: errName };
      }
      setMicPermissionState("prompt");
      return { status: "prompt", error: errName };
    }
  }, [speechRecognitionSupported, updatePreference]);

  const matchedVoice = useMemo(
    () => findVoiceForLanguage(availableVoices, language),
    [availableVoices, language]
  );

  const isVoiceAvailableFor = useCallback(
    (langCode = language) => {
      if (!speechSupported) return false;
      const target = VALID_LANGUAGE_CODES.includes(langCode) ? langCode : language;
      const currentVoices =
        typeof window !== "undefined" && window.speechSynthesis
          ? window.speechSynthesis.getVoices()
          : [];
      const voicesToCheck =
        currentVoices.length > 0 ? currentVoices : availableVoices;
      return Boolean(findVoiceForLanguage(voicesToCheck, target));
    },
    [availableVoices, language, speechSupported]
  );

  const speak = useCallback((text, optionsOrLang) => {
    const content = String(text ?? "").trim();
    if (!content) return false;

    const options =
      typeof optionsOrLang === "string"
        ? { lang: optionsOrLang }
        : optionsOrLang && typeof optionsOrLang === "object"
          ? optionsOrLang
          : {};

    const targetLang = VALID_LANGUAGE_CODES.includes(options.lang)
      ? options.lang
      : language;

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeechError(translate(targetLang, "accessibility", "speechUnavailable"));
      options.onError?.("unsupported");
      return false;
    }

    const currentVoices = window.speechSynthesis.getVoices();
    const voicesToCheck =
      currentVoices.length > 0 ? currentVoices : availableVoices;
    const voice = findVoiceForLanguage(voicesToCheck, targetLang);

    if (!voice) {
      utteranceSeqRef.current += 1;
      clearSpeechWatchdog();
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setSpeechError(translate(targetLang, "accessibility", "voiceUnavailableForLang"));
      options.onError?.("voice-unavailable");
      return false;
    }

    utteranceSeqRef.current += 1;
    const seq = utteranceSeqRef.current;
    clearSpeechWatchdog();
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(content);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.9;

    let started = false;
    let settled = false;

    utterance.onstart = () => {
      if (seq !== utteranceSeqRef.current) return;
      started = true;
      clearSpeechWatchdog();
      setAudioBlocked(false);
      setIsSpeaking(true);
    };

    utterance.onend = () => {
      if (seq !== utteranceSeqRef.current || settled) return;
      settled = true;
      clearSpeechWatchdog();
      setIsSpeaking(false);
      options.onEnd?.();
    };

    utterance.onerror = event => {
      if (seq !== utteranceSeqRef.current || settled) return;
      settled = true;
      clearSpeechWatchdog();
      setIsSpeaking(false);
      const errCode = event?.error || "error";
      if (errCode === "not-allowed") {
        setAudioBlocked(true);
        options.onBlocked?.(errCode);
      } else if (errCode !== "canceled" && errCode !== "interrupted") {
        options.onError?.(errCode);
      }
    };

    setSpeechError("");
    setIsSpeaking(true);

    window.speechSynthesis.speak(utterance);

    speechWatchdogRef.current = setTimeout(() => {
      if (
        seq === utteranceSeqRef.current &&
        !started &&
        !settled &&
        !window.speechSynthesis?.speaking &&
        !window.speechSynthesis?.pending
      ) {
        settled = true;
        setIsSpeaking(false);
        setAudioBlocked(true);
        options.onBlocked?.("not-allowed");
      }
    }, 450);

    return true;
  }, [availableVoices, clearSpeechWatchdog, language]);

  useEffect(() => {
    setSpeechError("");
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Preferences still work during this session.
    }
  }, [preferences]);

  useEffect(() => {
    const root = document.documentElement;

    root.style.setProperty("--a11y-font-scale", fontScale);
    root.dataset.a11yContrast = highContrast ? "high" : "normal";
    root.dataset.a11yMotion = reduceMotion ? "reduced" : "normal";
    root.dataset.a11ySpeech = speechMode ? "on" : "off";
    root.dataset.a11yHearing = hearingMode ? "on" : "off";
    root.dataset.a11yAudio = audioAssistance ? "on" : "off";
    root.dataset.a11yVoice = voiceControls ? "on" : "off";
    root.dataset.a11yMotor = motorMode ? "on" : "off";
    root.lang = language;
  }, [
    fontScale,
    highContrast,
    reduceMotion,
    speechMode,
    hearingMode,
    audioAssistance,
    voiceControls,
    motorMode,
    language
  ]);

  useEffect(() => {
    return () => {
      clearSpeechWatchdog();
      window.speechSynthesis?.cancel();
    };
  }, [clearSpeechWatchdog]);

  const activeAccessibilityModes = useMemo(() => {
    const modes = [];
    if (audioAssistance) modes.push("Voice-First");
    if (hearingMode) modes.push("Visual Mode");
    if (motorMode) modes.push("Motor Support");
    if (speechMode) modes.push("Speech (Non-speaking)");
    if (voiceControls) modes.push("Voice Controls");
    if (fontScale > 1) modes.push("Large Text");
    if (highContrast) modes.push("High Contrast");
    if (reduceMotion) modes.push("Reduced Motion");
    return modes;
  }, [
    speechMode,
    voiceControls,
    audioAssistance,
    hearingMode,
    motorMode,
    fontScale,
    highContrast,
    reduceMotion
  ]);

  const voiceAvailableForLanguage = Boolean(matchedVoice);

  const value = useMemo(() => ({
    language,
    setLanguage: value => updatePreference("language", value),
    fontScale,
    increaseText,
    decreaseText,
    highContrast,
    setHighContrast: value => updatePreference("highContrast", value),
    reduceMotion,
    setReduceMotion: value => updatePreference("reduceMotion", value),
    audioAssistance,
    setAudioAssistance: value => updatePreference("audioAssistance", value),
    speechMode,
    setSpeechMode: value => updatePreference("speechMode", value),
    voiceControls,
    setVoiceControls: value => updatePreference("voiceControls", value),
    hearingMode,
    setHearingMode: value => updatePreference("hearingMode", value),
    motorMode,
    setMotorMode: value => updatePreference("motorMode", value),
    micConsentGiven,
    setMicConsentGiven: value => updatePreference("micConsentGiven", value),
    micPermissionState,
    requestMicrophonePermission,
    audioBlocked,
    clearAudioBlocked,
    onboardingCompleted,
    completeOnboarding,
    replayOnboarding,
    activeAccessibilityModes,
    speechSupported,
    speechRecognitionSupported,
    voiceAvailableForLanguage,
    isVoiceAvailableFor,
    isSpeaking,
    speechError,
    speak,
    stopSpeaking,
    t
  }), [
    preferences,
    micPermissionState,
    requestMicrophonePermission,
    audioBlocked,
    clearAudioBlocked,
    activeAccessibilityModes,
    speechSupported,
    speechRecognitionSupported,
    voiceAvailableForLanguage,
    isVoiceAvailableFor,
    isSpeaking,
    speechError,
    speak,
    stopSpeaking,
    completeOnboarding,
    replayOnboarding,
    updatePreference,
    t
  ]);

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);

  if (!context) {
    throw new Error(
      "useAccessibility must be used inside AccessibilityProvider"
    );
  }

  return context;
}
