
import {
  ClipboardList,
  Clock,
  CheckCircle,
  AlertCircle
} from "lucide-react";

function StatsCards({ requests }) {
  const stats = [
    {
      title: "Total Requests",
      value: requests.length,
      icon: ClipboardList,
      color: "blue"
    },
    {
      title: "New Requests",
      value: requests.filter(r => r.status === "New").length,
      icon: Clock,
      color: "orange"
    },
    {
      title: "Responded",
      value: requests.filter(r => r.status === "Responded").length,
      icon: CheckCircle,
      color: "green"
    },
    {
      title: "Help Required",
      value: requests.filter(r => r.status === "Help Required").length,
      icon: AlertCircle,
      color: "red"
    }
  ];

  return (
    <section className="stats-grid">
      {stats.map((stat) => {
        const Icon = stat.icon;

        return (
          <article className="stat-card" key={stat.title}>
            <div className={`stat-icon ${stat.color}`}>
              <Icon size={23} />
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
