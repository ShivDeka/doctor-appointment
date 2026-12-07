import { ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function Unauthorized() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="login-page">
      <div className="login-card cp-access-denied">
        <div className="cp-denied-icon">
          <ShieldAlert size={34} />
        </div>
        <h2>Access Denied</h2>
        <p>
          You do not have permission to view this page
          {user ? ` (signed in as ${user.role}).` : "."}
        </p>
        <button
          type="button"
          className="primary-btn login-submit"
          onClick={() => navigate(user ? "/dashboard" : "/", { replace: true })}
        >
          {user ? "Back to Dashboard" : "Go to Login"}
        </button>
      </div>
    </div>
  );
}

export default Unauthorized;
