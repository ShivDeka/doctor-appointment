import { useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Users,
  CheckCircle,
  Clock,
  Plus,
  LogOut
} from "lucide-react";

function Dashboard() {
  const navigate = useNavigate();

  const stats = [
    { title: "Total Appointments", value: 0, icon: CalendarDays },
    { title: "Booked", value: 0, icon: Clock },
    { title: "Confirmed", value: 0, icon: CheckCircle },
    { title: "Patients", value: 0, icon: Users },
  ];

  return (
    <div className="dashboard">

      <aside className="sidebar">
        <h2>CarePoint</h2>

        <button onClick={() => navigate("/dashboard")}>
          Dashboard
        </button>

        <button onClick={() => navigate("/add-appointment")}>
          Add Appointment
        </button>

        <button onClick={() => navigate("/")}>
          <LogOut size={16} /> Logout
        </button>
      </aside>

      <main className="main-content">

        <header className="topbar">
          <div>
            <h1>Dashboard</h1>
            <p>Manage your appointments efficiently</p>
          </div>

          <button
            className="primary-btn"
            onClick={() => navigate("/add-appointment")}
          >
            <Plus size={18} /> Add Appointment
          </button>
        </header>

        <section className="stats-grid">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <div className="stat-card" key={stat.title}>
                <Icon size={25} />
                <p>{stat.title}</p>
                <h2>{stat.value}</h2>
              </div>
            );
          })}
        </section>

        <section className="table-section">
          <h2>Recent Appointments</h2>

          <p className="empty-message">
            No appointments available yet.
          </p>
        </section>

      </main>
    </div>
  );
}

export default Dashboard;