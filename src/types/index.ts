export type UserRole = "patient" | "doctor" | "admin";

export type AppointmentStatus =
  | "Booked"
  | "Confirmed"
  | "Completed"
  | "Cancelled";

export interface Appointment {
  appointmentId: string;
  patientId: string;
  doctorId: string;
  patientName: string;
  doctorName: string;
  date: string;
  timeSlot: string;
  status: AppointmentStatus;
  fee?: number;
  prescription?: string;
  idProofKey?: string;
  idProofName?: string;
  createdAt: string;
}

export interface AppointmentStats {
  total: number;
  booked: number;
  confirmed: number;
  completed: number;
  cancelled: number;
}

export interface AppointmentListResponse {
  items: Appointment[];
  totalFiltered: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: AppointmentStats;
}

export interface User {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
}
