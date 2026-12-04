import { useState } from "react";

import DashboardHeader from "./components/DashboardHeader";
import StatsCards from "./components/StatsCards";
import RequestList from "./components/RequestList";
import ResponsePanel from "./components/ResponsePanel";
import { sampleRequests } from "./data/sampleRequests";
import "./staffDashboard.css";

function StaffDashboard() {
  const [requests, setRequests] = useState(sampleRequests);
  const [selectedRequestId, setSelectedRequestId] = useState(1);

  const selectedRequest = requests.find(
    (request) => request.id === selectedRequestId
  );

  function handleSendResponse(id, message, language) {
    setRequests((previousRequests) =>
      previousRequests.map((request) =>
        request.id === id
          ? {
              ...request,
              response: message,
              responseLanguage: language,
              status: "Responded"
            }
          : request
      )
    );
  }

  return (
    <div className="app staff-dashboard">
      <DashboardHeader />

      <main className="dashboard">
        <div className="welcome-section">
          <h1>Staff Dashboard</h1>
          <p>Manage and respond to patient communication requests.</p>
        </div>

        <StatsCards requests={requests} />

        <div className="dashboard-content">
          <RequestList
            requests={requests}
            selectedRequest={selectedRequest}
            onSelect={(request) => setSelectedRequestId(request.id)}
          />

          <ResponsePanel
            selectedRequest={selectedRequest}
            onSendResponse={handleSendResponse}
          />
        </div>
      </main>
    </div>
  );
}

export default StaffDashboard;
