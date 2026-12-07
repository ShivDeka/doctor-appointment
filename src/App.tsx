import { Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import AddEdit from "./pages/AddEdit";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/add-appointment" element={<AddEdit />} />
      <Route path="/edit/:id" element={<AddEdit />} />

      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

export default App;