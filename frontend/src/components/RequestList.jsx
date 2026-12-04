
import { Clock, ChevronRight } from "lucide-react";

function RequestList({ requests, selectedRequest, onSelect }) {
  return (
    <section className="panel request-panel">
      <div className="panel-heading">
        <div>
          <h2>Incoming Requests</h2>
          <p>Patient communication requests</p>
        </div>

        <span className="request-count">
          {requests.length} Requests
        </span>
      </div>

      <div className="request-list">
        {requests.map((request) => (
          <button
            key={request.id}
            className={`request-item ${
              selectedRequest?.id === request.id ? "selected" : ""
            }`}
            onClick={() => onSelect(request)}
          >
            <div className="request-avatar">
              {request.patientName.slice(-3)}
            </div>

            <div className="request-details">
              <div className="request-title">
                <strong>{request.patientName}</strong>

                <span className={`status ${
                  request.status.toLowerCase().replaceAll(" ", "-")
                }`}>
                  {request.status}
                </span>
              </div>

              <p>{request.message}</p>

              <div className="request-meta">
                <span>{request.language}</span>
                <span>
                  <Clock size={13} /> {request.time}
                </span>
              </div>
            </div>

            <ChevronRight size={18} />
          </button>
        ))}

        {requests.length === 0 && (
          <p className="empty-state">
            No patient requests available.
          </p>
        )}
      </div>
    </section>
  );
}

export default RequestList;
