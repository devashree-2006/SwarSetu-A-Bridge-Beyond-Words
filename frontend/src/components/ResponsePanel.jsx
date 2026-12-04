
import { useState } from "react";
import { Send, MessageSquare, Languages } from "lucide-react";

function ResponsePanel({ selectedRequest, onSendResponse }) {
  const [response, setResponse] = useState("");
  const [language, setLanguage] = useState("en");

  function handleSend() {
    if (!response.trim()) {
      alert("Please enter a response first.");
      return;
    }

    onSendResponse(selectedRequest.id, response, language);
    setResponse("");
  }

  if (!selectedRequest) {
    return (
      <section className="panel response-panel empty-response">
        <MessageSquare size={40} />
        <h2>Select a patient request</h2>
        <p>Choose a request from the incoming requests list to respond.</p>
      </section>
    );
  }

  return (
    <section className="panel response-panel">
      <div className="panel-heading">
        <div>
          <h2>Patient Communication</h2>
          <p>Respond to the selected request</p>
        </div>
      </div>

      <div className="patient-message">
        <strong>{selectedRequest.patientName}</strong>
        <p>{selectedRequest.message}</p>

        <small>
          Original language: {selectedRequest.language}
        </small>
      </div>

      <label htmlFor="response-language">
        <Languages size={17} /> Response Language
      </label>

      <select
        id="response-language"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
      >
        <option value="en">English</option>
        <option value="hi">Hindi</option>
        <option value="kn">Kannada</option>
      </select>

      <label htmlFor="staff-response">Your Response</label>

      <textarea
        id="staff-response"
        placeholder="Type your response to the patient..."
        value={response}
        onChange={(e) => setResponse(e.target.value)}
        rows="5"
      />

      <button
        className="send-button"
        onClick={handleSend}
      >
        <Send size={17} />
        Send Response
      </button>
    </section>
  );
}

export default ResponsePanel;
