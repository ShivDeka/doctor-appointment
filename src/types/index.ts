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
  prescription?: string;
  createdAt: string;
}

export interface User {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
}