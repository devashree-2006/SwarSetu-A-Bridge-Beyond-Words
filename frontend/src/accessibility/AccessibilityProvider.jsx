
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

const AccessibilityContext = createContext(null);

const STORAGE_KEY = "swarsetu-accessibility";

export const LANGUAGES = [
  { code: "en", name: "English", speech: "en-IN" },
  { code: "hi", name: "हिन्दी", speech: "hi-IN" },
  { code: "kn", name: "ಕನ್ನಡ", speech: "kn-IN" }
];

const translations = {
  en: {
    accessibilityTitle: "Accessibility Settings",
    language: "Select Language",
    textSize: "Text Size",
    smallerText: "Decrease Text",
    largerText: "Increase Text",
    highContrast: "High Contrast",
    reduceMotion: "Reduce Animations",
    readAloud: "Read Aloud",
    stopReading: "Stop Reading",
    speechUnavailable: "Speech is not supported by this browser.",
    needDoctor: "I need a doctor",
    needWater: "I need water",
    needHelp: "I need help",
    pain: "I am experiencing pain",
    thankYou: "Thank you",
    pleaseWait: "Please wait",
    requestSent: "Your request has been sent",
    understood: "I understood",
    repeat: "Please repeat",
    confirm: "Confirm request"
  },

  hi: {
    accessibilityTitle: "सुगम्यता सेटिंग्स",
    language: "भाषा चुनें",
    textSize: "अक्षरों का आकार",
    smallerText: "अक्षर छोटे करें",
    largerText: "अक्षर बड़े करें",
    highContrast: "हाई कंट्रास्ट",
    reduceMotion: "एनिमेशन कम करें",
    readAloud: "ज़ोर से पढ़ें",
    stopReading: "पढ़ना बंद करें",
    speechUnavailable: "इस ब्राउज़र में आवाज़ की सुविधा उपलब्ध नहीं है।",
    needDoctor: "मुझे डॉक्टर चाहिए",
    needWater: "मुझे पानी चाहिए",
    needHelp: "मुझे मदद चाहिए",
    pain: "मुझे दर्द हो रहा है",
    thankYou: "धन्यवाद",
    pleaseWait: "कृपया प्रतीक्षा करें",
    requestSent: "आपका अनुरोध भेज दिया गया है",
    understood: "मुझे समझ आ गया",
    repeat: "कृपया दोबारा बताएं",
    confirm: "अनुरोध की पुष्टि करें"
  },

  kn: {
    accessibilityTitle: "ಪ್ರವೇಶಸಾಧ್ಯತೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
    language: "ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ",
    textSize: "ಅಕ್ಷರಗಳ ಗಾತ್ರ",
    smallerText: "ಅಕ್ಷರಗಳನ್ನು ಚಿಕ್ಕದಾಗಿಸಿ",
    largerText: "ಅಕ್ಷರಗಳನ್ನು ದೊಡ್ಡದಾಗಿಸಿ",
    highContrast: "ಹೆಚ್ಚಿನ ಕಾಂಟ್ರಾಸ್ಟ್",
    reduceMotion: "ಅನಿಮೇಷನ್ ಕಡಿಮೆ ಮಾಡಿ",
    readAloud: "ಧ್ವನಿಯಲ್ಲಿ ಓದಿ",
    stopReading: "ಓದುವುದನ್ನು ನಿಲ್ಲಿಸಿ",
    speechUnavailable: "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಸೌಲಭ್ಯ ಲಭ್ಯವಿಲ್ಲ.",
    needDoctor: "ನನಗೆ ವೈದ್ಯರು ಬೇಕು",
    needWater: "ನನಗೆ ನೀರು ಬೇಕು",
    needHelp: "ನನಗೆ ಸಹಾಯ ಬೇಕು",
    pain: "ನನಗೆ ನೋವಾಗುತ್ತಿದೆ",
    thankYou: "ಧನ್ಯವಾದಗಳು",
    pleaseWait: "ದಯವಿಟ್ಟು ಕಾಯಿರಿ",
    requestSent: "ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ",
    understood: "ನನಗೆ ಅರ್ಥವಾಯಿತು",
    repeat: "ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ",
    confirm: "ವಿನಂತಿಯನ್ನು ಖಚಿತಪಡಿಸಿ"
  }
};

function loadPreferences() {
  const defaults = {
    language: "en",
    fontScale: 1,
    highContrast: false,
    reduceMotion: false
  };

  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "{}"
    );

    return {
      language: ["en", "hi", "kn"].includes(saved.language)
        ? saved.language
        : defaults.language,
      fontScale: Math.min(
        1.5,
        Math.max(1, Number(saved.fontScale) || 1)
      ),
      highContrast: Boolean(saved.highContrast),
      reduceMotion: Boolean(saved.reduceMotion)
    };
  } catch {
    return defaults;
  }
}

export function AccessibilityProvider({ children }) {
  const [preferences, setPreferences] = useState(loadPreferences);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState("");

  const {
    language,
    fontScale,
    highContrast,
    reduceMotion
  } = preferences;

  const updatePreference = (key, value) => {
    setPreferences(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const t = useCallback(
    key => translations[language]?.[key] ?? translations.en[key] ?? key,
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

  const stopSpeaking = useCallback(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback((text) => {
    const content = String(text ?? "").trim();
    if (!content) return;

    if (!("speechSynthesis" in window)) {
      setSpeechError(t("speechUnavailable"));
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(content);

    utterance.lang =
      LANGUAGES.find(item => item.code === language)?.speech || "en-IN";

    utterance.rate = 0.9;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setSpeechError("");
    setIsSpeaking(true);

    window.speechSynthesis.speak(utterance);
  }, [language, t]);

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
  }, [fontScale, highContrast, reduceMotion]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
    };
  }, []);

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
    isSpeaking,
    speechError,
    speak,
    stopSpeaking,
    t
  }), [
    preferences,
    isSpeaking,
    speechError,
    speak,
    stopSpeaking,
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
