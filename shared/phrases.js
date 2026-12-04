export const PATIENT_REQUEST_PHRASES = {
  water: {
    en: "I need water",
    hi: "मुझे पानी चाहिए",
    kn: "ನನಗೆ ನೀರು ಬೇಕು"
  },
  food: {
    en: "I need food",
    hi: "मुझे खाना चाहिए",
    kn: "ನನಗೆ ಆಹಾರ ಬೇಕು"
  },
  doctor: {
    en: "I need a doctor",
    hi: "मुझे डॉक्टर चाहिए",
    kn: "ನನಗೆ ವೈದ್ಯರು ಬೇಕು"
  },
  medicine: {
    en: "I need medicine",
    hi: "मुझे दवा चाहिए",
    kn: "ನನಗೆ ಔಷಧಿ ಬೇಕು"
  },
  pain: {
    en: "I am in pain",
    hi: "मुझे दर्द हो रहा है",
    kn: "ನನಗೆ ನೋವಾಗುತ್ತಿದೆ"
  },
  bathroom: {
    en: "I need the bathroom",
    hi: "मुझे बाथरूम जाना है",
    kn: "ನನಗೆ ಬಾತ್‌ರೂಮ್‌ಗೆ ಹೋಗಬೇಕು"
  },
  blanket: {
    en: "I need a blanket",
    hi: "मुझे कंबल चाहिए",
    kn: "ನನಗೆ ಕಂಬಳಿ ಬೇಕು"
  },
  help: {
    en: "I need help",
    hi: "मुझे मदद चाहिए",
    kn: "ನನಗೆ ಸಹಾಯ ಬೇಕು"
  },
  emergency: {
    en: "Urgent assistance",
    hi: "तुरंत मदद चाहिए",
    kn: "ತುರ್ತು ಸಹಾಯ"
  }
};

export const STAFF_QUICK_REPLIES = [
  {
    id: "pleaseWait",
    text: {
      en: "Please wait.",
      hi: "कृपया थोड़ा इंतज़ार करें।",
      kn: "ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಕಾಯಿರಿ."
    }
  },
  {
    id: "doctorComing",
    text: {
      en: "The doctor is coming.",
      hi: "डॉक्टर अभी आ रहे हैं।",
      kn: "ವೈದ್ಯರು ಈಗ ಬರುತ್ತಿದ್ದಾರೆ."
    }
  },
  {
    id: "takeMedicine",
    text: {
      en: "Take your medicine.",
      hi: "कृपया अपनी दवा ले लीजिए।",
      kn: "ದಯವಿಟ್ಟು ನಿಮ್ಮ ಔಷಧಿಯನ್ನು ತೆಗೆದುಕೊಳ್ಳಿ."
    }
  },
  {
    id: "comeReception",
    text: {
      en: "Please come to the reception.",
      hi: "कृपया रिसेप्शन काउंटर पर आइए।",
      kn: "ದಯವಿಟ್ಟು ರಿಸೆಪ್ಶನ್ ಕೌಂಟರ್‌ಗೆ ಬನ್ನಿ."
    }
  },
  {
    id: "needMoreHelp",
    text: {
      en: "Do you need more help?",
      hi: "क्या आपको और मदद चाहिए?",
      kn: "ನಿಮಗೆ ಇನ್ನಷ್ಟು ಸಹಾಯ ಬೇಕೇ?"
    }
  },
  {
    id: "waterComing",
    text: {
      en: "Water is on the way.",
      hi: "पीने का पानी अभी आ रहा है।",
      kn: "ಕುಡಿಯುವ ನೀರು ಈಗ ಬರುತ್ತಿದೆ."
    }
  },
  {
    id: "staffComing",
    text: {
      en: "A nurse is coming to assist you now.",
      hi: "नर्स अभी आपकी मदद के लिए आ रही हैं।",
      kn: "ನರ್ಸ್ ಈಗ ನಿಮ್ಮ ಸಹಾಯಕ್ಕೆ ಬರುತ್ತಿದ್ದಾರೆ."
    }
  }
];

export function findKnownPatientRequestKey(message) {
  const normalized = String(message ?? "").trim();
  if (!normalized) return null;

  for (const [key, labels] of Object.entries(PATIENT_REQUEST_PHRASES)) {
    if (Object.values(labels).some((label) => label === normalized)) {
      return key;
    }
  }

  return null;
}

export function getTranslatedPatientRequest(message, targetLanguage) {
  const key = findKnownPatientRequestKey(message);
  if (!key) return null;

  const entry = PATIENT_REQUEST_PHRASES[key];
  return entry[targetLanguage] || null;
}
