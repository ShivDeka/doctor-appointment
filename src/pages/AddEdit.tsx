import { useNavigate } from "react-router-dom";
import { useState } from "react";

function AddEdit() {
  const navigate = useNavigate();

  const [patientName, setPatientName] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [date, setDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("");

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!patientName || !doctorName || !date || !timeSlot) {
      alert("Please fill all fields");
      return;
    }

    alert("Frontend form validation successful. Backend connection is next.");

    navigate("/dashboard");
  };

  return (
    <div className="form-page">
      <div className="form-card">

        <h1>Add Appointment</h1>
        <p>Enter the appointment details below.</p>

        <form onSubmit={handleSubmit}>

          <label>Patient Name</label>
          <input
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="Enter patient name"
            required
          />

          <label>Doctor Name</label>
          <input
            value={doctorName}
            onChange={(e) => setDoctorName(e.target.value)}
            placeholder="Enter doctor name"
            required
          />

          <label>Appointment Date</label>
          <input
            type="date"
            min={new Date().toISOString().split("T")[0]}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />

          <label>Time Slot</label>
          <select
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            required
          >
            <option value="">Select time</option>
            <option value="10:00 AM">10:00 AM</option>
            <option value="11:00 AM">11:00 AM</option>
            <option value="12:00 PM">12:00 PM</option>
            <option value="02:00 PM">02:00 PM</option>
            <option value="03:00 PM">03:00 PM</option>
          </select>

          <button type="submit" className="primary-btn">
            Save Appointment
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