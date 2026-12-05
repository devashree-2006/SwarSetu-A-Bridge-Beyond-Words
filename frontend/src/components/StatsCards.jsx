import {
  AlertTriangle,
  CheckCircle,
  ClipboardList,
  Clock,
  Loader2
} from "lucide-react";

function StatsCards({ requests, t }) {
  const stats = [
    {
      key: "total",
      title: t.statTotal,
      value: requests.length,
      icon: ClipboardList,
      color: "blue"
    },
    {
      key: "pending",
      title: t.statPending,
      value: requests.filter(
        (r) => r.status === "submitted" || r.status === "received"
      ).length,
      icon: Clock,
      color: "orange"
    },
    {
      key: "inProgress",
      title: t.statInProgress,
      value: requests.filter(
        (r) =>
          r.status === "in_progress" ||
          r.status === "staff_responded" ||
          r.status === "repeat_requested" ||
          r.status === "clarification_needed" ||
          r.status === "further_assistance"
      ).length,
      icon: Loader2,
      color: "teal"
    },
    {
      key: "completed",
      title: t.statCompleted,
      value: requests.filter((r) => r.status === "completed").length,
      icon: CheckCircle,
      color: "green"
    },
    {
      key: "urgent",
      title: t.statUrgent,
      value: requests.filter(
        (r) => r.priority === "urgent" && r.status !== "completed"
      ).length,
      icon: AlertTriangle,
      color: "red"
    }
  ];

  return (
    <section className="stats-grid">
      {stats.map((stat) => {
        const Icon = stat.icon;

        return (
          <article
            className={`stat-card ${
              stat.key === "urgent" && stat.value > 0 ? "stat-card-urgent-active" : ""
            }`}
            key={stat.key}
          >
            <div className={`stat-icon ${stat.color}`}>
              <Icon size={22} aria-hidden="true" />
            </div>

            <div>
              <p>{stat.title}</p>
              <h2>{stat.value}</h2>
            </div>
          </article>
        );
      })}
    </section>
  );
}

export default StatsCards;
