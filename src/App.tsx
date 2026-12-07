import { Routes, Route, Navigate } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import AddEdit from "./pages/AddEdit";
import Unauthorized from "./pages/Unauthorized";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/unauthorized" element={<Unauthorized />} />

      <Route
        element={<ProtectedRoute allowedRoles={["patient", "doctor", "admin"]} />}
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/add-appointment" element={<AddEdit />} />
        <Route path="/edit/:id" element={<AddEdit />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
        <Route path="/admin" element={<Dashboard />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
