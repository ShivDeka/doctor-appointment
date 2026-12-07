import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Database,
  FileText,
  LayoutDashboard,
  LogOut,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  deleteAppointment,
  getIdProofViewUrl,
  isApiConfigured,
  listAppointments,
  seedAppointments,
} from "../services/api";
import type {
  Appointment,
  AppointmentStats,
  AppointmentStatus,
} from "../types";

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
    fee: 500,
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
    fee: 600,
    prescription: "Tab Paracetamol 500mg",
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
    fee: 500,
    prescription: "Rest and hydration",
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
    fee: 700,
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
    fee: 600,
    createdAt: "2026-12-06",
  },
];

const PAGE_LIMIT = 10;

function Dashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const apiReady = isApiConfigured();

  const [appointments, setAppointments] = useState<Appointment[]>(
    apiReady ? [] : sampleAppointments
  );
  const [stats, setStats] = useState<AppointmentStats>({
    total: 0,
    booked: 0,
    confirmed: 0,
    completed: 0,
    cancelled: 0,
  });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [loading, setLoading] = useState(apiReady);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchAppointments = useCallback(async () => {
    if (!apiReady) return;
    setLoading(true);
    setError("");
    try {
      const res = await listAppointments({
        search: debouncedSearch,
        status: statusFilter,
        page,
        limit: PAGE_LIMIT,
      });
      setAppointments(res.items);
      setStats(res.stats);
      setTotalPages(res.totalPages);
      setTotalFiltered(res.totalFiltered);
      if (res.page !== page) {
        setPage(res.page);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load appointments."
      );
    } finally {
      setLoading(false);
    }
  }, [apiReady, debouncedSearch, statusFilter, page]);

  useEffect(() => {
    void fetchAppointments();
  }, [fetchAppointments]);

  const fallbackFiltered = useMemo(() => {
    if (apiReady) return appointments;
    return sampleAppointments.filter((appointment) => {
      const searchText = search.toLowerCase();
      const matchesSearch =
        appointment.patientName.toLowerCase().includes(searchText) ||
        appointment.doctorName.toLowerCase().includes(searchText) ||
        appointment.appointmentId.toLowerCase().includes(searchText);
      const matchesStatus =
        statusFilter === "All" || appointment.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [apiReady, appointments, search, statusFilter]);

  const displayedAppointments = apiReady ? appointments : fallbackFiltered;
  const displayedTotalRecords = apiReady
    ? totalFiltered
    : fallbackFiltered.length;

  const statCards = useMemo(() => {
    const source = apiReady
      ? stats
      : {
          total: sampleAppointments.length,
          booked: sampleAppointments.filter((a) => a.status === "Booked").length,
          confirmed: sampleAppointments.filter((a) => a.status === "Confirmed")
            .length,
          completed: sampleAppointments.filter((a) => a.status === "Completed")
            .length,
        };

    return [
      {
        label: "Total Appointments",
        value: source.total,
        icon: CalendarDays,
        color: "blue",
      },
      {
        label: "Booked",
        value: source.booked,
        icon: Clock3,
        color: "orange",
      },
      {
        label: "Confirmed",
        value: source.confirmed,
        icon: CheckCircle2,
        color: "green",
      },
      {
        label: "Completed",
        value: source.completed,
        icon: Activity,
        color: "purple",
      },
    ];
  }, [apiReady, stats]);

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

  const handleDelete = async (appointmentId: string) => {
    if (!apiReady) return;
    if (!window.confirm(`Delete appointment ${appointmentId}?`)) return;
    setError("");
    setActionNotice("");
    try {
      await deleteAppointment(appointmentId);
      setActionNotice(`Deleted ${appointmentId}.`);
      await fetchAppointments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete appointment."
      );
    }
  };

  const handleViewProof = async (key: string) => {
    setError("");
    try {
      const { viewUrl } = await getIdProofViewUrl(key);
      window.open(viewUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not open ID Proof file."
      );
    }
  };

  const handleSeed200 = async () => {
    if (!apiReady) return;
    setSeeding(true);
    setError("");
    setActionNotice("");
    try {
      const res = await seedAppointments();
      setActionNotice(`Seeded ${res.seeded} records in DynamoDB.`);
      setPage(1);
      await fetchAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to seed records.");
    } finally {
      setSeeding(false);
    }
  };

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
          <button
            className="cp-nav-item active"
            onClick={() => navigate("/dashboard")}
          >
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
          {user?.role === "admin" && (
            <button
              className="cp-nav-item"
              onClick={() => navigate("/admin")}
            >
              <ShieldCheck size={19} />
              Admin Panel
            </button>
          )}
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
          <div className="cp-topbar-actions">
            {apiReady && user?.role === "admin" && (
              <button
                type="button"
                className="cp-seed-btn"
                onClick={handleSeed200}
                disabled={seeding}
              >
                <Database size={16} />
                {seeding ? "Seeding..." : "Seed 200 Records"}
              </button>
            )}
            <button
              className="cp-add-btn"
              onClick={() => navigate("/add-appointment")}
            >
              <Plus size={18} />
              Add Appointment
            </button>
          </div>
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
          {statCards.map((stat) => {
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
              {displayedTotalRecords} records
            </span>
          </div>

          {error && (
            <div className="login-error" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          {actionNotice && (
            <div className="login-message" role="status" style={{ marginBottom: 14 }}>
              {actionNotice}
            </div>
          )}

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
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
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
                  <th>Fee</th>
                  <th>ID Proof</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="cp-empty">
                      <strong>Loading appointments...</strong>
                    </td>
                  </tr>
                ) : displayedAppointments.length > 0 ? (
                  displayedAppointments.map((appointment) => (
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
                      <td>₹{appointment.fee ?? 0}</td>
                      <td>
                        {appointment.idProofKey ? (
                          <button
                            type="button"
                            className="cp-proof-link"
                            onClick={() =>
                              handleViewProof(appointment.idProofKey!)
                            }
                          >
                            <FileText size={14} />
                            View
                          </button>
                        ) : (
                          <span className="cp-muted">—</span>
                        )}
                      </td>
                      <td>
                        <span className={getStatusClass(appointment.status)}>
                          {appointment.status}
                        </span>
                      </td>
                      <td>
                        <div className="cp-row-actions">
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
                          {apiReady &&
                            (user?.role === "admin" ||
                              user?.role === "doctor") && (
                              <button
                                className="cp-delete-btn"
                                title="Delete appointment"
                                aria-label={`Delete ${appointment.appointmentId}`}
                                onClick={() =>
                                  handleDelete(appointment.appointmentId)
                                }
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="cp-empty">
                      <Users size={25} />
                      <strong>No appointments found</strong>
                      <span>Try changing your search or status filter.</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {apiReady && (
            <div className="cp-pagination">
              <span>
                Page {page} of {totalPages} ({totalFiltered} total)
              </span>
              <div className="cp-pagination-btns">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          {!apiReady && (
            <p className="cp-demo-note">
              Demo data is currently displayed. Add VITE_API_BASE_URL to .env to
              connect your AWS Lambda + DynamoDB + S3 backend.
            </p>
          )}
        </section>
      </main>
    </div>
  );
}

export default Dashboard;
