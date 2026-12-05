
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
  languageSelected: false,
  onboardingStep: "language",
  fontScale: 1,
  highContrast: false,
  reduceMotion: false,
  audioAssistance: false,
  speechMode: false,
  voiceControls: false,
  hearingMode: false,
  motorMode: false,
  caregiverMode: false,
  multipleNeeds: false,
  preferNotToSpecify: false,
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

  const onboardingDone = Boolean(raw.onboardingCompleted);
  const langSelected =
    typeof raw.languageSelected === "boolean"
      ? raw.languageSelected
      : onboardingDone;
  const rawStep = raw.onboardingStep;
  const onboardingStep = onboardingDone
    ? "done"
    : ["language", "needs", "confirm"].includes(rawStep)
      ? rawStep === "language" && langSelected
        ? "needs"
        : rawStep
      : langSelected
        ? "needs"
        : "language";

  return {
    language: ["en", "hi", "kn"].includes(raw.language)
      ? raw.language
      : DEFAULT_PREFERENCES.language,
    languageSelected: langSelected,
    onboardingStep,
    fontScale: clampedScale,
    highContrast: Boolean(raw.highContrast),
    reduceMotion: Boolean(raw.reduceMotion),
    audioAssistance: Boolean(raw.audioAssistance),
    speechMode: Boolean(raw.speechMode),
    voiceControls: Boolean(raw.voiceControls),
    hearingMode: Boolean(raw.hearingMode),
    motorMode: Boolean(raw.motorMode),
    caregiverMode: Boolean(raw.caregiverMode),
    multipleNeeds: Boolean(raw.multipleNeeds),
    preferNotToSpecify: Boolean(raw.preferNotToSpecify),
    micConsentGiven: Boolean(raw.micConsentGiven),
    onboardingCompleted: onboardingDone
  };
}

export function getTargetSpeechLocale(langCode) {
  return (
    LANGUAGES.find(item => item.code === langCode)?.speech ||
    (langCode === "hi" ? "hi-IN" : langCode === "kn" ? "kn-IN" : "en-IN")
  );
}

export function normalizeBcp47Locale(rawLocale) {
  return String(rawLocale || "")
    .trim()
    .replace(/_/g, "-");
}

export function getMatchingVoicesForLanguage(voices, langCode) {
  if (!Array.isArray(voices) || voices.length === 0) {
    return [];
  }

  const targetLocale = normalizeBcp47Locale(getTargetSpeechLocale(langCode)).toLowerCase();
  const normalizedCode = String(langCode || "en").trim().toLowerCase();

  const matching = voices.filter(voice => {
    if (typeof voice?.lang !== "string") return false;
    const vLang = normalizeBcp47Locale(voice.lang).toLowerCase();
    return (
      vLang === targetLocale ||
      vLang === normalizedCode ||
      vLang.startsWith(`${normalizedCode}-`)
    );
  });

  return matching.sort((a, b) => {
    const aLang = normalizeBcp47Locale(a.lang).toLowerCase();
    const bLang = normalizeBcp47Locale(b.lang).toLowerCase();

    const aExact = aLang === targetLocale ? 1 : 0;
    const bExact = bLang === targetLocale ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;

    const aLocal = a.localService ? 1 : 0;
    const bLocal = b.localService ? 1 : 0;
    if (aLocal !== bLocal) return bLocal - aLocal;

    const aDefault = a.default ? 1 : 0;
    const bDefault = b.default ? 1 : 0;
    return bDefault - aDefault;
  });
}

export function findVoiceForLanguage(voices, langCode) {
  return getMatchingVoicesForLanguage(voices, langCode)[0] || null;
}

function loadPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      console.info("[SwarSetu Voice] Loaded default accessibility preferences");
      return { ...DEFAULT_PREFERENCES };
    }
    const sanitized = sanitizePreferences(JSON.parse(raw));
    console.info("[SwarSetu Voice] Restored accessibility preferences:", sanitized);
    return sanitized;
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function AccessibilityProvider({ children }) {
  const [preferences, setPreferences] = useState(loadPreferences);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastSpokenCaption, setLastSpokenCaption] = useState("");
  const [speechError, setSpeechError] = useState("");
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState("unknown");
  const speechWatchdogRef = useRef(null);
  const speakDelayTimerRef = useRef(null);
  const speechQueueRef = useRef([]);
  const activeUtteranceKeyRef = useRef("");
  const isSpeakingRef = useRef(false);
  const utteranceSeqRef = useRef(0);
  const [availableVoices, setAvailableVoices] = useState(() => {
    if (
      typeof window !== "undefined" &&
      window.speechSynthesis &&
      typeof window.speechSynthesis.getVoices === "function"
    ) {
      return window.speechSynthesis.getVoices();
    }
    return [];
  });

  const {
    language,
    languageSelected,
    onboardingStep,
    fontScale,
    highContrast,
    reduceMotion,
    audioAssistance,
    speechMode,
    voiceControls,
    hearingMode,
    motorMode,
    caregiverMode,
    multipleNeeds,
    preferNotToSpecify,
    micConsentGiven,
    onboardingCompleted
  } = preferences;

  const updatePreference = useCallback((key, value) => {
    setPreferences(prev => {
      const next = {
        ...prev,
        [key]: value
      };
      if (key === "language") {
        next.languageSelected = true;
        if (!prev.onboardingCompleted && prev.onboardingStep === "language") {
          next.onboardingStep = "needs";
        }
      }
      if (key === "preferNotToSpecify" && value === true) {
        next.audioAssistance = false;
        next.hearingMode = false;
        next.speechMode = false;
        next.motorMode = false;
        next.caregiverMode = false;
        next.multipleNeeds = false;
        next.voiceControls = false;
      }
      if (
        ["audioAssistance", "hearingMode", "speechMode", "motorMode", "caregiverMode", "multipleNeeds"].includes(key) &&
        value === true
      ) {
        next.preferNotToSpecify = false;
      }
      if (key === "speechMode" && value === true) {
        next.voiceControls = false;
      }
      if (key === "voiceControls" && value === true && !prev.speechMode) {
        next.micConsentGiven = true;
      }
      if (key === "motorMode" && value === true && !prev.speechMode) {
        next.voiceControls = true;
        if (!prev.hearingMode) {
          next.audioAssistance = true;
        }
      }
      return next;
    });
  }, []);

  const completeOnboarding = useCallback((overrides = {}) => {
    setPreferences(prev =>
      sanitizePreferences({
        ...prev,
        ...overrides,
        languageSelected: true,
        onboardingStep: "done",
        onboardingCompleted: true
      })
    );
  }, []);

  const replayOnboarding = useCallback(() => {
    setPreferences(prev => ({
      ...prev,
      languageSelected: false,
      onboardingStep: "language",
      onboardingCompleted: false
    }));
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !window.speechSynthesis ||
      typeof window.speechSynthesis.getVoices !== "function"
    ) {
      return undefined;
    }

    let cancelled = false;
    let pollTimer1 = null;
    let pollTimer2 = null;

    const syncVoices = () => {
      if (cancelled || !window.speechSynthesis) return;
      const voices = window.speechSynthesis.getVoices();
      setAvailableVoices(voices);
      console.info(
        "[SwarSetu TTS] Available voices loaded:",
        voices.length,
        voices.map(v => ({
          name: v.name,
          lang: v.lang,
          localService: v.localService,
          default: v.default
        }))
      );
    };

    syncVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", syncVoices);
    if (!window.speechSynthesis.onvoiceschanged) {
      window.speechSynthesis.onvoiceschanged = syncVoices;
    }

    if (window.speechSynthesis.getVoices().length === 0) {
      pollTimer1 = setTimeout(syncVoices, 200);
      pollTimer2 = setTimeout(syncVoices, 700);
    }

    return () => {
      cancelled = true;
      if (pollTimer1) clearTimeout(pollTimer1);
      if (pollTimer2) clearTimeout(pollTimer2);
      window.speechSynthesis.removeEventListener?.("voiceschanged", syncVoices);
      if (window.speechSynthesis.onvoiceschanged === syncVoices) {
        window.speechSynthesis.onvoiceschanged = null;
      }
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

  const clearSpeechTimers = useCallback(() => {
    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
    if (speakDelayTimerRef.current) {
      clearTimeout(speakDelayTimerRef.current);
      speakDelayTimerRef.current = null;
    }
  }, []);

  const clearAudioBlocked = useCallback(() => {
    setAudioBlocked(false);
  }, []);

  const stopSpeaking = useCallback(() => {
    utteranceSeqRef.current += 1;
    speechQueueRef.current = [];
    isSpeakingRef.current = false;
    clearSpeechTimers();
    if (
      typeof window !== "undefined" &&
      window.speechSynthesis &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending)
    ) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [clearSpeechTimers]);

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== "undefined");

  const speechRecognitionSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    if (!speechRecognitionSupported) {
      console.info("[SwarSetu Voice] SpeechRecognition API unsupported in this browser");
      setMicPermissionState("unsupported");
      return undefined;
    }

    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
      console.info("[SwarSetu Voice] Permissions API unavailable; defaulting micPermissionState=prompt");
      setMicPermissionState("prompt");
      return undefined;
    }

    let cancelled = false;
    let permStatus = null;

    const handleChange = () => {
      if (!cancelled && permStatus?.state) {
        console.info("[SwarSetu Voice] Microphone permission changed:", permStatus.state);
        setMicPermissionState(permStatus.state);
      }
    };

    navigator.permissions
      .query({ name: "microphone" })
      .then(status => {
        if (cancelled) return;
        permStatus = status;
        console.info("[SwarSetu Voice] Initial micPermissionState from Permissions API:", status.state);
        setMicPermissionState(status.state || "prompt");
        if (typeof status.addEventListener === "function") {
          status.addEventListener("change", handleChange);
        } else {
          status.onchange = handleChange;
        }
      })
      .catch(err => {
        if (!cancelled) {
          console.warn("[SwarSetu Voice] Permissions API query failed; defaulting to prompt", err);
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
    console.info("[SwarSetu Voice] Requesting microphone permission via getUserMedia");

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
      console.info("[SwarSetu Voice] getUserMedia succeeded -> micPermissionState=granted");
      setMicPermissionState("granted");
      return { status: "granted" };
    } catch (err) {
      const errName = String(err?.name || "");
      console.warn("[SwarSetu Voice] getUserMedia failed:", errName, err);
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
        typeof window !== "undefined" &&
        window.speechSynthesis &&
        typeof window.speechSynthesis.getVoices === "function"
          ? window.speechSynthesis.getVoices()
          : [];
      const voicesToCheck =
        currentVoices.length > 0 ? currentVoices : availableVoices;
      return Boolean(findVoiceForLanguage(voicesToCheck, target));
    },
    [availableVoices, language, speechSupported]
  );

  const startUtteranceRef = useRef(null);

  const speak = useCallback((text, optionsOrLang) => {
    const content = String(text ?? "").trim();
    if (!content) return false;
    setLastSpokenCaption(content);

    const options =
      typeof optionsOrLang === "string"
        ? { lang: optionsOrLang }
        : optionsOrLang && typeof optionsOrLang === "object"
          ? optionsOrLang
          : {};

    const targetLang = VALID_LANGUAGE_CODES.includes(options.lang)
      ? options.lang
      : language;
    const targetLocale = getTargetSpeechLocale(targetLang);

    if (
      typeof window === "undefined" ||
      !window.speechSynthesis ||
      typeof window.SpeechSynthesisUtterance === "undefined"
    ) {
      console.warn("[SwarSetu TTS] speechSynthesis unsupported in browser");
      setSpeechError(translate(targetLang, "accessibility", "speechUnavailable"));
      options.onError?.("unsupported");
      return false;
    }

    const currentVoices = window.speechSynthesis.getVoices();
    const voicesToCheck =
      currentVoices.length > 0 ? currentVoices : availableVoices;
    const candidates = getMatchingVoicesForLanguage(voicesToCheck, targetLang);

    console.info("[SwarSetu TTS] Voice selection:", {
      targetLang,
      targetLocale,
      totalVoices: voicesToCheck.length,
      matchingVoices: candidates.map(v => ({
        name: v.name,
        lang: v.lang,
        localService: v.localService
      }))
    });

    if (candidates.length === 0) {
      if (!options.queue) {
        utteranceSeqRef.current += 1;
        speechQueueRef.current = [];
        activeUtteranceKeyRef.current = "";
        clearSpeechTimers();
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      }
      const unavailableMsg = translate(targetLang, "accessibility", "voiceUnavailableForLang");
      console.warn("[SwarSetu TTS] No matching voice installed; refusing cross-language fallback:", {
        targetLang,
        targetLocale,
        availableLangs: [...new Set(voicesToCheck.map(v => v.lang))]
      });
      setSpeechError(unavailableMsg);
      options.onError?.("voice-unavailable");
      if (options.queue && !isSpeakingRef.current) {
        const nextQueued = speechQueueRef.current.shift();
        if (nextQueued) {
          startUtteranceRef.current?.(nextQueued.content, {
            ...nextQueued.options,
            queue: false
          });
        }
      }
      return false;
    }

    const utteranceKey = `${targetLang}::${content}`;
    if (
      options.queue &&
      (isSpeakingRef.current ||
        window.speechSynthesis.speaking ||
        window.speechSynthesis.pending)
    ) {
      const lastQueued = speechQueueRef.current[speechQueueRef.current.length - 1];
      const lastQueuedKey = lastQueued
        ? `${lastQueued.options.lang}::${lastQueued.content}`
        : "";
      if (
        utteranceKey === activeUtteranceKeyRef.current ||
        utteranceKey === lastQueuedKey
      ) {
        console.info("[SwarSetu TTS] Skipped duplicate queued utterance:", {
          targetLang,
          length: content.length
        });
        return true;
      }
      if (speechQueueRef.current.length < 10) {
        speechQueueRef.current.push({ content, options: { ...options, lang: targetLang } });
        console.info("[SwarSetu TTS] Enqueued sequential utterance:", {
          queueLength: speechQueueRef.current.length,
          targetLang,
          length: content.length
        });
      }
      return true;
    }

    speechQueueRef.current = [];
    utteranceSeqRef.current += 1;
    const seq = utteranceSeqRef.current;
    clearSpeechTimers();

    const wasBusy = Boolean(
      window.speechSynthesis.speaking || window.speechSynthesis.pending
    );
    if (wasBusy) {
      window.speechSynthesis.cancel();
    }

    const attemptSpeak = (candidateIndex, triedIds) => {
      if (seq !== utteranceSeqRef.current) return;

      const voice = candidates[candidateIndex];
      if (!voice) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        const failMsg = translate(targetLang, "accessibility", "voiceUnavailableForLang");
        console.warn("[SwarSetu TTS] All matching voices failed for language:", {
          targetLang,
          targetLocale,
          triedIds
        });
        setSpeechError(failMsg);
        options.onError?.("synthesis-failed");
        const nextQueued = speechQueueRef.current.shift();
        if (nextQueued) {
          startUtteranceRef.current?.(nextQueued.content, {
            ...nextQueued.options,
            queue: false
          });
        }
        return;
      }

      const rawVoiceLang = normalizeBcp47Locale(voice.lang);
      const utteranceLang = rawVoiceLang.includes("-") ? rawVoiceLang : targetLocale;

      const utterance = new SpeechSynthesisUtterance(content);
      utterance.voice = voice;
      utterance.lang = utteranceLang;
      utterance.rate = 0.9;

      let started = false;
      let settled = false;

      const advanceQueueOrFinish = (cb) => {
        activeUtteranceKeyRef.current = "";
        cb?.();
        const nextQueued = speechQueueRef.current.shift();
        if (nextQueued) {
          startUtteranceRef.current?.(nextQueued.content, {
            ...nextQueued.options,
            queue: false
          });
        }
      };

      utterance.onstart = () => {
        if (seq !== utteranceSeqRef.current) return;
        started = true;
        clearSpeechTimers();
        setAudioBlocked(false);
        isSpeakingRef.current = true;
        setIsSpeaking(true);
        console.info("[SwarSetu TTS] onstart:", {
          seq,
          targetLang,
          utteranceLang,
          voiceName: voice.name,
          voiceLang: voice.lang,
          localService: voice.localService
        });
      };

      utterance.onend = () => {
        if (seq !== utteranceSeqRef.current || settled) return;
        settled = true;
        clearSpeechTimers();
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        console.info("[SwarSetu TTS] onend:", {
          seq,
          utteranceLang,
          voiceName: voice.name
        });
        advanceQueueOrFinish(options.onEnd);
      };

      utterance.onerror = event => {
        if (seq !== utteranceSeqRef.current || settled) return;
        settled = true;
        clearSpeechTimers();
        const errCode = event?.error || "error";
        console.warn("[SwarSetu TTS] onerror:", {
          seq,
          errCode,
          utteranceLang,
          voiceName: voice.name,
          localService: voice.localService
        });

        if (errCode === "canceled" || errCode === "interrupted") {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          return;
        }

        if (errCode === "not-allowed") {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          setAudioBlocked(true);
          speechQueueRef.current = [];
          options.onBlocked?.(errCode);
          return;
        }

        const nextIndex = candidateIndex + 1;
        if (nextIndex < candidates.length) {
          console.info("[SwarSetu TTS] Retrying next matching voice:", {
            failedVoice: voice.name,
            nextVoice: candidates[nextIndex].name
          });
          attemptSpeak(nextIndex, [...triedIds, voice.name]);
          return;
        }

        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setSpeechError(translate(targetLang, "accessibility", "voiceUnavailableForLang"));
        advanceQueueOrFinish(() => options.onError?.(errCode));
      };

      if (!options.preserveError) {
        setSpeechError("");
      }
      activeUtteranceKeyRef.current = utteranceKey;
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      console.info("[SwarSetu TTS] Calling speechSynthesis.speak:", {
        seq,
        targetLang,
        utteranceLang,
        selectedVoice: voice.name,
        voiceLang: voice.lang,
        localService: voice.localService,
        delayedAfterCancel: wasBusy,
        length: content.length
      });

      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utterance);

      const watchdogMs = voice.localService ? 1200 : 1800;
      speechWatchdogRef.current = setTimeout(() => {
        if (
          seq === utteranceSeqRef.current &&
          !started &&
          !settled &&
          !window.speechSynthesis?.speaking &&
          !window.speechSynthesis?.pending
        ) {
          settled = true;
          const userInteracted = Boolean(window.navigator?.userActivation?.hasBeenActive);
          const nextIndex = candidateIndex + 1;

          if (nextIndex < candidates.length) {
            console.warn("[SwarSetu TTS] Watchdog silent drop; trying next matching voice", {
              seq,
              voiceName: voice.name,
              nextVoice: candidates[nextIndex].name
            });
            attemptSpeak(nextIndex, [...triedIds, voice.name]);
            return;
          }

          isSpeakingRef.current = false;
          setIsSpeaking(false);

          if (!userInteracted) {
            console.warn("[SwarSetu TTS] Watchdog detected initial autoplay block", {
              seq,
              utteranceLang
            });
            setAudioBlocked(true);
            options.onBlocked?.("not-allowed");
          } else {
            console.warn("[SwarSetu TTS] Watchdog detected silent synthesis failure after user gesture", {
              seq,
              utteranceLang,
              voiceName: voice.name
            });
            setSpeechError(translate(targetLang, "accessibility", "voiceUnavailableForLang"));
            options.onError?.("synthesis-failed");
          }
        }
      }, watchdogMs);
    };

    if (wasBusy) {
      speakDelayTimerRef.current = setTimeout(() => {
        attemptSpeak(0, []);
      }, 60);
    } else {
      attemptSpeak(0, []);
    }

    return true;
  }, [availableVoices, clearSpeechTimers, language]);

  startUtteranceRef.current = speak;

  useEffect(() => {
    setSpeechError("");
    setLastSpokenCaption("");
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
    root.dataset.a11yCaregiver = caregiverMode ? "on" : "off";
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
    caregiverMode,
    language
  ]);

  useEffect(() => {
    return () => {
      utteranceSeqRef.current += 1;
      speechQueueRef.current = [];
      isSpeakingRef.current = false;
      clearSpeechTimers();
      if (
        typeof window !== "undefined" &&
        window.speechSynthesis &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending)
      ) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
    };
  }, [clearSpeechTimers]);

  const activeAccessibilityModes = useMemo(() => {
    const modes = [];
    if (audioAssistance) modes.push("Voice-First");
    if (hearingMode) modes.push("Visual Mode");
    if (motorMode) modes.push("Motor Support");
    if (caregiverMode) modes.push("Caregiver Assisted");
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
    caregiverMode,
    fontScale,
    highContrast,
    reduceMotion
  ]);

  const voiceAvailableForLanguage = Boolean(matchedVoice);

  const effectiveCapabilities = useMemo(
    () => ({
      spokenOutput: audioAssistance && !hearingMode,
      voiceCommands: voiceControls && !speechMode,
      visualAlerts: hearingMode,
      switchAndText: speechMode,
      largeMotorControls: motorMode,
      caregiverAssisted: caregiverMode,
      deafBlindMode: audioAssistance && hearingMode,
      allFourCombined: audioAssistance && hearingMode && speechMode && motorMode
    }),
    [audioAssistance, hearingMode, voiceControls, speechMode, motorMode, caregiverMode]
  );

  const value = useMemo(() => ({
    language,
    languageSelected,
    onboardingStep,
    setOnboardingStep: value => updatePreference("onboardingStep", value),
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
    caregiverMode,
    setCaregiverMode: value => updatePreference("caregiverMode", value),
    multipleNeeds,
    setMultipleNeeds: value => updatePreference("multipleNeeds", value),
    preferNotToSpecify,
    setPreferNotToSpecify: value => updatePreference("preferNotToSpecify", value),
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
    effectiveCapabilities,
    speechSupported,
    speechRecognitionSupported,
    voiceAvailableForLanguage,
    isVoiceAvailableFor,
    isSpeaking,
    lastSpokenCaption,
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
    effectiveCapabilities,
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
