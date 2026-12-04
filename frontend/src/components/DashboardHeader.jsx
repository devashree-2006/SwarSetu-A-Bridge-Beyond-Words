
import { Bell, HeartPulse, UserRound } from "lucide-react";

function DashboardHeader() {
  return (
    <header className="dashboard-header">
      <div className="brand">
        <div className="brand-icon">
          <HeartPulse size={25} />
        </div>

        <div>
          <h1>SwarSetu</h1>
          <p>Staff Communication Portal</p>
        </div>
      </div>

      <div className="header-actions">
        <button className="icon-button" aria-label="Notifications">
          <Bell size={21} />
        </button>

        <div className="staff-profile">
          <div className="profile-icon">
            <UserRound size={20} />
          </div>

          <div>
            <strong>Staff Member</strong>
            <span>Healthcare Staff</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export default DashboardHeader;
