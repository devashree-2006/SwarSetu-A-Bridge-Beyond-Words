
import React, { useState } from "react";
import StaffDashboard from "./StaffDashboard";
import {
  Heart, Droplets, Utensils, Stethoscope, Pill,
  HelpCircle, Volume2, Mic, MicOff,
  Languages, CheckCircle2, RotateCcw,
  MessageCircle, Accessibility, Send, Home
} from "lucide-react";

const API_URL = "http://localhost:5000/api/messages";

const translations = {
  en: {
    title: "SwarSetu", subtitle: "A Bridge Beyond Words",
    welcome: "How can we help you today?",
    choose: "Tap a picture to communicate your need",
    water: "I need water", food: "I need food",
    doctor: "I need a doctor", medicine: "I need medicine",
    help: "I need help", emergency: "Urgent assistance",
    custom: "Other request", placeholder: "Type your request here...",
    send: "Send Request", requestSent: "Your request has been sent!",
    waiting: "Waiting for a staff response...",
    response: "Response from staff", understood: "I understood",
    repeat: "Please repeat", needHelp: "I need more help",
    confirmation: "Did you understand the response?",
    back: "Back to Home", speak: "Listen",
    voice: "Speak your request", listening: "Listening...",
    selectLanguage: "Choose your language",
    thankyou: "Thank you! Your response has been recorded.",
    noResponse: "No response yet. Please wait for staff.",
    selected: "Your request",
    sending: "Sending...",
    error: "Unable to send your request. Please try again."
  },

  hi: {
    title: "स्वरसेतु", subtitle: "शब्दों से परे एक पुल",
    welcome: "आज हम आपकी कैसे मदद कर सकते हैं?",
    choose: "अपनी ज़रूरत बताने के लिए तस्वीर चुनें",
    water: "मुझे पानी चाहिए", food: "मुझे खाना चाहिए",
    doctor: "मुझे डॉक्टर चाहिए", medicine: "मुझे दवा चाहिए",
    help: "मुझे मदद चाहिए", emergency: "तत्काल सहायता",
    custom: "अन्य अनुरोध", placeholder: "अपना अनुरोध लिखें...",
    send: "अनुरोध भेजें", requestSent: "आपका अनुरोध भेज दिया गया है!",
    waiting: "कर्मचारी के जवाब की प्रतीक्षा है...",
    response: "कर्मचारी का जवाब", understood: "मैं समझ गया/गई",
    repeat: "कृपया दोबारा बताएं", needHelp: "मुझे और मदद चाहिए",
    confirmation: "क्या आपको जवाब समझ आया?",
    back: "मुख्य पृष्ठ पर वापस जाएं", speak: "सुनें",
    voice: "अपना अनुरोध बोलें", listening: "सुन रहे हैं...",
    selectLanguage: "अपनी भाषा चुनें",
    thankyou: "धन्यवाद! आपका जवाब दर्ज कर लिया गया है।",
    noResponse: "अभी कोई जवाब नहीं आया है। कृपया प्रतीक्षा करें।",
    selected: "आपका अनुरोध",
    sending: "भेजा जा रहा है...",
    error: "अनुरोध नहीं भेजा जा सका। कृपया पुनः प्रयास करें।"
  },

  kn: {
    title: "ಸ್ವರಸೇತು", subtitle: "ಮಾತುಗಳನ್ನು ಮೀರಿದ ಸೇತುವೆ",
    welcome: "ಇಂದು ನಾವು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?",
    choose: "ನಿಮ್ಮ ಅಗತ್ಯವನ್ನು ತಿಳಿಸಲು ಚಿತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
    water: "ನನಗೆ ನೀರು ಬೇಕು", food: "ನನಗೆ ಆಹಾರ ಬೇಕು",
    doctor: "ನನಗೆ ವೈದ್ಯರು ಬೇಕು", medicine: "ನನಗೆ ಔಷಧಿ ಬೇಕು",
    help: "ನನಗೆ ಸಹಾಯ ಬೇಕು", emergency: "ತುರ್ತು ಸಹಾಯ",
    custom: "ಇತರ ವಿನಂತಿ", placeholder: "ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಬರೆಯಿರಿ...",
    send: "ವಿನಂತಿ ಕಳುಹಿಸಿ", requestSent: "ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ!",
    waiting: "ಸಿಬ್ಬಂದಿಯ ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ...",
    response: "ಸಿಬ್ಬಂದಿಯ ಉತ್ತರ", understood: "ನನಗೆ ಅರ್ಥವಾಯಿತು",
    repeat: "ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ", needHelp: "ನನಗೆ ಇನ್ನಷ್ಟು ಸಹಾಯ ಬೇಕು",
    confirmation: "ನಿಮಗೆ ಉತ್ತರ ಅರ್ಥವಾಯಿತೇ?",
    back: "ಮುಖ್ಯ ಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", speak: "ಕೇಳಿ",
    voice: "ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಮಾತನಾಡಿ", listening: "ಕೇಳಲಾಗುತ್ತಿದೆ...",
    selectLanguage: "ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ",
    thankyou: "ಧನ್ಯವಾದಗಳು! ನಿಮ್ಮ ಉತ್ತರವನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ.",
    noResponse: "ಇನ್ನೂ ಉತ್ತರ ಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಕಾಯಿರಿ.",
    selected: "ನಿಮ್ಮ ವಿನಂತಿ",
    sending: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...",
    error: "ವಿನಂತಿಯನ್ನು ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."
  }
};

