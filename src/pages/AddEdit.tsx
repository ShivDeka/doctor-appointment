import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FileUp } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  ALLOWED_ID_PROOF_TYPES,
  MAX_ID_PROOF_BYTES,
  createAppointment,
  getAppointment,
  getIdProofViewUrl,
  isApiConfigured,
  updateAppointment,
  uploadIdProofToS3,
} from "../services/api";
import type { AppointmentStatus } from "../types";

const ALLOWED_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  Booked: ["Confirmed", "Cancelled"],
  Confirmed: ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

const SUGGESTED_DOCTORS = [
  "Dr. Priya Das",
  "Dr. Rahul Mehta",
  "Dr. Neha Kapoor",
  "Dr. Vikram Rao",
  "Dr. Sneha Iyer",
];

const TIME_SLOTS = [
  "09:00 AM",
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "02:00 PM",
  "03:00 PM",
  "04:00 PM",
  "05:00 PM",
];

function AddEdit() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const apiReady = isApiConfigured();

  const [todayDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [patientName, setPatientName] = useState(user?.name || "");
  const [doctorName, setDoctorName] = useState("");
  const [date, setDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("");
  const [fee, setFee] = useState("500");
  const [status, setStatus] = useState<AppointmentStatus>("Booked");
  const [originalStatus, setOriginalStatus] =
    useState<AppointmentStatus>("Booked");
  const [prescription, setPrescription] = useState("");
  const [idProofKey, setIdProofKey] = useState("");
  const [idProofName, setIdProofName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(isEditMode && apiReady);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isEditMode || !id || !apiReady) return;
    let active = true;
    getAppointment(id)
      .then((apt) => {
        if (!active) return;
        setPatientName(apt.patientName);
        setDoctorName(apt.doctorName);
        setDate(apt.date);
        setTimeSlot(apt.timeSlot);
        setFee(String(apt.fee ?? 0));
        setStatus(apt.status);
        setOriginalStatus(apt.status);
        setPrescription(apt.prescription || "");
        setIdProofKey(apt.idProofKey || "");
        setIdProofName(apt.idProofName || "");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load appointment."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isEditMode, apiReady]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!ALLOWED_ID_PROOF_TYPES.includes(file.type.toLowerCase())) {
      setError("Only PDF or JPG/JPEG files are allowed for ID Proof.");
      e.target.value = "";
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_ID_PROOF_BYTES) {
      setError("ID Proof file size must be 2 MB or smaller.");
      e.target.value = "";
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleViewExistingProof = async () => {
    if (!idProofKey) return;
    setError("");
    try {
      const { viewUrl } = await getIdProofViewUrl(idProofKey);
      window.open(viewUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to open ID Proof."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!patientName.trim() || !doctorName.trim() || !date || !timeSlot) {
      setError("Please fill in patient name, doctor, date, and time slot.");
      return;
    }

    // Trap #2: No Negative
    const numericFee = Number(fee);
    if (!Number.isFinite(numericFee) || numericFee < 0) {
      setError("Consultation fee cannot be negative.");
      return;
    }

    if (!isEditMode && date < todayDate) {
      setError("Appointment date cannot be in the past.");
      return;
    }

    if (isEditMode) {
      // Trap #4: Status flow check
      if (status !== originalStatus) {
        const allowed = ALLOWED_TRANSITIONS[originalStatus] || [];
        if (!allowed.includes(status)) {
          setError(
            `Invalid status flow: cannot jump from ${originalStatus} to ${status}. Allowed: ${
              allowed.length ? allowed.join(" or ") : "none (terminal status)"
            }.`
          );
          return;
        }
      }

      // Trap #4: Prescription only after Confirmed
      if (
        prescription.trim() &&
        status !== "Confirmed" &&
        status !== "Completed"
      ) {
        setError(
          "Prescription can only be added after the appointment is Confirmed."
        );
        return;
      }
    }

    if (!apiReady) {
      setError(
        "Backend API is not connected yet. Add VITE_API_BASE_URL to .env first."
      );
      return;
    }

    setSubmitting(true);
    try {
      let uploadedKey = idProofKey;
      let uploadedName = idProofName;

      if (selectedFile) {
        const uploaded = await uploadIdProofToS3(selectedFile);
        uploadedKey = uploaded.key;
        uploadedName = uploaded.fileName;
      }

      if (isEditMode && id) {
        await updateAppointment(id, {
          patientName: patientName.trim(),
          doctorName: doctorName.trim(),
          date,
          timeSlot,
          fee: numericFee,
          status,
          prescription: prescription.trim(),
          idProofKey: uploadedKey || undefined,
          idProofName: uploadedName || undefined,
        });
      } else {
        await createAppointment({
          patientName: patientName.trim(),
          doctorName: doctorName.trim(),
          date,
          timeSlot,
          fee: numericFee,
          idProofKey: uploadedKey || undefined,
          idProofName: uploadedName || undefined,
        });
      }

      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save appointment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="form-page">
        <div className="form-card" style={{ textAlign: "center" }}>
          <p>Loading appointment...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="form-page">
      <div className="form-card">
        <h1>{isEditMode ? "Edit Appointment" : "Add Appointment"}</h1>
        <p>
          {isEditMode
            ? `Updating ${id} (Status: ${originalStatus})`
            : "Enter the appointment details below."}
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="patientName">Patient Name</label>
          <input
            id="patientName"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="Enter patient name"
            required
          />

          <label htmlFor="doctorName">Doctor Name</label>
          <input
            id="doctorName"
            list="doctors-list"
            value={doctorName}
            onChange={(e) => setDoctorName(e.target.value)}
            placeholder="Select or enter doctor name"
            required
          />
          <datalist id="doctors-list">
            {SUGGESTED_DOCTORS.map((doc) => (
              <option key={doc} value={doc} />
            ))}
          </datalist>

          <label htmlFor="date">Appointment Date</label>
          <input
            id="date"
            type="date"
            min={isEditMode ? undefined : todayDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />

          <label htmlFor="timeSlot">Time Slot</label>
          <select
            id="timeSlot"
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            required
          >
            <option value="">Select time</option>
            {TIME_SLOTS.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>

          <label htmlFor="fee">Consultation Fee (INR)</label>
          <input
            id="fee"
            type="number"
            step="any"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            placeholder="500"
            required
          />

          {isEditMode && (
            <>
              <label htmlFor="status">
                Status (Flow: Booked → Confirmed → Completed / Cancelled)
              </label>
              <select
                id="status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as AppointmentStatus)
                }
              >
                <option value="Booked">Booked</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <label htmlFor="prescription">
                Prescription (Only after Confirmed)
              </label>
              <textarea
                id="prescription"
                rows={3}
                value={prescription}
                onChange={(e) => setPrescription(e.target.value)}
                placeholder="Enter prescription notes after appointment is Confirmed"
              />
            </>
          )}

          <label htmlFor="idProof">ID Proof (Max 2 MB, PDF or JPG)</label>
          <div className="cp-upload-box">
            <FileUp size={18} />
            <input
              id="idProof"
              type="file"
              accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
              onChange={handleFileChange}
            />
          </div>

          {selectedFile && (
            <p className="cp-file-meta">
              Selected: {selectedFile.name} (
              {(selectedFile.size / 1024).toFixed(0)} KB)
            </p>
          )}

          {!selectedFile && idProofKey && (
            <p className="cp-file-meta">
              Uploaded: {idProofName || "ID Proof"}{" "}
              <button
                type="button"
                className="link-btn"
                onClick={handleViewExistingProof}
              >
                View file
              </button>
            </p>
          )}

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="primary-btn"
            disabled={submitting}
          >
            {submitting
              ? "Saving..."
              : isEditMode
              ? "Update Appointment"
              : "Save Appointment"}
          </button>

          <button
            type="button"
            className="secondary-btn"
            onClick={() => navigate("/dashboard")}
          >
            Cancel
          </button>
        </form>
      </div>
    </div>
  );
}

export default AddEdit;
