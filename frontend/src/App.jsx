import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import StaffDashboard from "./StaffDashboard";
import StaffLogin from "./components/StaffLogin";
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
  fetchCurrentStaff,
  fetchSessionRequests,
  fetchStaffResponses,
  formatApiError,
  logoutStaff
} from "./services/api";
import {
  Heart, Droplets, Utensils, Stethoscope, Pill,
  Activity, DoorOpen, Wind,
  HelpCircle, Volume2, Mic, MicOff,
  Languages, CheckCircle2, RotateCcw,
  MessageCircle, Accessibility, Send, Home,
  AlertTriangle, ArrowLeft, ShieldCheck, RefreshCw,
  Eye, Ear, MessageSquare, Hand
} from "lucide-react";

const PATIENT_SESSION_STORAGE_KEY = "swarsetu-patient-session";

function loadStoredPatientSession() {
  try {
    const raw = sessionStorage.getItem(PATIENT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.sessionId === "string" &&
      typeof parsed.sessionToken === "string" &&
      parsed.sessionId &&
      parsed.sessionToken
    ) {
      return {
        sessionId: parsed.sessionId,
        sessionToken: parsed.sessionToken,
        messageId: typeof parsed.messageId === "string" ? parsed.messageId : ""
      };
    }
    return null;
  } catch {
    return null;
  }
}

const POLL_INTERVAL_MS = 2500;

const CORE_ASK_IDS = ["water", "food", "medicine", "doctor", "pain", "help"];

const REQUEST_ITEMS = [
  { id: "water", icon: Droplets, color: "#dff3ff", foreground: "#0878bb" },
  { id: "food", icon: Utensils, color: "#fff0d9", foreground: "#bd751b" },
  { id: "doctor", icon: Stethoscope, color: "#e5e1ff", foreground: "#6653bb" },
  { id: "medicine", icon: Pill, color: "#e0f5e9", foreground: "#258454" },
  { id: "pain", icon: Activity, color: "#ffe9e5", foreground: "#c2410c" },
  { id: "bathroom", icon: DoorOpen, color: "#e6f4f1", foreground: "#0f766e" },
  { id: "blanket", icon: Wind, color: "#eef2ff", foreground: "#4338ca" },
  { id: "help", icon: HelpCircle, color: "#ffe4e8", foreground: "#d64e69" },
  { id: "emergency", icon: Heart, color: "#ffdddd", foreground: "#c81e1e" }
];

function createUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getStatusTranslationKey(status) {
  switch (status) {
    case "submitted":
      return "statusSubmitted";
    case "received":
      return "statusReceived";
    case "in_progress":
      return "statusInProgress";
    case "staff_responded":
      return "statusStaffResponded";
    case "completed":
      return "statusCompleted";
    case "repeat_requested":
      return "statusRepeatRequested";
    case "clarification_needed":
      return "statusClarificationNeeded";
    case "further_assistance":
      return "statusFurtherAssistance";
    default:
      return "statusSubmitted";
  }
}

const VOICE_AFFIRMATIVE_CONFIRM_REGEX =
  /^(?:confirm|send|proceed|yes|yeah|correct|ok|okay|पुष्टि|भेज(?:ें|ो)?|हाँ|हां|सही(?:\s+है)?|ಖಚಿತ(?:ಪಡಿಸಿ)?|ಕಳುಹಿಸ(?:ಿ)?|ಹೌದು|ಸರಿ)$/i;
const VOICE_AFFIRMATIVE_INLINE_REGEX =
  /(?:confirm|send|proceed|yes|yeah|correct|ok|okay|पुष्टि|भेज|हाँ|हां|सही|ಖಚಿತ|ಕಳುಹಿಸ|ಹೌದು|ಸರಿ)/i;
const VOICE_CANCEL_REGEX =
  /(?:cancel|change|edit|no|रद्द|बदल|नहीं|ರದ್ದು|ಬದಲ|ಇಲ್ಲ)/i;

export function classifySpokenLanguage(rawTranscript) {
  const normalized = String(rawTranscript || "").trim().toLowerCase();
  if (!normalized) return null;
  if (/(?:english|eng\b|अंग्रेज़|अंग्रेजी|इंगलिश|ಇಂಗ್ಲಿಷ್|ಇಂಗ್ಲಿಷ)/i.test(normalized)) {
    return "en";
  }
  if (/(?:hindi|हिन्दी|हिंदी|ಹಿಂದಿ)/i.test(normalized)) {
    return "hi";
  }
  if (/(?:kannada|कन्नड़|ಕನ್ನಡ)/i.test(normalized)) {
    return "kn";
  }
  return null;
}

export function classifyOnboardingChoices(rawTranscript) {
  const text = String(rawTranscript || "").trim().toLowerCase();
  if (!text) {
    return { choices: [], intent: null };
  }

  const choices = [];
  if (/(?:vision|visual impair|blind|low vision|audio|read aloud|दृष्टि|नेत्र|आवाज़|ऑडियो|ದೃಷ್ಟಿ|ಅಂಧ|ಆಡಿಯೋ)/i.test(text)) {
    choices.push("vision");
  }
  if (/(?:hearing|deaf|hard of hearing|captions|श्रवण|बधिर|सुनने|ಶ್ರವಣ|ಕಿವುಡು|ದೃಶ್ಯ)/i.test(text)) {
    choices.push("hearing");
  }
  if (/(?:speech|cannot speak|non-speaking|non speaking|unable to speak|वाक्|बोल नहीं|बोलने|ಮಾತು|ಮಾತನಾಡಲು)/i.test(text)) {
    choices.push("speech");
  }
  if (/(?:motor|mobility|movement|physical|touch|tremor|मोटर|चलने|गति|स्पर्श|ಮೋಟಾರ್|ಚಲನೆ|ದೈಹಿಕ)/i.test(text)) {
    choices.push("motor");
  }
  if (/(?:multiple|several|combined|both|एक से अधिक|कई|संयुक्त|ಬಹು|ಹಲವು|ಎರಡೂ)/i.test(text)) {
    choices.push("multiple");
  }
  if (/(?:caregiver|carer|assistant|attendant|helper|family|देखभाल|सहायक|परिजन|ಆರೈಕೆ|ಸಹಾಯಕ)/i.test(text)) {
    choices.push("caregiver");
  }
  if (/(?:prefer not|not specify|no preference|\bnone\b|standard|नहीं बताना|बताना नहीं|कोई नहीं|सामान्य|ತಿಳಿಸಲು ಇಷ್ಟವಿಲ್ಲ|ಯಾವುದೂ ಇಲ್ಲ|ಸಾಮಾನ್ಯ)/i.test(text)) {
    choices.push("preferNot");
  }

  let intent = null;
  if (/(?:emergency|urgent|तत्काल|तुरंत|ತುರ್ತು)/i.test(text)) {
    intent = "emergency";
  } else if (/(?:stop listening|stop speaking|\bstop\b|बंद कर|रुक|ನಿಲ್ಲಿಸಿ)/i.test(text)) {
    intent = "stop";
  } else if (/(?:repeat|read options|read again|options again|दोहरा|फिर से|ಮತ್ತೆ)/i.test(text)) {
    intent = "repeat";
  } else if (/(?:\bedit\b|change|go back|\bback\b|संपादित|बदल|पीछे|ತಿದ್ದು|ಬದಲ|ಹಿಂದೆ)/i.test(text)) {
    intent = "edit";
  } else if (/(?:continue|confirm|proceed|\bnext\b|done|finish|\byes\b|जारी|पुष्टि|हाँ|हां|सही|ಮುಂದುವರಿಸಿ|ದೃಢೀಕರಿಸಿ|ಹೌದು)/i.test(text)) {
    intent = "continue";
  }

  return { choices, intent };
}

export function isNoisyVoiceTranscript(rawTranscript) {
  const trimmed = String(rawTranscript || "").trim();
  if (!trimmed) return true;
  const normalized = trimmed.toLowerCase();
  if (
    VOICE_AFFIRMATIVE_CONFIRM_REGEX.test(normalized) ||
    VOICE_CANCEL_REGEX.test(normalized)
  ) {
    return false;
  }
  // Include Unicode combining marks (\p{M}) with letters (\p{L}) and digits (\p{N})
  // so Indic vowel signs and nasal marks (e.g. Hindi "हाँ", Kannada "ಹೌದು") are preserved.
  const meaningfulChars = normalized.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
  return meaningfulChars.length < 2;
}