const requests = [
  { id: "water", icon: Droplets, color: "#dff3ff", foreground: "#0878bb" },
  { id: "food", icon: Utensils, color: "#fff0d9", foreground: "#bd751b" },
  { id: "doctor", icon: Stethoscope, color: "#e5e1ff", foreground: "#6653bb" },
  { id: "medicine", icon: Pill, color: "#e0f5e9", foreground: "#258454" },
  { id: "help", icon: HelpCircle, color: "#ffe4e8", foreground: "#d64e69" },
  { id: "emergency", icon: Heart, color: "#ffdddd", foreground: "#d33b3b" }
];

const languages = [
  { id: "en", name: "English", native: "English" },
  { id: "hi", name: "Hindi", native: "हिंदी" },
  { id: "kn", name: "Kannada", native: "ಕನ್ನಡ" }
];

function PatientApp() {
  const [language, setLanguage] = useState("en");
  const [request, setRequest] = useState("");
  const [custom, setCustom] = useState("");
  const [response, setResponse] = useState("");
  const [screen, setScreen] = useState("home");
  const [status, setStatus] = useState("");
  const [listening, setListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sessionId, setSessionId] = useState("");

  const t = translations[language];

  function speak(text) {
    if (!("speechSynthesis" in window)) {
      alert("Speech is not supported in this browser.");
      return;
    }

    if (!text) return;

    window.speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(text);
    speech.lang =
      language === "hi" ? "hi-IN" :
      language === "kn" ? "kn-IN" : "en-IN";

    speech.rate = 0.85;
    window.speechSynthesis.speak(speech);
  }

  function startVoiceInput() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser. Please type your request.");
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang =
      language === "hi" ? "hi-IN" :
      language === "kn" ? "kn-IN" : "en-IN";

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);

    recognition.onresult = (event) => {
      setCustom(event.results[0][0].transcript);
      setRequest("custom");
      setError("");
    };

    recognition.start();
  }

  function selectRequest(id) {
    setRequest(id);
    setCustom("");
    setError("");
  }

  // Send patient request to backend
  async function submitRequest() {
    const message =
      request === "custom"
        ? custom.trim()
        : request
          ? t[request]
          : "";

    if (!message) {
      alert("Please select or enter a request.");
      return;
    }

    if (submitting) return;

    setSubmitting(true);
    setError("");

    const newSessionId = "session-" + Date.now();

    try {
      const result = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          sessionId: newSessionId,
          message: message,
          language: language,
          accessibilityMode: []
        })
      });

      const data = await result.json().catch(() => ({}));

      if (!result.ok) {
        throw new Error(
          data.message || data.error || t.error
        );
      }

      setSessionId(newSessionId);
      setRequest(message);
      setResponse("");
      setStatus("pending");
      setScreen("waiting");

    } catch (err) {
      console.error("Request submission error:", err);
      setError(err.message || t.error);

    } finally {
      setSubmitting(false);
    }
  }

  function submitConfirmation(value) {
    setStatus(value);
    setScreen("complete");
  }

  function reset() {
    setRequest("");
    setCustom("");
    setResponse("");
    setStatus("");
    setError("");
    setSessionId("");
    setScreen("home");
  }

  return (
    <div className="app">

      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Heart size={25} />
          </div>

          <div>
            <h1>{t.title}</h1>
            <p>{t.subtitle}</p>
          </div>
        </div>

        <div className="language-picker">
          <Languages size={19} />

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label={t.selectLanguage}
          >
            {languages.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.native}
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="main-content">

        {screen === "home" && (
          <>
            <section className="welcome">
              <div className="welcome-icon">
                <Accessibility size={37} />
              </div>

              <h2>{t.welcome}</h2>
              <p>{t.choose}</p>
            </section>

            <section className="request-grid">
              {requests.map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.id}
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
                      <Icon size={39} strokeWidth={1.9} />
                    </span>

                    <span className="request-label">
                      {t[item.id]}
                    </span>

                    <span
                      className="card-speak"
                      onClick={(e) => {
                        e.stopPropagation();
                        speak(t[item.id]);
                      }}
                      aria-label={`${t.speak}: ${t[item.id]}`}
                    >
                      <Volume2 size={18} />
                    </span>
                  </button>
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
                  className="voice-button"
                  onClick={startVoiceInput}
                >
                  {listening ? <MicOff size={20} /> : <Mic size={20} />}
                  {listening ? t.listening : t.voice}
                </button>

                <button
                  className="listen-button"
                  onClick={() => speak(custom)}
                  disabled={!custom.trim()}
                >
                  <Volume2 size={19} /> {t.speak}
                </button>
              </div>
            </section>

            <button
              className="submit-button"
              onClick={submitRequest}
              disabled={
                (!request && !custom.trim()) || submitting
              }
            >
              <Send size={21} />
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

        {screen === "waiting" && (
          <section className="status-panel">
            <div className="status-icon">
              <MessageCircle size={42} />
            </div>

            <h2>{t.requestSent}</h2>

            <p className="request-summary">
              {t.selected}: {request}
            </p>

            <button
              className="listen-button"
              onClick={() => speak(request)}
            >
              <Volume2 size={20} /> {t.speak}
            </button>

            {response ? (
              <div className="staff-response">
                <h3>{t.response}</h3>
                <p>{response}</p>

                <button
                  className="listen-button"
                  onClick={() => speak(response)}
                >
                  <Volume2 size={20} /> {t.speak}
                </button>

                <h3>{t.confirmation}</h3>

                <div className="confirmation-actions">
                  <button onClick={() => submitConfirmation("understood")}>
                    <CheckCircle2 /> {t.understood}
                  </button>

                  <button onClick={() => submitConfirmation("repeat")}>
                    <RotateCcw /> {t.repeat}
                  </button>

                  <button onClick={() => submitConfirmation("help")}>
                    <HelpCircle /> {t.needHelp}
                  </button>
                </div>
              </div>
            ) : (
              <div className="waiting-message">
                <div className="loader" />
                <p>{t.waiting}</p>
                <p className="demo-note">{t.noResponse}</p>
              </div>
            )}
          </section>
        )}

        {screen === "complete" && (
          <section className="status-panel">
            <div className="status-icon success-icon">
              <CheckCircle2 size={48} />
            </div>

            <h2>{t.thankyou}</h2>

            <button className="submit-button" onClick={reset}>
              <Home size={21} /> {t.back}
            </button>
          </section>
        )}

      </main>

      <footer className="footer">
        <Heart size={16} /> SwarSetu — Communication for Everyone
      </footer>

    </div>
  );
}

function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return path === "/staff" ? <StaffDashboard /> : <PatientApp />;
}

export default App;
