
import {
  ClipboardList,
  Clock,
  CheckCircle,
  AlertCircle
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
      value: requests.filter(r => r.status === "pending").length,
      icon: Clock,
      color: "orange"
    },
    {
      key: "responded",
      title: t.statResponded,
      value: requests.filter(
        r => r.status === "awaiting_confirmation" || r.status === "completed"
      ).length,
      icon: CheckCircle,
      color: "green"
    },
    {
      key: "attention",
      title: t.statAttention,
      value: requests.filter(
        r => r.status === "repeat_requested" || r.status === "help_requested"
      ).length,
      icon: AlertCircle,
      color: "red"
    }
  ];

  return (
    <section className="stats-grid">
      {stats.map((stat) => {
        const Icon = stat.icon;

        return (
          <article className="stat-card" key={stat.key}>
            <div className={`stat-icon ${stat.color}`}>
              <Icon size={23} aria-hidden="true" />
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