export function classifyVoiceCommand(
  rawTranscript,
  { screen = "home", hasResponse = false, pendingCategory = "custom", hasSelectedMessage = false } = {}
) {
  const transcript = String(rawTranscript || "").trim();
  if (isNoisyVoiceTranscript(transcript)) {
    return { type: "noisy", transcript };
  }

  const text = transcript.toLowerCase();

  if (/(?:stop listening|stop mic|mute mic|सुनना बंद|माइक बंद|ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ|ಮೈಕ್ ನಿಲ್ಲಿಸಿ)/i.test(text)) {
    return { type: "stop_listening", transcript };
  }

  if (/(?:start listening|listen again|सुनना शुरू|फिर सुनो|ಆಲಿಸಲು ಪ್ರಾರಂಭಿಸಿ)/i.test(text)) {
    return { type: "start_listening", transcript };
  }

  if (screen === "confirm") {
    if (VOICE_AFFIRMATIVE_INLINE_REGEX.test(text)) {
      return {
        type: pendingCategory === "emergency" ? "confirm_emergency" : "confirm_submit",
        transcript
      };
    }
    if (VOICE_CANCEL_REGEX.test(text)) {
      return { type: "confirm_cancel", transcript };
    }
  }

  if (/(?:emergency|urgent|तत्काल|तुरंत|ತುರ್ತು)/i.test(text)) {
    return { type: "emergency", transcript };
  }

  if (/(?:^(?:open\s+)?(?:accessibility|settings)(?:\s+settings)?$|open\s+(?:accessibility|settings)|^(?:सुगम्यता|सेटिंग्स)(?:\s+(?:खोलें|खोलो|दिखाओ))?$|^(?:ಪ್ರವೇಶಸಾಧ್ಯತೆ|ಸೆಟ್ಟಿಂಗ್ಸ್)(?:\s+(?:ತೆರೆಯಿರಿ|ತೋರಿಸಿ))?$)/i.test(text)) {
    return { type: "open_accessibility", transcript };
  }

  if (/(?:increase\s+text|larger\s+text|bigger\s+text|increase\s+font|zoom\s+in|टेक्स्ट\s+बड़ा|अक्षर\s+बड़े|बड़ा\s+टेक्स्ट|ಪಠ್ಯ\s+ದೊಡ್ಡದು|ಅಕ್ಷರ\s+ದೊಡ್ಡದು)/i.test(text)) {
    return { type: "increase_text", transcript };
  }

  if (/(?:toggle\s+(?:high\s+)?contrast|high\s+contrast(?:\s+mode)?|contrast\s+mode|कंट्रास्ट\s+(?:चालू|बंद|बदलें)|हाई\s+कंट्रास्ट|ಹೈ\s+ಕಾಂಟ್ರಾಸ್ಟ್)/i.test(text)) {
    return { type: "toggle_contrast", transcript };
  }

  if (/(?:(?:read|check|show|tell)\s+(?:my\s+)?request\s+status|^(?:read|check|my)\s+status$|^status$|^(?:मेरी\s+|अनुरोध\s+की\s+)?स्थिति(?:\s+(?:बताओ|बताएं|सुनें|दिखाओ))?$|^(?:ನನ್ನ\s+|ವಿನಂತಿಯ\s+)?ಸ್ಥಿತಿ(?:\s+(?:ಓದಿ|ತಿಳಿಸಿ|ಹೇಳಿ))?$)/i.test(text)) {
    return { type: "read_status", transcript };
  }

  if (/(?:(?:read|hear|repeat|check)\s+(?:the\s+)?(?:staff\s+)?(?:response|reply)|staff\s+(?:response|reply)|^(?:response|reply)$|(?:कर्मचारी\s+का\s+)?जवाब\s*(?:पढ़ें|पढ़ो|सुनाओ|बताओ)|^जवाब$|(?:ಸಿಬ್ಬಂದಿ\s+)?ಉತ್ತರ\s*(?:ಓದಿ|ತಿಳಿಸಿ)|^ಉತ್ತರ$)/i.test(text)) {
    return { type: "read_response", transcript };
  }

  if (/(?:repeat instructions|instructions|read again|निर्देश|दोबारा सुना|ಸೂಚನೆ)/i.test(text)) {
    return { type: "repeat_instructions", transcript };
  }

  if (/(?:open requests|show requests|categories|options|choices|अनुरोध दिखा|विकल्प|ವಿನಂತಿಗಳನ್ನು ತೋರಿಸ|ಆಯ್ಕೆ)/i.test(text)) {
    return { type: "open_requests", transcript };
  }

  if (/(?:go home|main screen|start over|\bhome\b|मुख्य पृष्ठ|घर|ಮುಖ್ಯ ಪುಟ)/i.test(text)) {
    return { type: "go_home", transcript };
  }

  if (/(?:go back|\bback\b|previous|वापस|पीछे|ಹಿಂದೆ)/i.test(text)) {
    return { type: "go_back", transcript };
  }

  if (screen === "waiting") {
    if (/(?:new request|रद्द|नया अनुरोध|ರದ್ದು|ಹೊಸ ವಿನಂತಿ)/i.test(text)) {
      return { type: "waiting_new", transcript };
    }
    if (hasResponse) {
      if (/(?:didn't understand|did not understand|not understand|do not understand|clarif|explain again|मुझे समझ नहीं आया|समझ नहीं आया|नहीं समझा|स्पष्टीकरण|ನನಗೆ ಅರ್ಥವಾಗಲಿಲ್ಲ|ಅರ್ಥವಾಗಲಿಲ್ಲ|ಸ್ಪಷ್ಟನೆ)/i.test(text)) {
        return { type: "waiting_clarification", transcript };
      }
      if (/(?:need more help|more help|additional help|और मदद|मुझे और मदद|ಹೆಚ್ಚಿನ ಸಹಾಯ|ಇನ್ನಷ್ಟು ಸಹಾಯ)/i.test(text)) {
        return { type: "waiting_help", transcript };
      }
      if (/(?:yes[, ]+i understood|i understood|understood|समझ गया|समझ गई|हाँ.*समझ|ಅರ್ಥವಾಯಿತು|ಹೌದು.*ಅರ್ಥ)/i.test(text)) {
        return { type: "waiting_understood", transcript };
      }
      if (/(?:ask staff|staff repeat|notify staff)/i.test(text)) {
        return { type: "waiting_ask_repeat", transcript };
      }
      if (/(?:repeat|again|दोहरा|ಮತ್ತೆ)/i.test(text)) {
        return { type: "waiting_repeat", transcript };
      }
    }
  }

  if (screen === "complete" && /(?:continue|new request|जारी|नया अनुरोध|ಮುಂದುವರಿಸಿ|ಹೊಸ ವಿನಂತಿ)/i.test(text)) {
    return { type: "complete_new", transcript };
  }

  if (screen === "home" || screen === "complete") {
    if (/(?:^(?:ask for help|ask help)$|^(?:मदद मांगें|मदद मांगना)$|^(?:ಸಹಾಯ ಕೇಳಿ)$)/i.test(text)) {
      return { type: "open_ask_help", transcript };
    }
    if (/(?:^(?:my requests|show my requests|check my requests)$|^(?:मेरे अनुरोध)$|^(?:ನನ್ನ ವಿನಂತಿಗಳು)$)/i.test(text)) {
      return { type: "open_my_requests", transcript };
    }
    if (/(?:what can i say|voice commands|help commands)/i.test(text)) {
      return { type: "help_commands", transcript };
    }

    const matchedCategory = [
      ["doctor", /(?:doctor|डॉक्टर|ವೈದ್ಯ)/i],
      ["water", /(?:water|पानी|ನೀರು)/i],
      ["food", /(?:food|खाना|ಆಹಾರ)/i],
      ["medicine", /(?:medicine|दवा|ಔಷಧ)/i],
      ["pain", /(?:pain|दर्द|ನೋವು)/i],
      ["bathroom", /(?:bathroom|toilet|washroom|बाथरूम|ಶೌಚಾಲಯ|ಬಾತ್)/i],
      ["blanket", /(?:blanket|कंबल|ಕಂಬಳಿ)/i],
      ["help", /(?:help|nurse|मदद|ಸಹಾಯ)/i]
    ].find(([, regex]) => regex.test(text))?.[0];

    if (matchedCategory) {
      return { type: "select_category", category: matchedCategory, transcript };
    }

    if (/^(?:submit request|send request|continue|send|next|confirm|जारी|भेज|पुष्टि|ಮುಂದುವರಿಸಿ|ಕಳುಹಿಸ|ಖಚಿತ)$/i.test(text)) {
      return {
        type: screen === "home" && hasSelectedMessage ? "submit_selected" : "prompt_select",
        transcript
      };
    }

    if (transcript.length >= 3) {
      return { type: "custom_draft", transcript };
    }
  }

  return { type: "unrecognized", transcript };
}

function PatientApp({ onStaffLoginClick }) {
  const {
    language,
    languageSelected,
    onboardingStep,
    setOnboardingStep,
    setLanguage,
    speak,
    stopSpeaking,
    fontScale,
    increaseText,
    highContrast,
    setHighContrast,
    audioAssistance,
    setAudioAssistance,
    speechMode,
    setSpeechMode,
    voiceControls,
    setVoiceControls,
    hearingMode,
    setHearingMode,
    motorMode,
    setMotorMode,
    caregiverMode,
    setCaregiverMode,
    multipleNeeds,
    setMultipleNeeds,
    preferNotToSpecify,
    setPreferNotToSpecify,
    micConsentGiven,
    setMicConsentGiven,
    micPermissionState,
    requestMicrophonePermission,
    audioBlocked,
    clearAudioBlocked,
    onboardingCompleted,
    completeOnboarding,
    replayOnboarding,
    speechSupported,
    speechRecognitionSupported,
    voiceAvailableForLanguage,
    isVoiceAvailableFor,
    isSpeaking,
    lastSpokenCaption,
    speechError,
    activeAccessibilityModes
  } = useAccessibility();

  const [request, setRequest] = useState("");
  const [custom, setCustom] = useState("");
  const [pendingMessage, setPendingMessage] = useState("");
  const [pendingCategory, setPendingCategory] = useState("custom");
  const [pendingKey, setPendingKey] = useState("");
  const [pendingParentRequestId, setPendingParentRequestId] = useState("");
  const [followUpParentRequest, setFollowUpParentRequest] = useState(null);
  const [submittedMessage, setSubmittedMessage] = useState("");
  const [response, setResponse] = useState(null);
  const [handledResponseId, setHandledResponseId] = useState("");
  const [screen, setScreen] = useState("home");
  const [homeView, setHomeView] = useState("hub");
  const [showMoreRequestOptions, setShowMoreRequestOptions] = useState(false);
  const [clarificationOpen, setClarificationOpen] = useState(false);
  const [clarificationNote, setClarificationNote] = useState("");
  const [listeningClarification, setListeningClarification] = useState(false);
  const [caregiverAssistNote, setCaregiverAssistNote] = useState(false);
  const [status, setStatus] = useState("");
  const [sessionRequests, setSessionRequests] = useState([]);
  const [sessionResponses, setSessionResponses] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [deliveryConfirmed, setDeliveryConfirmed] = useState(false);
  const [lastTranscript, setLastTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [listeningCommand, setListeningCommand] = useState(false);
  const [processingVoice, setProcessingVoice] = useState(false);
  const [voiceRestartNonce, setVoiceRestartNonce] = useState(0);
  const [startupGreetingSettled, setStartupGreetingSettled] = useState(() => {
    if (hearingMode) return true;
    if (!onboardingCompleted) return false;
    return !audioAssistance;
  });
  const [micGestureRequired, setMicGestureRequired] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine !== false : true
  );
  const [error, setError] = useState("");
  const [lastFailedAction, setLastFailedAction] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const [sessionId, setSessionId] = useState(() => loadStoredPatientSession()?.sessionId || "");
  const [sessionToken, setSessionToken] = useState(() => loadStoredPatientSession()?.sessionToken || "");
  const [messageId, setMessageId] = useState(() => loadStoredPatientSession()?.messageId || "");
  const [showA11yPanel, setShowA11yPanel] = useState(false);

  const attemptedGreetingRef = useRef(false);
  const attemptedLangPromptRef = useRef(false);
  const submittingRef = useRef(false);
  const lastShownResponseIdRef = useRef("");
  const prevPollStatusRef = useRef("");
  const autoListenStageRef = useRef("");
  const autoRestartCountRef = useRef(0);
  const recognitionRef = useRef(null);
  const recognitionTokenRef = useRef(0);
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

  const announce = useCallback((msg) => {
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(msg));
  }, []);

  const stopListening = useCallback(() => {
    recognitionTokenRef.current += 1;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort failures on already ended recognition instances.
      }
      recognitionRef.current = null;
    }
    setListening(false);
    setListeningCommand(false);
    setListeningClarification(false);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => () => stopListening(), [stopListening]);

  useEffect(() => {
    if (
      speechMode ||
      (onboardingCompleted && !voiceControls) ||
      (!onboardingCompleted && hearingMode && !motorMode)
    ) {
      stopListening();
    }
  }, [onboardingCompleted, voiceControls, speechMode, hearingMode, motorMode, stopListening]);

  useEffect(() => {
    setVoiceFeedback("");
    setLastTranscript("");
  }, [language]);

  const speakContextualPrompt = useCallback(() => {
    clearAudioBlocked();
    if (hearingMode || !speechSupported) return false;

    const onBlocked = () => {
      announce(t.audioBlockedNotice);
    };

    if (!onboardingCompleted) {
      if (!languageSelected) {
        announce(t.languageFirstVoicePrompt);
        return speak(t.languageFirstVoicePrompt, {
          onBlocked
        });
      }
      if (onboardingStep === "confirm") {
        return speak(onboardingConfirmSpeechText, { onBlocked });
      }
      return speak(onboardingNeedsSpeechText, {
        onBlocked
      });
    }

    if (screen === "confirm" && pendingMessage) {
      return speak(
        t.heardConfirmFormat.replace("{message}", pendingMessage),
        { onBlocked }
      );
    }

    if (screen === "waiting" && response) {
      return speak(response.message, {
        lang: response.language || language,
        onBlocked
      });
    }

    if (screen === "waiting") {
      return speak(t.waiting, { onBlocked });
    }

    const homeGreeting =
      motorMode || voiceControls
        ? `${t.voiceAskHowToHelp} ${t.choose}`
        : `${t.welcome}. ${t.choose}`;
    return speak(homeGreeting, { onBlocked });
  }, [
    announce,
    clearAudioBlocked,
    hearingMode,
    language,
    motorMode,
    onboardingCompleted,
    pendingMessage,
    response,
    screen,
    speak,
    speechSupported,
    t.audioBlockedNotice,
    t.choose,
    t.heardConfirmFormat,
    t.languageFirstVoicePrompt,
    t.voiceAskHowToHelp,
    t.waiting,
    t.welcome,
    t.welcomeShortIntro,
    languageSelected,
    voiceControls
  ]);

  const readAllCategoriesAloud = useCallback(() => {
    const categoriesText = REQUEST_ITEMS.map((item) => t[item.id]).join(", ");
    const fullText = `${t.categoriesIntro} ${categoriesText}. ${t.voiceCommandHelp}`;
    announce(fullText);
    if (!hearingMode) {
      speak(fullText, {
        onBlocked: () => announce(t.audioBlockedNotice)
      });
    }
  }, [announce, hearingMode, speak, t]);

  // Persist active patient session across page reloads in current browser tab
  useEffect(() => {
    try {
      if (sessionId && sessionToken) {
        sessionStorage.setItem(
          PATIENT_SESSION_STORAGE_KEY,
          JSON.stringify({ sessionId, sessionToken, messageId })
        );
      }
    } catch {
      // Non-critical sessionStorage error
    }
  }, [sessionId, sessionToken, messageId]);

  // Resume active request tracking if a waiting request existed before page refresh
  useEffect(() => {
    const stored = loadStoredPatientSession();
    if (!stored?.sessionId || !stored?.sessionToken) {
      return undefined;
    }

    const controller = new AbortController();
    Promise.all([
      fetchSessionRequests(stored.sessionId, stored.sessionToken, {
        signal: controller.signal
      }),
      fetchStaffResponses(stored.sessionId, {
        sessionToken: stored.sessionToken,
        signal: controller.signal
      }).catch(() => [])
    ])
      .then(([requests, responsesList]) => {
        setSessionRequests(requests);
        setSessionResponses(responsesList);
        if (!stored.messageId) return;
        const activeReq = requests.find((item) => item.id === stored.messageId);
        if (activeReq && activeReq.status !== "completed") {
          setSubmittedMessage(activeReq.message);
          setStatus(activeReq.status);
          setDeliveryConfirmed(true);
          prevPollStatusRef.current = activeReq.status;
          const matchingResp = responsesList.filter((r) => r.messageId === activeReq.id);
          if (matchingResp.length > 0) {
            setResponse(matchingResp[matchingResp.length - 1]);
          }
          setScreen("waiting");
        }
      })
      .catch(() => {
        // Ignore stale or invalid stored sessions cleanly.
      });

    return () => controller.abort();
  }, []);

  // Announce language selection screen once via TTS in default/available language without starting microphone recording
  useEffect(() => {
    if (
      screen !== "home" ||
      onboardingCompleted ||
      languageSelected ||
      hearingMode ||
      !speechSupported ||
      attemptedLangPromptRef.current
    ) {
      return undefined;
    }

    if (!voiceAvailableForLanguage) {
      return undefined;
    }

    const timer = setTimeout(() => {
      attemptedLangPromptRef.current = true;
      speak(t.languageFirstVoicePrompt, {
        onBlocked: () => announce(t.audioBlockedNotice)
      });
    }, 80);

    return () => clearTimeout(timer);
  }, [
    announce,
    hearingMode,
    languageSelected,
    onboardingCompleted,
    screen,
    speak,
    speechSupported,
    t.audioBlockedNotice,
    t.languageFirstVoicePrompt,
    voiceAvailableForLanguage
  ]);

  const selectedNeedsList = useMemo(() => {
    const items = [];
    if (audioAssistance) items.push(t.optVoiceTitle);
    if (hearingMode) items.push(t.optVisualTitle);
    if (speechMode) items.push(t.optNonSpeakingTitle);
    if (motorMode) items.push(t.optMotorTitle);
    if (caregiverMode) items.push(t.optCaregiverTitle);
    if (multipleNeeds && items.length < 2) items.push(t.optMultipleTitle);
    if (items.length === 0 || preferNotToSpecify) {
      return [t.standardModeSummary];
    }
    return items;
  }, [
    audioAssistance,
    hearingMode,
    speechMode,
    motorMode,
    caregiverMode,
    multipleNeeds,
    preferNotToSpecify,
    t.optVoiceTitle,
    t.optVisualTitle,
    t.optNonSpeakingTitle,
    t.optMotorTitle,
    t.optCaregiverTitle,
    t.optMultipleTitle,
    t.standardModeSummary
  ]);

  const onboardingNeedsSpeechText = useMemo(
    () =>
      `${t.onboardingNeedsQuestion} ${t.optVoiceTitle}. ${t.optVisualTitle}. ${t.optNonSpeakingTitle}. ${t.optMotorTitle}. ${t.optMultipleTitle}. ${t.optCaregiverTitle}. ${t.optPreferNotTitle}.`,
    [
      t.onboardingNeedsQuestion,
      t.optVoiceTitle,
      t.optVisualTitle,
      t.optNonSpeakingTitle,
      t.optMotorTitle,
      t.optMultipleTitle,
      t.optCaregiverTitle,
      t.optPreferNotTitle
    ]
  );

  const onboardingConfirmSpeechText = useMemo(
    () =>
      `${t.onboardingConfirmTitle}. ${t.onboardingConfirmSpokenPrefix}: ${selectedNeedsList.join(", ")}. ${t.onboardingConfirmHint}`,
    [
      t.onboardingConfirmTitle,
      t.onboardingConfirmSpokenPrefix,
      selectedNeedsList,
      t.onboardingConfirmHint
    ]
  );
  // Attempt spoken onboarding prompt after language selection (no automatic mic start)
  useEffect(() => {
    const needsStartupSpeech =
      screen === "home" &&
      !hearingMode &&
      (onboardingCompleted ? audioAssistance : languageSelected);

    if (!needsStartupSpeech) {
      setStartupGreetingSettled(onboardingCompleted ? true : false);
      return undefined;
    }

    if (attemptedGreetingRef.current) {
      return undefined;
    }

    console.info("[SwarSetu Voice] Startup greeting check:", {
      screen,
      onboardingCompleted,
      languageSelected,
      onboardingStep,
      audioAssistance,
      hearingMode,
      speechSupported,
      voiceAvailableForLanguage
    });

    if (!speechSupported) {
      attemptedGreetingRef.current = true;
      setStartupGreetingSettled(true);
      return undefined;
    }

    const runGreeting = () => {
      attemptedGreetingRef.current = true;
      const settle = (reason) => {
        console.info("[SwarSetu Voice] Startup greeting settled:", reason);
        setStartupGreetingSettled(true);
      };

      if (!onboardingCompleted) {
        if (onboardingStep === "confirm") {
          if (!audioAssistance) {
            settle("confirm-audio-off");
            return;
          }
          const queued = speak(onboardingConfirmSpeechText, {
            onEnd: () => settle("confirm-onend"),
            onBlocked: () => {
              announce(t.audioBlockedNotice);
              settle("confirm-blocked");
            },
            onError: (err) => settle(`confirm-error:${err}`)
          });
          if (!queued) settle("confirm-not-queued");
          return;
        }
        const queued = speak(onboardingNeedsSpeechText, {
          onEnd: () => settle("onboarding-onend"),
          onBlocked: () => {
            announce(t.audioBlockedNotice);
            settle("onboarding-blocked");
          },
          onError: (err) => settle(`onboarding-error:${err}`)
        });
        if (!queued) settle("onboarding-not-queued");
        return;
      }

      const returningPrompt =
        motorMode || voiceControls
          ? `${t.voiceAskHowToHelp} ${t.voiceCommandHelp}`
          : `${t.welcome}. ${t.choose}`;
      const queued = speak(returningPrompt, {
        onEnd: () => settle("welcome-onend"),
        onBlocked: () => {
          announce(t.audioBlockedNotice);
          settle("welcome-blocked");
        },
        onError: (err) => settle(`welcome-error:${err}`)
      });
      if (!queued) settle("welcome-not-queued");
    };

    if (voiceAvailableForLanguage) {
      const timer = setTimeout(runGreeting, 60);
      return () => clearTimeout(timer);
    }

    // Voices load asynchronously on Microsoft Edge; wait briefly before settling without blocking mic startup
    const fallbackTimer = setTimeout(() => {
      console.warn("[SwarSetu Voice] Timed out waiting for TTS voices; settling startup greeting");
      attemptedGreetingRef.current = true;
      setStartupGreetingSettled(true);
    }, 1000);

    return () => clearTimeout(fallbackTimer);
  }, [
    announce,
    audioAssistance,
    hearingMode,
    languageSelected,
    onboardingCompleted,
    screen,
    speak,
    speechSupported,
    t.audioBlockedNotice,
    t.choose,
    t.onboardingConfirmHint,
    t.onboardingNeedsQuestion,
    t.voiceAskHowToHelp,
    t.voiceCommandHelp,
    t.welcome,
    t.welcomeShortIntro,
    onboardingConfirmSpeechText,
    onboardingNeedsSpeechText,
    onboardingStep,
    motorMode,
    voiceControls,
    voiceAvailableForLanguage
  ]);

  // One-time accessible gesture unlock when browser autoplay blocks spoken startup
  useEffect(() => {
    if (!audioBlocked || hearingMode) {
      return undefined;
    }

    const cleanup = () => {
      document.removeEventListener("pointerdown", handlePointerUnlock);
      document.removeEventListener("keydown", handleKeyUnlock);
    };

    const triggerUnlock = (event) => {
      cleanup();
      const target = event.target;
      if (target instanceof Element && target.closest("[data-skip-audio-unlock='true']")) {
        clearAudioBlocked();
        return;
      }
      speakContextualPrompt();
    };

    const handlePointerUnlock = (event) => triggerUnlock(event);
    const handleKeyUnlock = (event) => {
      if (event.key !== "Enter" && event.key !== " ") {
        return;
      }
      triggerUnlock(event);
    };

    document.addEventListener("pointerdown", handlePointerUnlock);
    document.addEventListener("keydown", handleKeyUnlock);

    return cleanup;
  }, [audioBlocked, clearAudioBlocked, hearingMode, speakContextualPrompt]);

  function getSelectedMessage() {
    if (request === "custom") return custom.trim();
    return request ? t[request] : "";
  }

  function startSpeechRecognition(onTranscript, setActiveFlag, options = {}) {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    const recognitionLang =
      language === "hi" ? "hi-IN" :
      language === "kn" ? "kn-IN" : "en-IN";

    console.info("[SwarSetu Voice] startSpeechRecognition requested:", {
      isAutoStart: Boolean(options.isAutoStart),
      skipCue: Boolean(options.skipCue),
      micPermissionState,
      audioBlocked,
      speechRecognitionSupported,
      lang: recognitionLang
    });

    if (!SpeechRecognition) {
      console.warn("[SwarSetu Voice] SpeechRecognition constructor missing");
      setError(t.micUnavailableExplanation);
      announce(t.micUnavailableExplanation);
      if (audioAssistance && !hearingMode) {
        speak(t.micUnavailableExplanation);
      }
      return;
    }

    if (micPermissionState === "denied") {
      console.warn("[SwarSetu Voice] Blocked start: micPermissionState=denied");
      setError(t.micDeniedExplanation);
      setVoiceFeedback(t.micDeniedExplanation);
      announce(t.micDeniedExplanation);
      if (audioAssistance && !hearingMode) {
        speak(t.micDeniedExplanation);
      }
      return;
    }

    if (micPermissionState === "unavailable") {
      console.warn("[SwarSetu Voice] Blocked start: micPermissionState=unavailable");
      setError(t.micUnavailableExplanation);
      announce(t.micUnavailableExplanation);
      if (audioAssistance && !hearingMode) {
        speak(t.micUnavailableExplanation);
      }
      return;
    }

    stopListening();
    const requestToken = recognitionTokenRef.current + 1;
    recognitionTokenRef.current = requestToken;

    const beginRecognition = () => {
      if (recognitionTokenRef.current !== requestToken || recognitionRef.current) {
        return;
      }
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = recognitionLang;
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        console.info("[SwarSetu Voice] recognition.onstart fired");
        setMicGestureRequired(false);
        setActiveFlag(true);
        setError("");
        announce(t.listeningPrompt);
      };

      recognition.onend = () => {
        console.info("[SwarSetu Voice] recognition.onend fired");
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        setActiveFlag(false);
      };

      recognition.onerror = (event) => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        setActiveFlag(false);
        const code = event?.error || "";
        console.warn("[SwarSetu Voice] recognition.onerror fired:", {
          code,
          isAutoStart: Boolean(options.isAutoStart),
          micPermissionState
        });

        if (code === "aborted") return;

        if (
          (code === "not-allowed" || code === "service-not-allowed") &&
          micPermissionState === "granted"
        ) {
          setMicGestureRequired(true);
          setVoiceFeedback(t.micGestureRequiredNotice);
          announce(t.micGestureRequiredNotice);
          if (audioAssistance && !hearingMode && !audioBlocked) {
            speak(t.micGestureRequiredNotice);
          }
          return;
        }

        let msg = t.speechRecGenericError;
        if (code === "not-allowed" || code === "service-not-allowed") {
          msg = t.micDeniedExplanation;
        } else if (code === "audio-capture") {
          msg = t.micUnavailableExplanation;
        } else if (code === "no-speech") {
          msg = t.speechRecNoSpeech;
        } else if (code === "network") {
          msg = t.speechRecNetworkError;
        }

        if (options.isAutoStart && code === "no-speech") {
          setVoiceFeedback(msg);
          announce(msg);
          if (
            (motorMode || (audioAssistance && voiceControls)) &&
            !speechMode &&
            micPermissionState === "granted" &&
            autoRestartCountRef.current < 2
          ) {
            autoRestartCountRef.current += 1;
            autoListenStageRef.current = "";
            setVoiceRestartNonce((n) => n + 1);
          }
          return;
        }

        setError(msg);
        setVoiceFeedback(msg);
        announce(msg);
        if (audioAssistance && !hearingMode && !audioBlocked) {
          speak(msg);
        }
      };

      recognition.onresult = (event) => {
        const resultList = event.results?.[0];
        const transcript = resultList?.[0]?.transcript?.trim() || "";
        const alternatives = resultList
          ? Array.from(resultList).map((alt) => String(alt?.transcript || "").trim()).filter(Boolean)
          : [];
        console.info("[SwarSetu Voice] recognition.onresult:", {
          transcriptLength: transcript.length,
          alternativeCount: alternatives.length
        });
        if (transcript) {
          autoRestartCountRef.current = 0;
          setProcessingVoice(true);
          try {
            onTranscript(transcript, alternatives);
          } finally {
            setProcessingVoice(false);
          }
        }
      };

      try {
        console.info("[SwarSetu Voice] Calling recognition.start()", { lang: recognitionLang });
        recognition.start();
      } catch (err) {
        console.warn("[SwarSetu Voice] recognition.start() threw synchronously:", err);
        recognitionRef.current = null;
        setActiveFlag(false);
        if (micPermissionState === "granted") {
          setMicGestureRequired(true);
          setVoiceFeedback(t.micGestureRequiredNotice);
          announce(t.micGestureRequiredNotice);
        } else {
          setError(t.micPromptExplanation);
          announce(t.micPromptExplanation);
          if (audioAssistance && !hearingMode && !audioBlocked) {
            speak(t.micPromptExplanation);
          }
        }
      }
    };

    const shouldSpeakListeningCue =
      !options.skipCue &&
      !audioBlocked &&
      audioAssistance &&
      !hearingMode &&
      speechSupported &&
      voiceAvailableForLanguage;

    if (shouldSpeakListeningCue) {
      let launched = false;
      const launchOnce = (triggerSource) => {
        if (launched) return;
        launched = true;
        console.info("[SwarSetu Voice] Launching recognition after TTS cue:", triggerSource);
        beginRecognition();
      };
      const startedSpeech = speak(t.listeningPrompt, {
        onEnd: () => launchOnce("onEnd"),
        onBlocked: (reason) => launchOnce(`onBlocked:${reason}`),
        onError: (err) => launchOnce(`onError:${err}`)
      });
      if (!startedSpeech) {
        launchOnce("speak-returned-false");
      }
    } else {
      beginRecognition();
    }
  }

  const activateMicrophoneFlow = useCallback(async () => {
    if (speechMode) {
      announce(t.speechActive);
      return;
    }
    setMicConsentGiven(true);

    if (!speechRecognitionSupported) {
      setError(t.micUnavailableExplanation);
      announce(t.micUnavailableExplanation);
      if (audioAssistance && !hearingMode) {
        speak(t.micUnavailableExplanation);
      }
      return;
    }

    const result =
      micPermissionState === "granted"
        ? { status: "granted" }
        : await requestMicrophonePermission();

    if (result.status === "granted") {
      announce(t.micGrantedFeedback);
      setError("");
      setVoiceFeedback(t.micGrantedFeedback);
      const triggerVoice = () => {
        if (!onboardingCompleted) {
          startOnboardingVoice({ skipCue: !languageSelected });
        } else {
          handleVoiceCommand();
        }
      };

      if (
        languageSelected &&
        audioAssistance &&
        !hearingMode &&
        speechSupported &&
        voiceAvailableForLanguage
      ) {
        let done = false;
        const next = () => {
          if (done) return;
          done = true;
          triggerVoice();
        };
        const ok = speak(t.micGrantedFeedback, {
          onEnd: next,
          onBlocked: next,
          onError: next
        });
        if (!ok) next();
      } else {
        triggerVoice();
      }
      return;
    }

    const errMsg =
      result.status === "denied"
        ? t.micDeniedExplanation
        : t.micUnavailableExplanation;
    setError(errMsg);
    setVoiceFeedback(errMsg);
    announce(errMsg);
    if (audioAssistance && !hearingMode) {
      speak(errMsg);
    }
  }, [
    announce,
    audioAssistance,
    hearingMode,
    languageSelected,
    micPermissionState,
    onboardingCompleted,
    requestMicrophonePermission,
    setMicConsentGiven,
    speak,
    speechRecognitionSupported,
    speechSupported,
    t.micDeniedExplanation,
    t.micGrantedFeedback,
    t.micUnavailableExplanation,
    t.speechActive,
    speechMode,
    voiceAvailableForLanguage
  ]);

  function startVoiceInput() {
    setMicConsentGiven(true);
    startSpeechRecognition((transcript) => {
      setCustom(transcript);
      setRequest("custom");
      setError("");
      announce(`${t.selected}: ${transcript}`);
    }, setListening);
  }

  function handleSelectOnboardingLanguage(langCode) {
    stopListening();
    stopSpeaking();
    clearAudioBlocked();
    attemptedGreetingRef.current = false;
    autoListenStageRef.current = "";
    autoRestartCountRef.current = 0;
    setStartupGreetingSettled(false);
    setLanguage(langCode);
    setOnboardingStep("needs");
  }

  function goToOnboardingConfirm() {
    stopListening();
    stopSpeaking();
    setError("");
    setVoiceFeedback("");
    attemptedGreetingRef.current = true;
    setOnboardingStep("confirm");
    const confirmSpeech = `${t.onboardingConfirmTitle}. ${t.onboardingConfirmSpokenPrefix}: ${selectedNeedsList.join(", ")}. ${t.onboardingConfirmHint}`;
    announce(confirmSpeech);
    if (audioAssistance && !hearingMode && speechSupported && voiceAvailableForLanguage) {
      speak(confirmSpeech, {
        onBlocked: () => announce(t.audioBlockedNotice)
      });
    }
  }

  function editOnboardingChoices() {
    stopListening();
    stopSpeaking();
    setError("");
    setVoiceFeedback("");
    setOnboardingStep("needs");
    announce(t.onboardingNeedsQuestion);
    if (!hearingMode && speechSupported && voiceAvailableForLanguage) {
      speak(onboardingNeedsSpeechText, {
        onBlocked: () => announce(t.audioBlockedNotice)
      });
    }
  }

  function finishOnboarding(action, nextHomeView = "hub") {
    hasNavigatedRef.current = true;
    autoListenStageRef.current = "";
    stopListening();
    setError("");
    setVoiceFeedback("");
    setHomeView(nextHomeView);
    completeOnboarding(
      voiceControls && !speechMode && micConsentGiven ? { micConsentGiven: true } : {}
    );

    if (action === "customize") {
      setStartupGreetingSettled(true);
      setShowA11yPanel(true);
      announce(t.customizeA11y);
      return;
    }

    if (action === "skip") {
      setStartupGreetingSettled(true);
      clearAudioBlocked();
      stopSpeaking();
      announce(t.skipSetup);
      return;
    }

    announce(t.voiceAskHowToHelp);
    if (audioAssistance && !hearingMode) {
      const postSetupPrompt =
        nextHomeView === "ask" ? t.askWhatHelpQuestion : t.voiceAskHowToHelp;
      const queued = speak(postSetupPrompt, {
        onEnd: () => setStartupGreetingSettled(true),
        onBlocked: () => {
          announce(t.audioBlockedNotice);
          setStartupGreetingSettled(true);
        },
        onError: () => setStartupGreetingSettled(true)
      });
      if (!queued) {
        setStartupGreetingSettled(true);
      }
    } else {
      setStartupGreetingSettled(true);
    }
  }

  function startOnboardingVoice(options = {}) {
    setMicConsentGiven(true);
    setMicGestureRequired(false);
    if (!options.isAutoStart) {
      autoRestartCountRef.current = 0;
    }
    startSpeechRecognition((transcript, alternatives = []) => {
      setLastTranscript(transcript);
      setVoiceFeedback(`${t.voiceHeard}: "${transcript}"`);
      setError("");

      if (isNoisyVoiceTranscript(transcript)) {
        const fallbackMsg = !languageSelected ? t.voiceLangUnrecognized : t.voiceUnrecognized;
        setVoiceFeedback(fallbackMsg);
        announce(fallbackMsg);
        return;
      }

      if (!languageSelected) {
        const allCandidates = [transcript, ...alternatives];
        for (const candidate of allCandidates) {
          const matchedLang = classifySpokenLanguage(candidate);
          if (matchedLang) {
            handleSelectOnboardingLanguage(matchedLang);
            return;
          }
        }
        setVoiceFeedback(t.voiceLangUnrecognized);
        announce(t.voiceLangUnrecognized);
        if (!hearingMode && speechSupported && voiceAvailableForLanguage) {
          speak(t.voiceLangUnrecognized);
        }
        return;
      }

      const parsed = classifyOnboardingChoices(transcript);
      const { choices, intent } = parsed;

      if (intent === "emergency") {
        setRequest("emergency");
        reviewSelectedMessage(t.emergency, "emergency");
        return;
      }

      if (intent === "stop") {
        stopListening();
        stopSpeaking();
        setVoiceFeedback(t.voiceCommandListeningStopped);
        announce(t.voiceCommandListeningStopped);
        return;
      }

      if (intent === "repeat") {
        const msg = onboardingStep === "confirm" ? onboardingConfirmSpeechText : onboardingNeedsSpeechText;
        announce(msg);
        if (!hearingMode && speechSupported && voiceAvailableForLanguage) {
          speak(msg);
        }
        return;
      }

      if (choices.length > 0) {
        if (choices.includes("preferNot")) {
          setPreferNotToSpecify(true);
          stopSpeaking();
          announce(t.optPreferNotTitle);
        } else {
          if (choices.includes("vision")) {
            setAudioAssistance(true);
            if (speechRecognitionSupported && !choices.includes("speech") && !speechMode) {
              setVoiceControls(true);
            }
          }
          if (choices.includes("hearing")) {
            setHearingMode(true);
            stopSpeaking();
          }
          if (choices.includes("speech")) {
            setSpeechMode(true);
            setVoiceControls(false);
            stopListening();
          }
          if (choices.includes("motor")) {
            setMotorMode(true);
          }
          if (choices.includes("multiple") || choices.length >= 2) {
            setMultipleNeeds(true);
          }
          if (choices.includes("caregiver")) {
            setCaregiverMode(true);
          }
        }
        if (intent === "continue") {
          if (onboardingStep === "confirm") {
            finishOnboarding("continue", "hub");
          } else {
            goToOnboardingConfirm();
          }
        } else {
          announce(`${t.recognizedChoicesLabel}: ${transcript}`);
        }
        return;
      }

      if (intent === "edit") {
        if (onboardingStep === "confirm") {
          editOnboardingChoices();
        }
        return;
      }

      if (intent === "continue") {
        if (onboardingStep === "confirm") {
          finishOnboarding("continue", "hub");
        } else {
          goToOnboardingConfirm();
        }
        return;
      }

      setVoiceFeedback(t.voiceUnrecognized);
      announce(t.voiceUnrecognized);
    }, setListeningCommand, options);
  }

  function reviewSelectedMessage(messageText, categoryName, parentIdOverride = "") {
    const rawMsg = String(messageText || "").trim();
    if (!rawMsg) {
      setError(t.emptyRequest);
      announce(t.emptyRequest);
      return;
    }

    const cleanMsg =
      caregiverMode && caregiverAssistNote && categoryName !== "emergency"
        ? `[${t.caregiverPrefixLabel}] ${rawMsg}`
        : rawMsg;

    hasNavigatedRef.current = true;
    autoListenStageRef.current = "";
    setError("");
    setLastFailedAction(null);
    setVoiceFeedback("");
    setPendingMessage(cleanMsg);
    setPendingCategory(categoryName || "custom");
    setPendingKey(createUuid());
    setPendingParentRequestId(parentIdOverride || followUpParentRequest?.id || "");
    setScreen("confirm");

    const confirmCue = t.heardConfirmFormat.replace("{message}", cleanMsg);
    announce(confirmCue);
    if (audioAssistance && !hearingMode) {
      speak(confirmCue, {
        onBlocked: () => announce(t.audioBlockedNotice)
      });
    }
  }

  function processVoiceCommandTranscript(transcript) {
    setLastTranscript(transcript);
    setVoiceFeedback(`${t.voiceHeard}: "${transcript}"`);
    setError("");

    const intent = classifyVoiceCommand(transcript, {
        screen,
        hasResponse: Boolean(response),
        pendingCategory,
        hasSelectedMessage: Boolean(getSelectedMessage())
      });

      switch (intent.type) {
        case "noisy": {
          setVoiceFeedback(t.voiceUnrecognized);
          announce(t.voiceUnrecognized);
          return;
        }
        case "stop_listening": {
          stopListening();
          setVoiceFeedback(t.voiceCommandListeningStopped);
          announce(t.voiceCommandListeningStopped);
          if (audioAssistance && !hearingMode) {
            speak(t.voiceCommandListeningStopped);
          }
          return;
        }
        case "start_listening": {
          autoListenStageRef.current = "";
          autoRestartCountRef.current = 0;
          if (!listening && !listeningCommand) {
            setVoiceRestartNonce((n) => n + 1);
          }
          return;
        }
        case "confirm_emergency": {
          if (!onboardingCompleted) {
            completeOnboarding();
          }
          submitRequest(pendingMessage || t.emergency, "emergency", "urgent");
          return;
        }
        case "confirm_submit": {
          if (!onboardingCompleted && pendingCategory === "emergency") {
            completeOnboarding();
          }
          submitRequest(
            pendingMessage,
            pendingCategory,
            pendingCategory === "emergency" ? "urgent" : undefined
          );
          return;
        }
        case "confirm_cancel": {
          hasNavigatedRef.current = true;
          autoListenStageRef.current = "";
          stopSpeaking();
          setPendingMessage("");
          setPendingCategory("custom");
          setPendingKey("");
          setScreen("home");
          announce(t.voiceAskHowToHelp);
          if (audioAssistance && !hearingMode) {
            speak(t.voiceAskHowToHelp);
          }
          return;
        }
        case "emergency": {
          setRequest("emergency");
          reviewSelectedMessage(t.emergency, "emergency");
          return;
        }
        case "open_accessibility": {
          setShowA11yPanel(true);
          announce(t.voiceCommandA11yOpened);
          if (audioAssistance && !hearingMode) {
            speak(t.voiceCommandA11yOpened);
          }
          return;
        }
        case "increase_text": {
          const nextPct = Math.round(Math.min(1.5, Number((fontScale + 0.1).toFixed(1))) * 100);
          increaseText();
          const msg = t.voiceCommandTextIncreased.replace("{percent}", String(nextPct));
          setVoiceFeedback(msg);
          announce(msg);
          if (audioAssistance && !hearingMode) {
            speak(msg);
          }
          return;
        }
        case "toggle_contrast": {
          const nextContrast = !highContrast;
          setHighContrast(nextContrast);
          const msg = nextContrast ? t.voiceCommandContrastOn : t.voiceCommandContrastOff;
          setVoiceFeedback(msg);
          announce(msg);
          if (audioAssistance && !hearingMode) {
            speak(msg);
          }
          return;
        }
        case "read_status": {
          const latestReq = sessionRequests[0];
          const activeStatus = status || latestReq?.status;
          if (!activeStatus) {
            setVoiceFeedback(t.voiceCommandNoStatus);
            announce(t.voiceCommandNoStatus);
            if (audioAssistance && !hearingMode) speak(t.voiceCommandNoStatus);
          } else {
            const statusMsg = `${t.trackingHeading}: ${t[getStatusTranslationKey(activeStatus)]}`;
            setVoiceFeedback(statusMsg);
            announce(statusMsg);
            if (audioAssistance && !hearingMode) speak(statusMsg);
          }
          return;
        }
        case "read_response": {
          const latestResp = response || sessionResponses[sessionResponses.length - 1];
          if (!latestResp?.message) {
            setVoiceFeedback(t.voiceCommandNoResponse);
            announce(t.voiceCommandNoResponse);
            if (audioAssistance && !hearingMode) speak(t.voiceCommandNoResponse);
          } else {
            const msgText = `${t.response}: ${latestResp.message}`;
            setVoiceFeedback(msgText);
            announce(msgText);
            if (audioAssistance && !hearingMode) {
              speak(latestResp.message, { lang: latestResp.language || language });
            }
          }
          return;
        }
        case "repeat_instructions": {
          readAllCategoriesAloud();
          if (motorMode || (audioAssistance && voiceControls)) {
            autoListenStageRef.current = "";
            setVoiceRestartNonce((n) => n + 1);
          }
          return;
        }
        case "open_requests":
        case "open_ask_help": {
          hasNavigatedRef.current = true;
          autoListenStageRef.current = "";
          if (!onboardingCompleted) {
            completeOnboarding(
              voiceControls && !speechMode ? { micConsentGiven: true } : {}
            );
          }
          setScreen("home");
          setHomeView("ask");
          announce(t.askWhatHelpQuestion);
          if (audioAssistance && !hearingMode) speak(t.askWhatHelpQuestion);
          return;
        }
        case "open_my_requests": {
          hasNavigatedRef.current = true;
          autoListenStageRef.current = "";
          if (!onboardingCompleted) {
            completeOnboarding(
              voiceControls && !speechMode ? { micConsentGiven: true } : {}
            );
          }
          setScreen("home");
          setHomeView("requests");
          announce(t.homeMyRequestsTitle);
          if (audioAssistance && !hearingMode) speak(t.homeMyRequestsTitle);
          return;
        }
        case "go_home": {
          startNewRequest({ speakPrompt: true });
          return;
        }
        case "go_back": {
          if (screen !== "home") {
            hasNavigatedRef.current = true;
            autoListenStageRef.current = "";
            stopSpeaking();
            setScreen("home");
            announce(t.voiceAskHowToHelp);
            if (audioAssistance && !hearingMode) {
              speak(t.voiceAskHowToHelp);
            }
            return;
          }
          break;
        }
        case "waiting_new":
        case "complete_new": {
          startNewRequest({ speakPrompt: true });
          return;
        }
        case "waiting_understood": {
          submitConfirmation("understood");
          return;
        }
        case "waiting_clarification": {
          submitConfirmation("clarification", clarificationNote);
          return;
        }
        case "waiting_ask_repeat": {
          submitConfirmation("repeat");
          return;
        }
        case "waiting_repeat": {
          if (audioAssistance && !hearingMode && response) {
            announce(`${t.response}: ${response.message}`);
            speak(response.message, {
              lang: response.language || language,
              queue: true
            });
            speak(t.followUpVoicePrompt, {
              lang: language,
              queue: true
            });
          } else {
            submitConfirmation("clarification", clarificationNote);
          }
          return;
        }
        case "waiting_help": {
          handleNeedMoreHelp();
          return;
        }
        case "help_commands": {
          announce(t.voiceCommandHelp);
          if (audioAssistance && !hearingMode) speak(t.voiceCommandHelp);
          return;
        }
        case "select_category": {
          setRequest(intent.category);
          setCustom("");
          reviewSelectedMessage(t[intent.category], intent.category);
          return;
        }
        case "submit_selected": {
          reviewRequest();
          return;
        }
        case "prompt_select": {
          announce(t.voiceAskHowToHelp);
          if (audioAssistance && !hearingMode) speak(t.voiceAskHowToHelp);
          return;
        }
        case "custom_draft": {
          setCustom(intent.transcript);
          setRequest("custom");
          reviewSelectedMessage(intent.transcript, "custom");
          return;
        }
        default:
          break;
      }

      setVoiceFeedback(`${t.voiceUnrecognized} ${t.voiceRecoveryHint}`);
      announce(`${t.voiceUnrecognized} ${t.voiceRecoveryHint}`);
      if (audioAssistance && !hearingMode) {
        speak(t.voiceRecoveryHint);
      }
      if (
        (motorMode || (audioAssistance && voiceControls)) &&
        !speechMode &&
        micPermissionState === "granted" &&
        autoRestartCountRef.current < 2
      ) {
        autoRestartCountRef.current += 1;
        autoListenStageRef.current = "";
        setVoiceRestartNonce((n) => n + 1);
      }
  }

  function handleVoiceCommand(options = {}) {
    setMicConsentGiven(true);
    setMicGestureRequired(false);
    if (!options.isAutoStart) {
      autoRestartCountRef.current = 0;
    }
    startSpeechRecognition(processVoiceCommandTranscript, setListeningCommand, options);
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

  function startClarificationVoiceInput() {
    setMicConsentGiven(true);
    startSpeechRecognition((transcript) => {
      setClarificationNote(transcript);
      setVoiceFeedback(`${t.voiceHeard}: "${transcript}"`);
      announce(`${t.voiceHeard}: ${transcript}`);
    }, setListeningClarification);
  }

  function reviewRequest() {
    const message = getSelectedMessage();
    reviewSelectedMessage(message, request || "custom", followUpParentRequest?.id || "");
  }

  async function submitRequest(
    messageOverride,
    categoryOverride,
    priorityOverride,
    clientKeyOverride,
    parentRequestIdOverride
  ) {
    const message = (messageOverride || pendingMessage || getSelectedMessage()).trim();
    const category = categoryOverride || pendingCategory || request || "custom";
    const priority =
      priorityOverride || (category === "emergency" ? "urgent" : "normal");
    const clientRequestKey = clientKeyOverride || pendingKey || createUuid();
    const linkedParentId =
      parentRequestIdOverride !== undefined
        ? parentRequestIdOverride
        : pendingParentRequestId || followUpParentRequest?.id || "";

    if (!message) {
      setError(t.emptyRequest);
      announce(t.emptyRequest);
      return;
    }

    if (submitting || submittingRef.current) return;

    submittingRef.current = true;
    hasNavigatedRef.current = true;
    setSubmitting(true);
    setDeliveryConfirmed(false);
    setError("");
    setLastFailedAction(null);

    const activeSessionId = sessionId || `session-${createUuid()}`;

    try {
      const created = await createPatientRequest({
        sessionId: activeSessionId,
        sessionToken: sessionToken || undefined,
        message,
        category,
        priority,
        language,
        accessibilityMode: activeAccessibilityModes,
        clientRequestKey,
        ...(linkedParentId ? { parentRequestId: linkedParentId } : {})
      });

      const finalMsg = created.message || message;
      const nextToken = created.sessionToken || sessionToken;
      setSessionId(created.sessionId || activeSessionId);
      if (nextToken) {
        setSessionToken(nextToken);
      }
      setMessageId(created.id);
      setSubmittedMessage(finalMsg);
      setPendingMessage("");
      setPendingCategory("custom");
      setPendingKey("");
      setPendingParentRequestId("");
      setFollowUpParentRequest(null);
      setClarificationOpen(false);
      setClarificationNote("");
      setResponse(null);
      setDeliveryConfirmed(true);
      lastShownResponseIdRef.current = "";
      prevPollStatusRef.current = created.status || "submitted";
      setHandledResponseId("");
      setStatus(created.status || "submitted");
      setSessionRequests((prev) => {
        const filtered = prev.filter((item) => item.id !== created.id);
        return [created, ...filtered];
      });
      setScreen("waiting");
      announce(`${t.requestSubmittedVoice} ${t.selected}: ${finalMsg}`);
      if (audioAssistance && !hearingMode) {
        speak(`${t.requestSubmittedVoice} ${t.selected}: ${finalMsg}`, {
          onBlocked: () => announce(t.audioBlockedNotice)
        });
      }
    } catch (err) {
      console.error("Request submission error:", err);
      setDeliveryConfirmed(false);
      const errMsg = formatApiError(err, {
        networkError: t.networkError,
        serverError: t.serverError,
        fallback: t.error
      });
      setError(`${errMsg} ${t.deliveryNotConfirmedNote}`);
      setLastFailedAction(() => () =>
        submitRequest(message, category, priority, clientRequestKey, linkedParentId)
      );
      announce(errMsg);
      if (audioAssistance && !hearingMode) {
        speak(errMsg);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (screen !== "waiting" || !sessionId || !sessionToken || !messageId) {
      return undefined;
    }

    const controller = new AbortController();

    async function pollPatientUpdates() {
      try {
        const [items, myRequests] = await Promise.all([
          fetchStaffResponses(sessionId, {
            sessionToken,
            signal: controller.signal
          }),
          fetchSessionRequests(sessionId, sessionToken, {
            signal: controller.signal
          })
        ]);

        setSessionRequests(myRequests);
        setSessionResponses(items);
        const currentReq = myRequests.find((item) => item.id === messageId);
        if (currentReq) {
          setStatus(currentReq.status);
          if (currentReq.status !== prevPollStatusRef.current) {
            prevPollStatusRef.current = currentReq.status;
            if (currentReq.status === "in_progress") {
              announce(t.statusInProgressVoice);
              if (audioAssistance && !hearingMode) {
                speak(t.statusInProgressVoice, { queue: true });
              }
            }
          }
        }

        const matching = items.filter((item) => item.messageId === messageId);
        const latest = matching[matching.length - 1];

        if (
          latest &&
          latest.id !== handledResponseId &&
          latest.id !== lastShownResponseIdRef.current
        ) {
          lastShownResponseIdRef.current = latest.id;
          setResponse(latest);
          setClarificationOpen(false);
          setClarificationNote("");
          if (!currentReq?.status || currentReq.status === "in_progress" || currentReq.status === "received" || currentReq.status === "submitted") {
            setStatus("staff_responded");
            prevPollStatusRef.current = "staff_responded";
          }
          setError("");
          announce(`${t.staffRespondedVoice} ${latest.message}. ${t.followUpVoicePrompt}`);
          if (audioAssistance && !hearingMode) {
            const responseLang = latest.language || language;
            if (responseLang === language) {
              speak(`${t.staffRespondedVoice} ${latest.message}. ${t.followUpVoicePrompt}`, {
                lang: language,
                queue: true,
                onBlocked: () => announce(t.audioBlockedNotice)
              });
            } else {
              speak(t.staffRespondedVoice, {
                lang: language,
                queue: true,
                onBlocked: () => announce(t.audioBlockedNotice)
              });
              speak(latest.message, {
                lang: responseLang,
                queue: true,
                preserveError: true
              });
              speak(t.followUpVoicePrompt, {
                lang: language,
                queue: true,
                preserveError: true
              });
            }
          }
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        console.error("Response polling error:", err);
        const errMsg = formatApiError(err, {
          networkError: t.networkError,
          serverError: t.serverError,
          fallback: t.error
        });
        setError(errMsg);
        announce(errMsg);
      }
    }

    pollPatientUpdates();
    const intervalId = setInterval(pollPatientUpdates, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      clearInterval(intervalId);
    };
  }, [
    screen,
    sessionId,
    sessionToken,
    messageId,
    handledResponseId,
    audioAssistance,
    hearingMode,
    language,
    speak,
    announce,
    t.audioBlockedNotice,
    t.error,
    t.networkError,
    t.serverError,
    t.followUpVoicePrompt,
    t.response,
    t.staffRespondedVoice,
    t.statusInProgressVoice
  ]);

  async function submitConfirmation(value, noteOverride = "") {
    if (!messageId || confirming) return;

    hasNavigatedRef.current = true;
    setConfirming(true);
    setError("");
    setLastFailedAction(null);

    try {
      const updated = await confirmPatientResponse({
        messageId,
        status: value,
        sessionToken,
        responseId: response?.id,
        note: noteOverride || undefined
      });

      if (response?.id) {
        setHandledResponseId(response.id);
      }

      const nextStatus = updated.status || value;
      setStatus(nextStatus);
      setSessionRequests((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );

      if (value === "clarification" || value === "repeat") {
        setClarificationOpen(false);
        setClarificationNote("");
        announce(t.clarificationSentNote);
        if (audioAssistance && !hearingMode) {
          speak(t.clarificationSentNote);
        }
      } else if (value === "help") {
        announce(t.helpRecorded);
      } else {
        setScreen("complete");
        announce(`${t.thankyou} ${t.understoodConfirmedNote}`);
        if (audioAssistance && !hearingMode) {
          speak(t.thankyou);
        }
      }
    } catch (err) {
      console.error("Confirmation error:", err);
      const errMsg = formatApiError(err, {
        networkError: t.networkError,
        serverError: t.serverError,
        fallback: t.error
      });
      setError(errMsg);
      setLastFailedAction(() => () => submitConfirmation(value, noteOverride));
      announce(errMsg);
    } finally {
      setConfirming(false);
    }
  }

  async function handleNeedMoreHelp() {
    if (!messageId || confirming) return;
    hasNavigatedRef.current = true;
    setConfirming(true);
    setError("");
    setLastFailedAction(null);

    try {
      if (status !== "completed" && status !== "further_assistance") {
        const updated = await confirmPatientResponse({
          messageId,
          status: "help",
          sessionToken,
          responseId: response?.id
        });
        setSessionRequests((prev) =>
          prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
        );
      }
      const origReq =
        sessionRequests.find((item) => item.id === messageId) || {
          id: messageId,
          message: submittedMessage,
          responses: response ? [response] : []
        };
      setFollowUpParentRequest({
        ...origReq,
        latestResponse: response?.message || ""
      });
      setRequest("");
      setCustom("");
      setPendingMessage("");
      setPendingCategory("custom");
      setPendingKey("");
      setClarificationOpen(false);
      setClarificationNote("");
      setScreen("home");
      setHomeView("ask");
      announce(`${t.additionalHelpPrompt} ${t.askWhatHelpQuestion}`);
      if (audioAssistance && !hearingMode) {
        speak(t.additionalHelpPrompt);
      }
    } catch (err) {
      console.error("Additional help transition error:", err);
      const errMsg = formatApiError(err, {
        networkError: t.networkError,
        serverError: t.serverError,
        fallback: t.error
      });
      setError(errMsg);
      setLastFailedAction(() => () => handleNeedMoreHelp());
      announce(errMsg);
    } finally {
      setConfirming(false);
    }
  }

  function openExistingRequest(reqItem) {
    if (!reqItem) return;
    hasNavigatedRef.current = true;
    autoListenStageRef.current = "";
    stopSpeaking();
    setError("");
    setClarificationOpen(false);
    setClarificationNote("");
    setMessageId(reqItem.id);
    setSubmittedMessage(reqItem.message);
    setStatus(reqItem.status);
    setDeliveryConfirmed(true);
    prevPollStatusRef.current = reqItem.status;
    const matchingResps = sessionResponses.filter((r) => r.messageId === reqItem.id);
    const latest = matchingResps[matchingResps.length - 1] || null;
    setResponse(latest);
    if (latest) {
      lastShownResponseIdRef.current = latest.id;
    }
    setScreen("waiting");
  }

  function startNewRequest(options = {}) {
    hasNavigatedRef.current = true;
    autoListenStageRef.current = "";
    autoRestartCountRef.current = 0;
    prevPollStatusRef.current = "";
    stopListening();
    stopSpeaking();
    setRequest("");
    setCustom("");
    setPendingMessage("");
    setPendingCategory("custom");
    setPendingKey("");
    setPendingParentRequestId("");
    setFollowUpParentRequest(null);
    setClarificationOpen(false);
    setClarificationNote("");
    setSubmittedMessage("");
    setResponse(null);
    setHandledResponseId("");
    setStatus("");
    setError("");
    setLastFailedAction(null);
    setVoiceFeedback("");
    setLastTranscript("");
    setDeliveryConfirmed(false);
    setMessageId("");
    setHomeView(options.homeView || "hub");
    setScreen("home");
    const homeAnnounce = options.speakPrompt ? t.voiceAskHowToHelp : t.welcome;
    announce(homeAnnounce);
    if (options.speakPrompt && audioAssistance && !hearingMode) {
      speak(t.voiceAskHowToHelp);
    }
  }

  const shortcutHandlersRef = useRef({});
  shortcutHandlersRef.current = {
    speakContextualPrompt,
    activateMicrophoneFlow,
    readAllCategoriesAloud,
    toggleVoiceListening: (listenOptions = {}) => {
      if (speechMode) {
        announce(t.speechActive);
        return;
      }
      if (listening || listeningCommand || recognitionRef.current) {
        if (listenOptions.isAutoStart) {
          return;
        }
        stopListening();
        return;
      }
      const nextOptions =
        micGestureRequired || listenOptions.isAutoStart
          ? { ...listenOptions, skipCue: true }
          : listenOptions;
      if (!onboardingCompleted && screen === "home") {
        startOnboardingVoice(nextOptions);
      } else {
        handleVoiceCommand(nextOptions);
      }
    },
    repeatCurrentContext: () => {
      if (screen === "confirm" && pendingMessage) {
        const msg = t.heardConfirmFormat.replace("{message}", pendingMessage);
        announce(msg);
        if (!hearingMode) speak(msg);
        return;
      }
      if (screen === "waiting" && response) {
        announce(response.message);
        if (!hearingMode) speak(response.message, response.language || language);
        return;
      }
      readAllCategoriesAloud();
    },
    triggerEmergency: () => {
      reviewSelectedMessage(t.emergency, "emergency");
    }
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      const key = String(event.key || "").toLowerCase();

      if (key === "a") {
        event.preventDefault();
        shortcutHandlersRef.current.speakContextualPrompt?.();
      } else if (key === "m") {
        event.preventDefault();
        shortcutHandlersRef.current.activateMicrophoneFlow?.();
      } else if (key === "l") {
        event.preventDefault();
        shortcutHandlersRef.current.toggleVoiceListening?.();
      } else if (key === "r") {
        event.preventDefault();
        shortcutHandlersRef.current.repeatCurrentContext?.();
      } else if (key === "e") {
        event.preventDefault();
        shortcutHandlersRef.current.triggerEmergency?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Intelligent mic activation only with explicit consent AFTER onboarding is completed
  useEffect(() => {
    const isOnboardingVoiceReady = false;

    const effectiveMicConsent =
      micConsentGiven ||
      Boolean(
        micPermissionState === "granted" &&
          (isOnboardingVoiceReady || (onboardingCompleted && voiceControls))
      );

    const greetingReady = screen !== "home" || startupGreetingSettled;

    const stageKey =
      !onboardingCompleted && screen === "home"
        ? "onboarding-home"
        : screen === "confirm"
          ? `confirm-${pendingKey || pendingMessage}`
          : screen === "waiting" && response
            ? `response-${response.id}`
            : screen === "waiting" && motorMode
              ? `waiting-${messageId || "active"}`
              : screen === "complete" && motorMode
                ? "complete-ready"
                : screen === "home"
                  ? "home-ready"
                  : "";

    const canAutoListen =
      (isOnboardingVoiceReady ||
        (onboardingCompleted &&
          voiceControls &&
          (audioAssistance || motorMode) &&
          (audioAssistance ? !hearingMode || motorMode : motorMode))) &&
      effectiveMicConsent &&
      micPermissionState === "granted" &&
      !speechMode &&
      speechRecognitionSupported &&
      greetingReady &&
      !micGestureRequired &&
      !processingVoice &&
      !isSpeaking &&
      !listening &&
      !listeningCommand &&
      !submitting &&
      !confirming;

    console.info("[SwarSetu Voice] Auto-listen check:", {
      canAutoListen,
      isOnboardingVoiceReady,
      stageKey,
      prevStage: autoListenStageRef.current,
      voiceRestartNonce,
      onboardingCompleted,
      voiceControls,
      audioAssistance,
      motorMode,
      micConsentGiven,
      effectiveMicConsent,
      micPermissionState,
      speechMode,
      hearingMode,
      speechRecognitionSupported,
      greetingReady,
      audioBlocked,
      micGestureRequired,
      isSpeaking,
      processingVoice,
      listening,
      listeningCommand
    });

    if (!canAutoListen || !stageKey || autoListenStageRef.current === stageKey) {
      return undefined;
    }

    const timer = setTimeout(() => {
      console.info("[SwarSetu Voice] Auto-listen timer fired for stage:", stageKey);
      autoListenStageRef.current = stageKey;
      shortcutHandlersRef.current.toggleVoiceListening?.({
        isAutoStart: true,
        skipCue: true
      });
    }, 180);

    return () => clearTimeout(timer);
  }, [
    audioAssistance,
    audioBlocked,
    confirming,
    hearingMode,
    isSpeaking,
    languageSelected,
    listening,
    listeningCommand,
    messageId,
    micConsentGiven,
    micGestureRequired,
    micPermissionState,
    motorMode,
    onboardingCompleted,
    pendingKey,
    pendingMessage,
    processingVoice,
    response,
    screen,
    speechMode,
    speechRecognitionSupported,
    startupGreetingSettled,
    submitting,
    voiceControls,
    voiceRestartNonce
  ]);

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

  const lifecycleSteps = [
    { key: "submitted", label: t.statusSubmitted },
    { key: "received", label: t.statusReceived },
    { key: "in_progress", label: t.statusInProgress },
    { key: "staff_responded", label: t.statusStaffResponded },
    {
      key: status === "further_assistance" ? "further_assistance" : "completed",
      label:
        status === "further_assistance"
          ? t.statusFurtherAssistance
          : t.statusCompleted
    }
  ];

  const activeStepIndex =
    status === "completed" || status === "further_assistance"
      ? 4
      : status === "staff_responded" || status === "repeat_requested" || Boolean(response)
        ? 3
        : status === "in_progress"
          ? 2
          : status === "received"
            ? 1
            : 0;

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
              id="patient-language-select"
              name="patientLanguage"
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

          <button
            type="button"
            className="staff-login-link"
            onClick={onStaffLoginClick}
          >
            <ShieldCheck size={18} aria-hidden="true" />
            <span>{t.staffLoginButton}</span>
          </button>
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
                stopListening();
                stopSpeaking();
                attemptedGreetingRef.current = false;
                autoListenStageRef.current = "";
                setStartupGreetingSettled(false);
                setShowA11yPanel(false);
                setScreen("home");
              }}
            />
          </div>
        )}

        {audioBlocked && !hearingMode && (
          <section
            className="audio-unlock-banner"
            role="region"
            aria-label={t.enableAudioButton}
            aria-live="assertive"
          >
            <p>{t.audioBlockedNotice}</p>
            <button
              type="button"
              className="listen-button"
              onClick={speakContextualPrompt}
            >
              <Volume2 size={19} aria-hidden="true" /> {t.enableAudioButton}
            </button>
          </section>
        )}

        {micGestureRequired && !speechMode && !hearingMode && (
          <section
            className="audio-unlock-banner"
            role="region"
            aria-label={t.startListeningButton}
            aria-live="polite"
          >
            <p>{t.micGestureRequiredNotice}</p>
            <button
              type="button"
              className="voice-button"
              data-skip-audio-unlock="true"
              onClick={() =>
                shortcutHandlersRef.current.toggleVoiceListening?.({
                  skipCue: true
                })
              }
            >
              <Mic size={19} aria-hidden="true" /> {t.startListeningButton}
            </button>
          </section>
        )}

        {(speechMode || hearingMode || voiceControls || motorMode || audioAssistance || caregiverMode) && (
          <div className="visual-alert-banner" role="status" aria-live="polite">
            {audioAssistance && hearingMode && speechMode && motorMode && (
              <p>{t.allModesActiveNote}</p>
            )}
            {audioAssistance && hearingMode && !(speechMode && motorMode) && (
              <p>{t.deafBlindSupportNote}</p>
            )}
            {audioAssistance && !hearingMode && !voiceControls && (
              <p>{translate(language, "accessibility", "audioAssistance")}</p>
            )}
            {speechMode && <p>{t.speechActive}</p>}
            {hearingMode && <p>{t.hearingActive}</p>}
            {motorMode && <p>{t.motorActive}</p>}
            {caregiverMode && <p>{t.caregiverActive}</p>}
            {voiceControls && !speechMode && <p>{t.voiceControlsActive}</p>}
          </div>
        )}

        {(hearingMode || (audioAssistance && speechMode)) && lastSpokenCaption && (
          <div className="caption-banner" role="status" aria-live="polite">
            <strong>{t.captionLabel}:</strong> <span>{lastSpokenCaption}</span>
          </div>
        )}

        {!isOnline && (
          <div className="inline-error-box" role="alert">
            <p>{t.networkError}</p>
          </div>
        )}

        <section className="shortcuts-bar" aria-label={t.shortcutsHeading}>
          <p className="shortcuts-summary">{t.shortcutsSummary}</p>
        </section>

        {((!onboardingCompleted && languageSelected && !hearingMode) ||
          (onboardingCompleted && voiceControls && (!hearingMode || motorMode))) &&
          !speechMode &&
          (screen === "home" ||
            screen === "confirm" ||
            screen === "waiting" ||
            screen === "complete") && (
            <section
              className={`voice-command-bar ${listeningCommand ? "is-listening" : ""}`}
              aria-label={t.voiceControlsActive}
            >
              <div className="voice-status-header">
                <span className="voice-status-label">{t.handsFreeStatusLabel}:</span>
                <span
                  role="status"
                  aria-live="polite"
                  className={`voice-status-pill ${
                    listening || listeningCommand
                      ? "listening"
                      : processingVoice || submitting || confirming
                        ? "processing"
                        : isSpeaking && !hearingMode
                          ? "speaking"
                          : !speechRecognitionSupported ||
                              micPermissionState === "denied" ||
                              micPermissionState === "unavailable"
                            ? "unavailable"
                            : "ready"
                  }`}
                >
                  {listening || listeningCommand
                    ? t.micStateListening
                    : processingVoice || submitting || confirming
                      ? t.micStateProcessing
                      : isSpeaking && !hearingMode
                        ? t.micStateSpeaking
                        : !speechRecognitionSupported ||
                            micPermissionState === "denied" ||
                            micPermissionState === "unavailable"
                          ? t.micStateUnavailable
                          : t.micStateReady}
                </span>
              </div>

              {speechRecognitionSupported ? (
                <>
                  {micPermissionState !== "granted" && (
                    <div className="mic-permission-box" role="status">
                      <p>
                        {micPermissionState === "denied"
                          ? t.micDeniedExplanation
                          : micPermissionState === "unavailable"
                            ? t.micUnavailableExplanation
                            : motorMode
                              ? t.motorMicPermissionReason
                              : t.micPromptExplanation}
                      </p>
                      {micPermissionState !== "unavailable" && (
                        <button
                          type="button"
                          className="listen-button"
                          data-skip-audio-unlock="true"
                          onClick={activateMicrophoneFlow}
                        >
                          <Mic size={18} aria-hidden="true" />{" "}
                          {translate(language, "accessibility", "enableMicButton")}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="voice-command-row">
                    <button
                      type="button"
                      className="voice-button"
                      data-skip-audio-unlock="true"
                      onClick={() => {
                        shortcutHandlersRef.current.toggleVoiceListening?.(
                          micGestureRequired ? { skipCue: true } : {}
                        );
                      }}
                    >
                      {listeningCommand ? (
                        <MicOff size={20} aria-hidden="true" />
                      ) : (
                        <Mic size={20} aria-hidden="true" />
                      )}
                      <span>
                        {listeningCommand ? t.stopListeningButton : t.voiceCommandButton}
                      </span>
                    </button>

                    {voiceFeedback && (
                      <p role="status" className="voice-feedback">
                        {voiceFeedback}
                      </p>
                    )}
                  </div>
                  {lastTranscript && (
                    <div className="voice-transcript-preview" role="status" aria-live="polite">
                      <strong>{t.transcriptPreviewLabel}:</strong> <span>"{lastTranscript}"</span>
                    </div>
                  )}
                  {onboardingCompleted && (
                  <div className="voice-quick-actions" aria-label={t.voiceQuickActionsLabel}>
                    <button
                      type="button"
                      className="voice-chip-btn"
                      onClick={() => setShowA11yPanel(true)}
                    >
                      {t.openAccessibilityButton}
                    </button>
                    <button
                      type="button"
                      className="voice-chip-btn"
                      onClick={() => {
                        const latestReq = sessionRequests[0];
                        const activeStatus = status || latestReq?.status;
                        const msg = activeStatus
                          ? `${t.trackingHeading}: ${t[getStatusTranslationKey(activeStatus)]}`
                          : t.voiceCommandNoStatus;
                        setVoiceFeedback(msg);
                        announce(msg);
                        if (audioAssistance && !hearingMode) speak(msg);
                      }}
                    >
                      {t.readStatusButton}
                    </button>
                    <button
                      type="button"
                      className="voice-chip-btn"
                      onClick={() => {
                        const latestResp = response || sessionResponses[sessionResponses.length - 1];
                        if (!latestResp?.message) {
                          setVoiceFeedback(t.voiceCommandNoResponse);
                          announce(t.voiceCommandNoResponse);
                          if (audioAssistance && !hearingMode) speak(t.voiceCommandNoResponse);
                        } else {
                          const msg = `${t.response}: ${latestResp.message}`;
                          setVoiceFeedback(msg);
                          announce(msg);
                          if (audioAssistance && !hearingMode) {
                            speak(latestResp.message, { lang: latestResp.language || language });
                          }
                        }
                      }}
                    >
                      {t.readResponseButton}
                    </button>
                  </div>
                  )}
                  <p className="voice-command-hint">{t.voiceCommandHint}</p>
                </>
              ) : (
                <p role="status" className="voice-command-hint">
                  {t.micUnavailableExplanation}
                </p>
              )}
            </section>
          )}

        {speechError && (
          <p className="a11y-inline-status" role="alert" aria-live="assertive">
            {speechError}
          </p>
        )}

        {screen === "home" && !onboardingCompleted && !languageSelected && (
          <section
            className="onboarding-card language-first-card"
            aria-labelledby="language-first-heading"
          >
            <div className="welcome-icon">
              <Languages size={37} aria-hidden="true" />
            </div>

            <h2 id="language-first-heading" ref={onboardingHeadingRef} tabIndex={-1}>
              {UI_TRANSLATIONS.en.patient.languageFirstQuestion}
            </h2>
            <p className="onboarding-question">
              {UI_TRANSLATIONS.hi.patient.languageFirstQuestion} ·{" "}
              {UI_TRANSLATIONS.kn.patient.languageFirstQuestion}
            </p>
            <p className="onboarding-hint">{t.languageFirstHint}</p>

            <div className="language-choice-grid" role="group" aria-label={t.languageFirstQuestion}>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  className={`language-choice-card ${language === lang.code ? "selected" : ""}`}
                  data-skip-audio-unlock="true"
                  onClick={() => handleSelectOnboardingLanguage(lang.code)}
                >
                  <strong className="language-native-label">{lang.nativeName}</strong>
                  <span className="language-english-label">{lang.name}</span>
                </button>
              ))}
            </div>

            <div className="language-voice-box" aria-label={t.selectLanguageByVoice}>
              <div className="voice-status-header">
                <span className="voice-status-label">{t.micPermissionStatusPrefix}:</span>
                <span
                  role="status"
                  aria-live="polite"
                  className={`voice-status-pill ${
                    listeningCommand
                      ? "listening"
                      : isSpeaking && !hearingMode
                        ? "speaking"
                        : !speechRecognitionSupported ||
                            micPermissionState === "denied" ||
                            micPermissionState === "unavailable"
                          ? "unavailable"
                          : "ready"
                  }`}
                >
                  {listeningCommand
                    ? t.micStateListening
                    : !speechRecognitionSupported || micPermissionState === "unavailable"
                      ? t.micStatusUnavailableState
                      : micPermissionState === "denied"
                        ? t.micStatusDeniedState
                        : micPermissionState === "granted"
                          ? t.micStatusGrantedState
                          : t.micStatusNeedPermission}
                </span>
              </div>

              <div className="onboarding-audio-actions">
                {!hearingMode && speechSupported && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={() => speak(t.languageFirstVoicePrompt)}
                  >
                    <Volume2 size={18} aria-hidden="true" />{" "}
                    {isSpeaking ? t.replayAudioButton : t.speak}
                  </button>
                )}

                {isSpeaking && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={stopSpeaking}
                  >
                    {t.stopSpeaking}
                  </button>
                )}

                {speechRecognitionSupported && !speechMode && (
                  <>
                    {listeningCommand ? (
                      <button
                        type="button"
                        className="voice-button"
                        data-skip-audio-unlock="true"
                        onClick={stopListening}
                      >
                        <MicOff size={18} aria-hidden="true" />{" "}
                        <span>{t.stopListeningButton}</span>
                      </button>
                    ) : micPermissionState !== "denied" && micPermissionState !== "unavailable" ? (
                      <button
                        type="button"
                        className="voice-button"
                        data-skip-audio-unlock="true"
                        onClick={() => {
                          if (micPermissionState === "granted") {
                            startOnboardingVoice({ skipCue: true });
                          } else {
                            activateMicrophoneFlow();
                          }
                        }}
                      >
                        <Mic size={18} aria-hidden="true" />{" "}
                        <span>
                          {micPermissionState === "granted"
                            ? t.selectLanguageByVoice
                            : t.grantMicForLanguage}
                        </span>
                      </button>
                    ) : null}

                    {!listeningCommand &&
                      (voiceFeedback || lastTranscript || speechError || error) &&
                      micPermissionState !== "denied" &&
                      micPermissionState !== "unavailable" && (
                        <button
                          type="button"
                          className="listen-button"
                          data-skip-audio-unlock="true"
                          onClick={() => {
                            if (micPermissionState === "granted") {
                              startOnboardingVoice({ skipCue: true });
                            } else {
                              activateMicrophoneFlow();
                            }
                          }}
                        >
                          <RotateCcw size={17} aria-hidden="true" /> {t.retryVoiceLanguage}
                        </button>
                      )}
                  </>
                )}
              </div>

              {speechRecognitionSupported && !speechMode && (
                <p className="voice-command-hint">{t.voiceLanguageHint}</p>
              )}

              {!speechRecognitionSupported && (
                <p role="status" className="a11y-inline-note">
                  {t.voiceUnsupported}
                </p>
              )}

              {(!speechSupported || !voiceAvailableForLanguage) && (
                <p role="status" className="a11y-inline-note">
                  {!speechSupported
                    ? translate(language, "accessibility", "speechUnavailable")
                    : translate(language, "accessibility", "voiceUnavailableForLang")}
                </p>
              )}

              {voiceFeedback && (
                <p role="status" className="voice-feedback">
                  {voiceFeedback}
                </p>
              )}

              {lastTranscript && (
                <div className="voice-transcript-preview" role="status" aria-live="polite">
                  <strong>{t.transcriptPreviewLabel}:</strong> <span>"{lastTranscript}"</span>
                </div>
              )}

              {error && (
                <p role="alert" className="a11y-inline-status">
                  {error}
                </p>
              )}
            </div>
          </section>
        )}

        {screen === "home" && !onboardingCompleted && languageSelected && onboardingStep !== "confirm" && (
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

            <p className="onboarding-question">{t.onboardingNeedsQuestion}</p>
            <p className="onboarding-hint">{t.welcomeShortIntro}</p>

            <div className="language-voice-box" aria-label={t.speakYourChoice}>
              <div className="voice-status-header">
                <span className="voice-status-label">{t.micPermissionStatusPrefix}:</span>
                <span
                  role="status"
                  aria-live="polite"
                  className={`voice-status-pill ${
                    listeningCommand
                      ? "listening"
                      : isSpeaking && !hearingMode
                        ? "speaking"
                        : !speechRecognitionSupported ||
                            micPermissionState === "denied" ||
                            micPermissionState === "unavailable"
                          ? "unavailable"
                          : "ready"
                  }`}
                >
                  {listeningCommand
                    ? t.micStateListening
                    : !speechRecognitionSupported || micPermissionState === "unavailable"
                      ? t.micStatusUnavailableState
                      : micPermissionState === "denied"
                        ? t.micStatusDeniedState
                        : micPermissionState === "granted"
                          ? t.micStatusGrantedState
                          : t.micStatusNeedPermission}
                </span>
              </div>

              <div className="onboarding-audio-actions">
                {!hearingMode && speechSupported && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={() => speak(onboardingNeedsSpeechText)}
                  >
                    <RotateCcw size={18} aria-hidden="true" /> {t.readOptionsAgain}
                  </button>
                )}

                {isSpeaking && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={stopSpeaking}
                  >
                    {t.stopSpeaking}
                  </button>
                )}

                {speechRecognitionSupported && !speechMode && (
                  <>
                    {listeningCommand ? (
                      <button
                        type="button"
                        className="voice-button"
                        data-skip-audio-unlock="true"
                        onClick={stopListening}
                      >
                        <MicOff size={19} aria-hidden="true" />{" "}
                        <span>{t.stopListeningButton}</span>
                      </button>
                    ) : micPermissionState !== "denied" && micPermissionState !== "unavailable" ? (
                      <button
                        type="button"
                        className="voice-button"
                        data-skip-audio-unlock="true"
                        onClick={() => {
                          if (micPermissionState === "granted") {
                            startOnboardingVoice();
                          } else {
                            activateMicrophoneFlow();
                          }
                        }}
                      >
                        <Mic size={19} aria-hidden="true" />{" "}
                        <span>{t.speakYourChoice}</span>
                      </button>
                    ) : null}

                    {!listeningCommand &&
                      (voiceFeedback || lastTranscript || speechError || error) &&
                      micPermissionState !== "denied" &&
                      micPermissionState !== "unavailable" && (
                        <button
                          type="button"
                          className="listen-button"
                          data-skip-audio-unlock="true"
                          onClick={() => {
                            if (micPermissionState === "granted") {
                              startOnboardingVoice();
                            } else {
                              activateMicrophoneFlow();
                            }
                          }}
                        >
                          <RotateCcw size={17} aria-hidden="true" /> {t.retryVoiceLanguage}
                        </button>
                      )}
                  </>
                )}

                <button
                  type="button"
                  className="listen-button"
                  data-skip-audio-unlock="true"
                  onClick={() => {
                    stopListening();
                    stopSpeaking();
                    clearAudioBlocked();
                    attemptedGreetingRef.current = false;
                    autoListenStageRef.current = "";
                    setStartupGreetingSettled(false);
                    replayOnboarding();
                  }}
                >
                  <Languages size={18} aria-hidden="true" /> {t.changeLanguageButton}
                </button>
              </div>

              {speechRecognitionSupported && !speechMode && (
                <p className="voice-command-hint">{t.onboardingVoiceHint}</p>
              )}

              {!speechRecognitionSupported && (
                <p role="status" className="a11y-inline-note">
                  {t.voiceUnsupported}
                </p>
              )}

              {(!speechSupported || !voiceAvailableForLanguage) && (
                <p role="status" className="a11y-inline-note">
                  {!speechSupported
                    ? translate(language, "accessibility", "speechUnavailable")
                    : translate(language, "accessibility", "voiceUnavailableForLang")}
                </p>
              )}

              {voiceFeedback && (
                <p role="status" className="voice-feedback">
                  {voiceFeedback}
                </p>
              )}

              {lastTranscript && (
                <div className="voice-transcript-preview" role="status" aria-live="polite">
                  <strong>{t.transcriptPreviewLabel}:</strong> <span>"{lastTranscript}"</span>
                </div>
              )}

              {error && (
                <p role="alert" className="a11y-inline-status">
                  {error}
                </p>
              )}
            </div>

            <div className="onboarding-options-grid" role="group" aria-label={t.onboardingNeedsQuestion}>
              <label className={`onboarding-option-card ${audioAssistance ? "active" : ""}`}>
                <input
                  id="onboarding-vision"
                  name="onboardingVision"
                  type="checkbox"
                  checked={audioAssistance}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAudioAssistance(checked);
                    if (checked && speechRecognitionSupported && !speechMode) {
                      setVoiceControls(true);
                    } else if (!checked && !motorMode) {
                      setVoiceControls(false);
                      stopListening();
                    }
                  }}
                />
                <span className="onboarding-option-icon vision" aria-hidden="true">
                  <Eye size={22} />
                </span>
                <div>
                  <strong>{t.optVoiceTitle}</strong>
                  <span>{t.optVoiceDesc}</span>
                </div>
              </label>

              <label
                className={`onboarding-option-card ${hearingMode ? "active" : ""}`}
                data-skip-audio-unlock="true"
              >
                <input
                  id="onboarding-hearing"
                  name="onboardingHearing"
                  type="checkbox"
                  data-skip-audio-unlock="true"
                  checked={hearingMode}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setHearingMode(checked);
                    if (checked) stopSpeaking();
                  }}
                />
                <span className="onboarding-option-icon hearing" aria-hidden="true">
                  <Ear size={22} />
                </span>
                <div>
                  <strong>{t.optVisualTitle}</strong>
                  <span>{t.optVisualDesc}</span>
                </div>
              </label>

              <label className={`onboarding-option-card ${speechMode ? "active" : ""}`}>
                <input
                  id="onboarding-speech"
                  name="onboardingSpeech"
                  type="checkbox"
                  checked={speechMode}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSpeechMode(checked);
                    if (checked) {
                      setVoiceControls(false);
                      stopListening();
                    }
                  }}
                />
                <span className="onboarding-option-icon speech" aria-hidden="true">
                  <MessageSquare size={22} />
                </span>
                <div>
                  <strong>{t.optNonSpeakingTitle}</strong>
                  <span>{t.optNonSpeakingDesc}</span>
                </div>
              </label>

              <label className={`onboarding-option-card ${motorMode ? "active" : ""}`}>
                <input
                  id="onboarding-motor"
                  name="onboardingMotor"
                  type="checkbox"
                  checked={motorMode}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setMotorMode(checked);
                    if (!checked && !audioAssistance) {
                      setVoiceControls(false);
                      stopListening();
                    }
                  }}
                />
                <span className="onboarding-option-icon motor" aria-hidden="true">
                  <Hand size={22} />
                </span>
                <div>
                  <strong>{t.optMotorTitle}</strong>
                  <span>{t.optMotorDesc}</span>
                </div>
              </label>

              <label className={`onboarding-option-card ${multipleNeeds ? "active" : ""}`}>
                <input
                  id="onboarding-multiple"
                  name="onboardingMultiple"
                  type="checkbox"
                  checked={multipleNeeds}
                  onChange={(e) => {
                    setMultipleNeeds(e.target.checked);
                    announce(t.optMultipleTitle);
                  }}
                />
                <span className="onboarding-option-icon vision" aria-hidden="true">
                  <Accessibility size={22} />
                </span>
                <div>
                  <strong>{t.optMultipleTitle}</strong>
                  <span>{t.optMultipleDesc}</span>
                </div>
              </label>

              <label className={`onboarding-option-card ${caregiverMode ? "active" : ""}`}>
                <input
                  id="onboarding-caregiver"
                  name="onboardingCaregiver"
                  type="checkbox"
                  checked={caregiverMode}
                  onChange={(e) => {
                    setCaregiverMode(e.target.checked);
                    announce(t.optCaregiverTitle);
                  }}
                />
                <span className="onboarding-option-icon speech" aria-hidden="true">
                  <ShieldCheck size={22} />
                </span>
                <div>
                  <strong>{t.optCaregiverTitle}</strong>
                  <span>{t.optCaregiverDesc}</span>
                </div>
              </label>

              <label
                className={`onboarding-option-card ${preferNotToSpecify ? "active" : ""}`}
                data-skip-audio-unlock="true"
              >
                <input
                  id="onboarding-prefer-not"
                  name="onboardingPreferNot"
                  type="checkbox"
                  data-skip-audio-unlock="true"
                  checked={preferNotToSpecify}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPreferNotToSpecify(checked);
                    if (checked) {
                      stopSpeaking();
                      stopListening();
                    }
                  }}
                />
                <span className="onboarding-option-icon motor" aria-hidden="true">
                  <CheckCircle2 size={22} />
                </span>
                <div>
                  <strong>{t.optPreferNotTitle}</strong>
                  <span>{t.optPreferNotDesc}</span>
                </div>
              </label>
            </div>

            <div className="selected-needs-summary" role="status" aria-live="polite">
              <strong>{t.recognizedChoicesLabel}:</strong>
              <ul>
                {selectedNeedsList.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </div>

            <div className="onboarding-choices">
              <button
                type="button"
                className="onboarding-choice primary"
                onClick={goToOnboardingConfirm}
              >
                {t.continueSetup}
              </button>
            </div>
          </section>
        )}

        {screen === "home" && !onboardingCompleted && languageSelected && onboardingStep === "confirm" && (
          <section
            className="onboarding-card onboarding-confirm-card"
            aria-labelledby="onboarding-confirm-heading"
          >
            <div className="welcome-icon">
              <CheckCircle2 size={37} aria-hidden="true" />
            </div>

            <h2 id="onboarding-confirm-heading" ref={onboardingHeadingRef} tabIndex={-1}>
              {t.onboardingConfirmTitle}
            </h2>

            <p className="onboarding-hint">{t.onboardingConfirmHint}</p>

            <div className="selected-needs-summary confirm-list" role="region" aria-label={t.recognizedChoicesLabel}>
              <strong>{t.recognizedChoicesLabel}:</strong>
              <ul>
                {selectedNeedsList.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </div>

            <div className="onboarding-audio-actions">
              {!hearingMode && speechSupported && (
                <button
                  type="button"
                  className="listen-button"
                  onClick={() => speak(onboardingConfirmSpeechText)}
                >
                  <Volume2 size={18} aria-hidden="true" /> {t.readOptionsAgain}
                </button>
              )}

              {isSpeaking && (
                <button
                  type="button"
                  className="listen-button"
                  onClick={stopSpeaking}
                >
                  {t.stopSpeaking}
                </button>
              )}

              {speechRecognitionSupported && !speechMode && (
                <>
                  {listeningCommand ? (
                    <button
                      type="button"
                      className="voice-button"
                      data-skip-audio-unlock="true"
                      onClick={stopListening}
                    >
                      <MicOff size={18} aria-hidden="true" />{" "}
                      <span>{t.stopListeningButton}</span>
                    </button>
                  ) : micPermissionState !== "denied" && micPermissionState !== "unavailable" ? (
                    <button
                      type="button"
                      className="voice-button"
                      data-skip-audio-unlock="true"
                      onClick={() => {
                        if (micPermissionState === "granted") {
                          startOnboardingVoice();
                        } else {
                          activateMicrophoneFlow();
                        }
                      }}
                    >
                      <Mic size={18} aria-hidden="true" />{" "}
                      <span>{t.speakYourChoice}</span>
                    </button>
                  ) : null}
                </>
              )}
            </div>

            {voiceFeedback && (
              <p role="status" className="voice-feedback">
                {voiceFeedback}
              </p>
            )}

            {lastTranscript && (
              <div className="voice-transcript-preview" role="status" aria-live="polite">
                <strong>{t.transcriptPreviewLabel}:</strong> <span>"{lastTranscript}"</span>
              </div>
            )}

            <div className="onboarding-choices">
              <button
                type="button"
                className="onboarding-choice primary"
                onClick={() => finishOnboarding("continue", "hub")}
              >
                <Send size={18} aria-hidden="true" /> {t.continueSetup}
              </button>

              <button
                type="button"
                className="onboarding-choice"
                onClick={editOnboardingChoices}
              >
                <ArrowLeft size={18} aria-hidden="true" /> {t.editChoicesButton}
              </button>
            </div>
          </section>
        )}

        {screen === "home" && onboardingCompleted && homeView === "hub" && (
          <>
            <section className="welcome">
              <div className="welcome-icon">
                <Accessibility size={37} aria-hidden="true" />
              </div>

              <h2 ref={homeHeadingRef} tabIndex={-1}>
                {t.welcome}
              </h2>
            </section>

            <section className="home-primary-grid" aria-label={t.welcome}>
              <button
                type="button"
                className="home-primary-card ask-card"
                onClick={() => {
                  setHomeView("ask");
                  announce(t.askWhatHelpQuestion);
                  if (audioAssistance && !hearingMode) speak(t.askWhatHelpQuestion);
                }}
              >
                <span className="home-primary-icon ask" aria-hidden="true">
                  <MessageCircle size={32} />
                </span>
                <strong>{t.homeAskForHelpTitle}</strong>
                <span>{t.homeAskForHelpDesc}</span>
              </button>

              <button
                type="button"
                className="home-primary-card requests-card"
                onClick={() => setHomeView("requests")}
              >
                <span className="home-primary-icon requests" aria-hidden="true">
                  <CheckCircle2 size={32} />
                </span>
                <strong>
                  {t.homeMyRequestsTitle}
                  {sessionRequests.length > 0 ? ` (${sessionRequests.length})` : ""}
                </strong>
                <span>{t.homeMyRequestsDesc}</span>
              </button>

              <button
                type="button"
                className="home-primary-card emergency-card"
                onClick={() => reviewSelectedMessage(t.emergency, "emergency")}
                disabled={submitting}
              >
                <span className="home-primary-icon emergency" aria-hidden="true">
                  <AlertTriangle size={32} />
                </span>
                <strong>{t.homeEmergencyTitle}</strong>
                <span>{t.homeEmergencyDesc}</span>
              </button>
            </section>

            <section className="home-secondary-section" aria-label={t.secondarySettingsLabel}>
              <h3>{t.secondarySettingsLabel}</h3>
              <div className="home-secondary-actions">
                <button
                  type="button"
                  className="listen-button"
                  onClick={() => setShowA11yPanel(true)}
                >
                  <Accessibility size={18} aria-hidden="true" /> {t.openAccessibilityButton}
                </button>
                <button
                  type="button"
                  className="listen-button"
                  onClick={() => setShowHistory((prev) => !prev)}
                  aria-expanded={showHistory}
                >
                  {showHistory ? t.hideHistoryButton : t.showHistoryButton}
                </button>
              </div>
              <p className="emergency-disclaimer">{t.emergencyDisclaimer}</p>

              {showHistory && sessionRequests.length > 0 && (
                <div className="session-history home-history">
                  <ul>
                    {sessionRequests.map((item) => {
                      const itemResponses = sessionResponses.filter(
                        (resp) => resp.messageId === item.id
                      );
                      return (
                        <li key={item.id} className="history-card-item">
                          <div className="history-item-top">
                            <strong>{item.message}</strong>
                            <span className="history-status-pill">
                              {t[getStatusTranslationKey(item.status)]}
                            </span>
                          </div>
                          {itemResponses.length > 0 && (
                            <div className="history-replies">
                              {itemResponses.map((resp) => (
                                <div key={resp.id} className="history-reply-row">
                                  <span>{resp.message}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          </>
        )}

        {screen === "home" && onboardingCompleted && homeView === "ask" && (
          <>
            <div className="subview-header-row">
              <button
                type="button"
                className="secondary-action-button"
                onClick={() => {
                  setFollowUpParentRequest(null);
                  setHomeView("hub");
                }}
              >
                <ArrowLeft size={18} aria-hidden="true" /> {t.backToHomeSimple}
              </button>
            </div>

            <section className="welcome">
              <div className="welcome-icon">
                <MessageCircle size={37} aria-hidden="true" />
              </div>

              <h2 ref={homeHeadingRef} tabIndex={-1}>
                {followUpParentRequest ? t.additionalHelpPrompt : t.askWhatHelpQuestion}
              </h2>
              <p>{t.choose}</p>
            </section>

            {followUpParentRequest && (
              <div className="visual-alert-banner followup-context-banner" role="region" aria-label={t.linkedToOriginalLabel}>
                <p>
                  <strong>{t.linkedToOriginalLabel}:</strong> {followUpParentRequest.message}
                </p>
                {followUpParentRequest.latestResponse && (
                  <p>{followUpParentRequest.latestResponse}</p>
                )}
              </div>
            )}

            {caregiverMode && (
              <div className="caregiver-assist-box" role="region" aria-label={t.caregiverPanelTitle}>
                <strong>{t.caregiverPanelTitle}</strong>
                <p>{t.caregiverPanelHint}</p>
                <label className="caregiver-checkbox-row">
                  <input
                    id="caregiver-assist-toggle"
                    type="checkbox"
                    checked={caregiverAssistNote}
                    onChange={(e) => setCaregiverAssistNote(e.target.checked)}
                  />
                  <span>{t.caregiverPrefixLabel}</span>
                </label>
              </div>
            )}

            <section className="request-grid" aria-label={t.askWhatHelpQuestion}>
              {REQUEST_ITEMS.filter(
                (item) => showMoreRequestOptions || CORE_ASK_IDS.includes(item.id)
              ).map((item) => {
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
                        <Icon size={36} strokeWidth={1.9} aria-hidden="true" />
                      </span>

                      <span className="request-label">{t[item.id]}</span>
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

            <div className="more-options-row">
              <button
                type="button"
                className="listen-button"
                aria-expanded={showMoreRequestOptions}
                onClick={() => setShowMoreRequestOptions((prev) => !prev)}
              >
                {t.moreOptionsToggle}
              </button>
            </div>

            <section className="custom-section">
              <h3>{t.custom}</h3>

              <textarea
                id="patient-custom-request"
                name="customRequest"
                value={custom}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  setCustom(nextValue);
                  setRequest(nextValue.trim() ? "custom" : "");
                  setError("");
                }}
                placeholder={t.placeholder}
                aria-label={t.custom}
              />

              <div className="custom-actions">
                {!speechMode && (
                  <button
                    type="button"
                    className="voice-button"
                    data-skip-audio-unlock="true"
                    onClick={() => {
                      if (listening) {
                        stopListening();
                      } else {
                        startVoiceInput();
                      }
                    }}
                    disabled={!speechRecognitionSupported}
                  >
                    {listening ? (
                      <MicOff size={20} aria-hidden="true" />
                    ) : (
                      <Mic size={20} aria-hidden="true" />
                    )}
                    {listening ? t.stopListeningButton : t.voice}
                  </button>
                )}

                {!hearingMode && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={() => speak(custom)}
                    disabled={!custom.trim()}
                  >
                    <Volume2 size={19} aria-hidden="true" /> {t.speak}
                  </button>
                )}
              </div>

              {!speechMode && !speechRecognitionSupported && (
                <p role="status" className="a11y-inline-note">
                  {t.voiceUnsupported}
                </p>
              )}
            </section>

            <button
              type="button"
              className="submit-button"
              onClick={reviewRequest}
              disabled={!getSelectedMessage() || submitting}
            >
              <Send size={21} aria-hidden="true" />
              {submitting ? t.sending : t.send}
            </button>

            {error && (
              <div className="inline-error-box" role="alert">
                <p>{error}</p>
                {lastFailedAction && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={lastFailedAction}
                  >
                    <RefreshCw size={16} aria-hidden="true" /> {t.retryButton}
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {screen === "home" && onboardingCompleted && homeView === "requests" && (
          <>
            <div className="subview-header-row">
              <button
                type="button"
                className="secondary-action-button"
                onClick={() => setHomeView("hub")}
              >
                <ArrowLeft size={18} aria-hidden="true" /> {t.backToHomeSimple}
              </button>
              <button
                type="button"
                className="listen-button"
                onClick={() => setHomeView("ask")}
              >
                {t.homeAskForHelpTitle}
              </button>
            </div>

            <section className="session-history home-history" aria-labelledby="my-requests-heading">
              <div className="history-header-row">
                <h2 id="my-requests-heading" ref={homeHeadingRef} tabIndex={-1}>
                  {t.homeMyRequestsTitle} ({sessionRequests.length})
                </h2>
              </div>

              {sessionRequests.length === 0 ? (
                <p className="empty-requests-note">{t.noRequestsYet}</p>
              ) : (
                <ul>
                  {sessionRequests.map((item) => {
                    const itemResponses = sessionResponses.filter(
                      (resp) => resp.messageId === item.id
                    );
                    const timeLabel = item.createdAt
                      ? new Date(item.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      : "";
                    return (
                      <li key={item.id} className="history-card-item">
                        <div className="history-item-top">
                          <strong>{item.message}</strong>
                          <span className="history-status-pill">
                            {t[getStatusTranslationKey(item.status)]}
                          </span>
                        </div>
                        {item.parentMessage && (
                          <small className="history-parent-link">
                            {t.linkedToOriginalLabel}: {item.parentMessage}
                          </small>
                        )}
                        {timeLabel && (
                          <small className="history-time">
                            {t.sentAtLabel}: {timeLabel}
                          </small>
                        )}
                        {itemResponses.length > 0 && (
                          <div className="history-replies">
                            {itemResponses.map((resp) => (
                              <div key={resp.id} className="history-reply-row">
                                <span>{resp.message}</span>
                                {!hearingMode && (
                                  <button
                                    type="button"
                                    className="listen-button"
                                    onClick={() =>
                                      speak(resp.message, resp.language || language)
                                    }
                                    aria-label={`${t.speak}: ${resp.message}`}
                                  >
                                    <Volume2 size={16} aria-hidden="true" /> {t.speak}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="history-item-actions">
                          <button
                            type="button"
                            className="listen-button"
                            onClick={() => openExistingRequest(item)}
                          >
                            {itemResponses.length > 0 && item.status !== "completed"
                              ? t.followUpPrompt
                              : t.trackingHeading}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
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

              {speechRecognitionSupported && !speechMode && !voiceControls && (
                <button
                  type="button"
                  className="voice-button"
                  onClick={() => {
                    if (listeningCommand) {
                      stopListening();
                    } else {
                      handleVoiceCommand(
                        micGestureRequired ? { skipCue: true } : {}
                      );
                    }
                  }}
                >
                  {listeningCommand ? (
                    <MicOff size={20} aria-hidden="true" />
                  ) : (
                    <Mic size={20} aria-hidden="true" />
                  )}
                  <span>
                    {listeningCommand ? t.stopListeningButton : t.voiceCommandButton}
                  </span>
                </button>
              )}
            </div>

            {voiceFeedback && !voiceControls && (
              <p role="status" className="voice-feedback">
                {voiceFeedback}
              </p>
            )}

            {lastTranscript && !voiceControls && (
              <div className="voice-transcript-preview" role="status" aria-live="polite">
                <strong>{t.transcriptPreviewLabel}:</strong> <span>"{lastTranscript}"</span>
              </div>
            )}

            {error && (
              <div className="inline-error-box" role="alert">
                <p>{error}</p>
                {lastFailedAction && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={lastFailedAction}
                  >
                    <RefreshCw size={16} aria-hidden="true" /> {t.retryButton}
                  </button>
                )}
              </div>
            )}

            <div className="confirm-actions">
              <button
                type="button"
                className="submit-button"
                onClick={() => submitRequest(pendingMessage, pendingCategory)}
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
                    autoListenStageRef.current = "";
                    stopSpeaking();
                    setPendingMessage("");
                    setPendingCategory("custom");
                    setPendingKey("");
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
              {t.selected}: <strong>{submittedMessage}</strong>
            </p>

            {deliveryConfirmed && (
              <p className="delivery-confirmed-badge" role="status">
                <CheckCircle2 size={16} aria-hidden="true" /> {t.deliveryConfirmedNote}
              </p>
            )}

            <div className="tracking-card" aria-label={t.trackingHeading}>
              <h3>{t.trackingHeading}: {t[getStatusTranslationKey(status)]}</h3>
              <ol className="tracking-steps">
                {lifecycleSteps.map((step, index) => (
                  <li
                    key={step.key}
                    className={`tracking-step ${
                      index <= activeStepIndex ? "done" : ""
                    }`}
                  >
                    {step.label}
                  </li>
                ))}
              </ol>
            </div>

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

              {speechRecognitionSupported && !speechMode && !voiceControls && (
                <button
                  type="button"
                  className="voice-button"
                  onClick={() => {
                    if (listeningCommand) {
                      stopListening();
                    } else {
                      handleVoiceCommand(
                        micGestureRequired ? { skipCue: true } : {}
                      );
                    }
                  }}
                >
                  {listeningCommand ? (
                    <MicOff size={20} aria-hidden="true" />
                  ) : (
                    <Mic size={20} aria-hidden="true" />
                  )}
                  <span>
                    {listeningCommand ? t.stopListeningButton : t.voiceCommandButton}
                  </span>
                </button>
              )}
            </div>

            {voiceFeedback && !voiceControls && (
              <p role="status" className="voice-feedback">
                {voiceFeedback}
              </p>
            )}

            {lastTranscript && !voiceControls && (
              <div className="voice-transcript-preview" role="status" aria-live="polite">
                <strong>{t.transcriptPreviewLabel}:</strong> <span>"{lastTranscript}"</span>
              </div>
            )}

            {error && (
              <div className="inline-error-box" role="alert">
                <p>{error}</p>
                {lastFailedAction && (
                  <button
                    type="button"
                    className="listen-button"
                    onClick={lastFailedAction}
                  >
                    <RefreshCw size={16} aria-hidden="true" /> {t.retryButton}
                  </button>
                )}
              </div>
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

                {(!speechSupported ||
                  !isVoiceAvailableFor(response.language || language)) && (
                  <p role="status" className="a11y-inline-note">
                    {!speechSupported
                      ? translate(
                          response.language || language,
                          "accessibility",
                          "speechUnavailable"
                        )
                      : translate(
                          response.language || language,
                          "accessibility",
                          "voiceUnavailableForLang"
                        )}
                  </p>
                )}

                <div className="waiting-actions">
                  <button
                    type="button"
                    className="listen-button"
                    onClick={() =>
                      speak(response.message, response.language || language)
                    }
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

                <h3>{t.followUpPrompt}</h3>

                {status === "clarification_needed" && (
                  <p className="clarification-sent-banner" role="status">
                    {t.clarificationSentNote}
                  </p>
                )}

                <div className="confirmation-actions">
                  <button
                    type="button"
                    onClick={() => submitConfirmation("understood")}
                    disabled={confirming || status === "completed"}
                  >
                    <CheckCircle2 aria-hidden="true" />{" "}
                    {confirming ? t.sending : t.optionUnderstood}
                  </button>

                  <button
                    type="button"
                    onClick={handleNeedMoreHelp}
                    disabled={confirming || status === "completed"}
                  >
                    <HelpCircle aria-hidden="true" /> {t.optionNeedMoreHelp}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setClarificationOpen((prev) => !prev);
                      if (audioAssistance && !hearingMode) {
                        speak(t.clarificationLabel);
                      }
                    }}
                    disabled={confirming || status === "completed"}
                    aria-expanded={clarificationOpen}
                  >
                    <RotateCcw aria-hidden="true" /> {t.optionDidntUnderstand}
                  </button>
                </div>

                {clarificationOpen && status !== "completed" && (
                  <div className="clarification-compose-box">
                    <label htmlFor="clarification-note-input">
                      {t.clarificationLabel}
                    </label>
                    <textarea
                      id="clarification-note-input"
                      name="clarificationNote"
                      value={clarificationNote}
                      onChange={(e) => setClarificationNote(e.target.value)}
                      placeholder={t.clarificationPlaceholder}
                      rows="3"
                      disabled={confirming}
                    />
                    <div className="clarification-compose-actions">
                      {!speechMode && speechRecognitionSupported && (
                        <button
                          type="button"
                          className="voice-button"
                          data-skip-audio-unlock="true"
                          onClick={() => {
                            if (listeningClarification) {
                              stopListening();
                            } else {
                              startClarificationVoiceInput();
                            }
                          }}
                          disabled={confirming}
                        >
                          {listeningClarification ? (
                            <MicOff size={18} aria-hidden="true" />
                          ) : (
                            <Mic size={18} aria-hidden="true" />
                          )}
                          <span>
                            {listeningClarification ? t.stopListeningButton : t.voice}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="submit-button"
                        onClick={() => submitConfirmation("clarification", clarificationNote)}
                        disabled={confirming}
                      >
                        <Send size={18} aria-hidden="true" />
                        {confirming ? t.sending : t.sendClarificationButton}
                      </button>
                      <button
                        type="button"
                        className="secondary-action-button"
                        onClick={() => {
                          setClarificationOpen(false);
                          setClarificationNote("");
                        }}
                        disabled={confirming}
                      >
                        {t.cancelAction}
                      </button>
                    </div>
                  </div>
                )}

                {status === "completed" && (
                  <button
                    type="button"
                    className="submit-button"
                    onClick={startNewRequest}
                  >
                    <Home size={20} aria-hidden="true" /> {t.back}
                  </button>
                )}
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

            {sessionRequests.length > 1 && (
              <div className="session-history">
                <h3>{t.sessionRequestsTitle}</h3>
                <ul>
                  {sessionRequests.map((item) => {
                    const itemResponses = sessionResponses.filter(
                      (resp) => resp.messageId === item.id
                    );
                    const timeLabel = item.createdAt
                      ? new Date(item.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      : "";
                    return (
                      <li key={item.id} className="history-card-item">
                        <div className="history-item-top">
                          <strong>{item.message}</strong>
                          <span className="history-status-pill">
                            {t[getStatusTranslationKey(item.status)]}
                          </span>
                        </div>
                        {timeLabel && (
                          <small className="history-time">
                            {t.sentAtLabel}: {timeLabel}
                          </small>
                        )}
                        {itemResponses.length > 0 && (
                          <div className="history-replies">
                            {itemResponses.map((resp) => (
                              <div key={resp.id} className="history-reply-row">
                                <span>{resp.message}</span>
                                {!hearingMode && (
                                  <button
                                    type="button"
                                    className="listen-button"
                                    onClick={() =>
                                      speak(resp.message, resp.language || language)
                                    }
                                    aria-label={`${t.speak}: ${resp.message}`}
                                  >
                                    <Volume2 size={16} aria-hidden="true" /> {t.speak}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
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
              {status === "further_assistance" ? t.helpRecorded : t.thankyou}
            </h2>
            {status === "completed" && (
              <p className="confirm-hint">{t.understoodConfirmedNote}</p>
            )}

            <button
              type="button"
              className="submit-button"
              onClick={() => startNewRequest({ homeView: "hub" })}
            >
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

function normalizePath(rawPath) {
  return (rawPath || "/").replace(/\/+$/, "") || "/";
}

function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? normalizePath(window.location.pathname) : "/"
  );
  const [staffUser, setStaffUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(() => {
    const current =
      typeof window !== "undefined"
        ? normalizePath(window.location.pathname)
        : "/";
    return current === "/staff" || current === "/staff/login";
  });
  const [sessionExpired, setSessionExpired] = useState(false);

  const navigate = useCallback((targetPath) => {
    const normalized = normalizePath(targetPath);
    if (typeof window !== "undefined" && normalizePath(window.location.pathname) !== normalized) {
      window.history.pushState({}, "", normalized);
    }
    setPathname(normalized);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onPopState = () => {
      setPathname(normalizePath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (pathname !== "/staff" && pathname !== "/staff/login") {
      setAuthChecking(false);
      return undefined;
    }

    const controller = new AbortController();
    setAuthChecking(true);

    fetchCurrentStaff({ signal: controller.signal })
      .then((user) => {
        setStaffUser(user);
        if (user && pathname === "/staff/login") {
          navigate("/staff");
        }
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setStaffUser(null);
        }
      })
      .finally(() => {
        setAuthChecking(false);
      });

    return () => controller.abort();
  }, [pathname, navigate]);

  async function handleLogout() {
    await logoutStaff();
    setStaffUser(null);
    setSessionExpired(false);
    navigate("/staff/login");
  }

  if (pathname === "/staff" || pathname === "/staff/login") {
    if (authChecking) {
      let savedStaffLang = "en";
      try {
        savedStaffLang = localStorage.getItem("swarsetu-staff-language") || "en";
      } catch {
        savedStaffLang = "en";
      }
      return (
        <div className="app staff-dashboard">
          <main className="login-main">
            <div className="status-panel" role="status" aria-live="polite">
              <div className="loader" aria-hidden="true" />
              <p>{translate(savedStaffLang, "staff", "verifyingSession")}</p>
            </div>
          </main>
        </div>
      );
    }

    if (!staffUser) {
      return (
        <StaffLogin
          sessionExpired={sessionExpired}
          onBackToPatient={() => {
            setSessionExpired(false);
            navigate("/");
          }}
          onLoginSuccess={(user) => {
            setStaffUser(user);
            setSessionExpired(false);
            navigate("/staff");
          }}
        />
      );
    }

    return (
      <StaffDashboard
        staffUser={staffUser}
        onLogout={handleLogout}
        onAuthExpired={() => {
          setStaffUser(null);
          setSessionExpired(true);
          navigate("/staff/login");
        }}
        onBackToPatient={() => navigate("/")}
      />
    );
  }

  return <PatientApp onStaffLoginClick={() => navigate("/staff/login")} />;
}

export default App;
