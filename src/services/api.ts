import { fetchAuthSession } from "aws-amplify/auth";
import type { Appointment, AppointmentListResponse, AppointmentStatus } from "../types";

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").trim();
const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

export const MAX_ID_PROOF_BYTES = 2 * 1024 * 1024;
export const ALLOWED_ID_PROOF_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
];

export function isApiConfigured() {
  return Boolean(API_BASE_URL);
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error(
      "Backend API is not connected yet. Add VITE_API_BASE_URL to your .env file."
    );
  }

  const authHeaders = await getAuthHeaders();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...authHeaders,
      ...(init.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { message?: string }).message ||
        `Request failed with status ${res.status}`
    );
  }

  return data as T;
}

export interface ListAppointmentsParams {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export function listAppointments(
  params: ListAppointmentsParams = {}
): Promise<AppointmentListResponse> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.status && params.status !== "All") qs.set("status", params.status);
  qs.set("page", String(params.page ?? 1));
  qs.set("limit", String(params.limit ?? 10));

  return apiRequest<AppointmentListResponse>(`/appointments?${qs.toString()}`);
}

export function getAppointment(appointmentId: string): Promise<Appointment> {
  return apiRequest<Appointment>(
    `/appointments/${encodeURIComponent(appointmentId)}`
  );
}

export interface CreateAppointmentPayload {
  patientName: string;
  doctorName: string;
  date: string;
  timeSlot: string;
  fee: number;
  idProofKey?: string;
  idProofName?: string;
}

export function createAppointment(
  payload: CreateAppointmentPayload
): Promise<Appointment> {
  return apiRequest<Appointment>("/appointments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface UpdateAppointmentPayload {
  patientName?: string;
  doctorName?: string;
  date?: string;
  timeSlot?: string;
  status?: AppointmentStatus;
  fee?: number;
  prescription?: string;
  idProofKey?: string;
  idProofName?: string;
}

export function updateAppointment(
  appointmentId: string,
  payload: UpdateAppointmentPayload
): Promise<Appointment> {
  return apiRequest<Appointment>(
    `/appointments/${encodeURIComponent(appointmentId)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export function deleteAppointment(
  appointmentId: string
): Promise<{ deleted: boolean; appointmentId: string }> {
  return apiRequest<{ deleted: boolean; appointmentId: string }>(
    `/appointments/${encodeURIComponent(appointmentId)}`,
    { method: "DELETE" }
  );
}

export async function uploadIdProofToS3(
  file: File
): Promise<{ key: string; fileName: string }> {
  const contentType = file.type.toLowerCase();
  if (!ALLOWED_ID_PROOF_TYPES.includes(contentType)) {
    throw new Error("Only PDF or JPG/JPEG files are allowed for ID Proof.");
  }
  if (file.size <= 0 || file.size > MAX_ID_PROOF_BYTES) {
    throw new Error("ID Proof file size must be 2 MB or smaller.");
  }

  const { uploadUrl, key } = await apiRequest<{
    uploadUrl: string;
    key: string;
  }>("/upload-url", {
    method: "POST",
    body: JSON.stringify({
      fileName: file.name,
      contentType,
      fileSize: file.size,
    }),
  });

  const s3Response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    body: file,
  });

  if (!s3Response.ok) {
    throw new Error("Failed to upload ID Proof to S3. Check S3 CORS settings.");
  }

  return { key, fileName: file.name };
}

export function getIdProofViewUrl(
  key: string
): Promise<{ viewUrl: string }> {
  return apiRequest<{ viewUrl: string }>(
    `/upload-url?key=${encodeURIComponent(key)}`
  );
}

export function seedAppointments(): Promise<{ seeded: number }> {
  return apiRequest<{ seeded: number }>("/admin/seed", {
    method: "POST",
  });
}
