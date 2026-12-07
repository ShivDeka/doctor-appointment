
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Stethoscope,
  Users,
  Pencil,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import type { Appointment, AppointmentStatus } from "../types";

const sampleAppointments: Appointment[] = [
  {
    appointmentId: "APT-1001",
    patientId: "P001",
    doctorId: "D001",
    patientName: "Aarav Sharma",
    doctorName: "Dr. Priya Das",
    date: "2026-12-08",
    timeSlot: "09:00 AM",
    status: "Booked",
    createdAt: "2026-12-06",
  },
  {
    appointmentId: "APT-1002",
    patientId: "P002",
    doctorId: "D002",
    patientName: "Ananya Roy",
    doctorName: "Dr. Rahul Mehta",
    date: "2026-12-08",
    timeSlot: "10:30 AM",
    status: "Confirmed",
    createdAt: "2026-12-06",
  },
  {
    appointmentId: "APT-1003",
    patientId: "P003",
    doctorId: "D001",
    patientName: "Rohan Das",
    doctorName: "Dr. Priya Das",
    date: "2026-12-09",
    timeSlot: "11:00 AM",
    status: "Completed",
    createdAt: "2026-12-05",
  },
  {
    appointmentId: "APT-1004",
    patientId: "P004",
    doctorId: "D003",
    patientName: "Meera Singh",
    doctorName: "Dr. Neha Kapoor",
    date: "2026-12-09",
    timeSlot: "02:00 PM",
    status: "Cancelled",
    createdAt: "2026-12-05",
  },
  {
    appointmentId: "APT-1005",
    patientId: "P005",
    doctorId: "D002",
    patientName: "Kabir Ali",
    doctorName: "Dr. Rahul Mehta",
    date: "2026-12-10",
    timeSlot: "04:00 PM",
    status: "Booked",
    createdAt: "2026-12-06",
  },
];

function Dashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [appointments] = useState<Appointment[]>(sampleAppointments);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const initials = (user?.name || "User")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  const roleLabel =
    user?.role === "admin"
      ? "Administrator"
      : user?.role === "doctor"
      ? "Doctor"
      : "Patient";

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appointment) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        appointment.patientName.toLowerCase().includes(searchText) ||
        appointment.doctorName.toLowerCase().includes(searchText) ||
        appointment.appointmentId.toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "All" || appointment.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [appointments, search, statusFilter]);

  const stats = [
    {
      label: "Total Appointments",
      value: appointments.length,
      icon: CalendarDays,
      color: "blue",
    },
    {
      label: "Booked",
      value: appointments.filter((a) => a.status === "Booked").length,
      icon: Clock3,
      color: "orange",
    },
    {
      label: "Confirmed",
      value: appointments.filter((a) => a.status === "Confirmed").length,
      icon: CheckCircle2,
      color: "green",
    },
    {
      label: "Completed",
      value: appointments.filter((a) => a.status === "Completed").length,
      icon: Activity,
      color: "purple",
    },
  ];

  const formatDate = (date: string) =>
    new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const getStatusClass = (status: AppointmentStatus) =>
    `cp-status cp-status-${status.toLowerCase()}`;

  return (
    <div className="cp-layout">
      <aside className="cp-sidebar">
        <div className="cp-brand">
          <div className="cp-brand-icon">
            <Stethoscope size={23} />
          </div>
          <span>CarePoint</span>
        </div>

        <p className="cp-menu-label">MENU</p>

        <nav className="cp-nav">
          <button className="cp-nav-item active">
            <LayoutDashboard size={19} />
            Dashboard
          </button>
          <button
            className="cp-nav-item"
            onClick={() => navigate("/add-appointment")}
          >
            <CalendarDays size={19} />
            Add Appointment
          </button>
        </nav>

        <div className="cp-sidebar-bottom">
          <div className="cp-profile">
            <div className="cp-avatar">{initials}</div>
            <div>
              <strong>{user?.name || "CarePoint User"}</strong>
              <span>{roleLabel}</span>
            </div>
          </div>
          <button className="cp-logout" onClick={handleSignOut}>
            <LogOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="cp-main">
        <header className="cp-topbar">
          <div>
            <p className="cp-eyebrow">OVERVIEW</p>
            <h1>Dashboard</h1>
          </div>
          <button
            className="cp-add-btn"
            onClick={() => navigate("/add-appointment")}
          >
            <Plus size={18} />
            Add Appointment
          </button>
        </header>

        <section className="cp-welcome">
          <div>
            <h2>Welcome to CarePoint</h2>
            <p>Manage appointments and keep track of patient visits.</p>
          </div>
          <div className="cp-welcome-icon">
            <Stethoscope size={35} />
          </div>
        </section>

        <section className="cp-stats-grid">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <article className="cp-stat-card" key={stat.label}>
                <div className={`cp-stat-icon ${stat.color}`}>
                  <Icon size={21} />
                </div>
                <div>
                  <p>{stat.label}</p>
                  <h3>{stat.value}</h3>
                </div>
              </article>
            );
          })}
        </section>

        <section className="cp-appointments">
          <div className="cp-section-heading">
            <div>
              <h2>Recent Appointments</h2>
              <p>View and manage scheduled patient appointments.</p>
            </div>
            <span className="cp-record-count">
              {filteredAppointments.length} records
            </span>
          </div>

          <div className="cp-toolbar">
            <div className="cp-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search patient, doctor or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="cp-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by appointment status"
            >
              <option value="All">All Statuses</option>
              <option value="Booked">Booked</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>Appointment ID</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Date & Time</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.length > 0 ? (
                  filteredAppointments.map((appointment) => (
                    <tr key={appointment.appointmentId}>
                      <td className="cp-id">{appointment.appointmentId}</td>
                      <td>
                        <div className="cp-person">
                          <div className="cp-person-avatar">
                            {appointment.patientName.charAt(0)}
                          </div>
                          <span>{appointment.patientName}</span>
                        </div>
                      </td>
                      <td>{appointment.doctorName}</td>
                      <td>
                        <strong>{formatDate(appointment.date)}</strong>
                        <span className="cp-time">{appointment.timeSlot}</span>
                      </td>
                      <td>
                        <span className={getStatusClass(appointment.status)}>
                          {appointment.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="cp-edit-btn"
                          title="Edit appointment"
                          aria-label={`Edit ${appointment.appointmentId}`}
                          onClick={() =>
                            navigate(`/edit/${appointment.appointmentId}`)
                          }
                        >
                          <Pencil size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="cp-empty">
                      <Users size={25} />
                      <strong>No appointments found</strong>
                      <span>Try changing your search or status filter.</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="cp-demo-note">
            Demo data is currently displayed. Live appointment data will be
            connected through the backend.
          </p>
        </section>
      </main>
    </div>
  );
}

export default Dashboard;
