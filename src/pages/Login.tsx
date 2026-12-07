
import { useState } from "react";
import { Eye, EyeOff, Stethoscope, LockKeyhole, Mail } from "lucide-react";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  const handleLogin = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");

    if (!email.trim() || !password) {
      setMessage("Please enter your email and password.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage("Please enter a valid email address.");
      return;
    }

    // Authentication will be connected to AWS in a later milestone.
    setMessage("Form validated. Authentication is not connected yet.");
  };

  return (
    <div className="login-page">
      <div className="login-card">

        <div className="brand">
          <div className="brand-icon">
            <Stethoscope size={27} />
          </div>
          <h1>CarePoint</h1>
        </div>

        <div className="login-heading">
          <h2>Welcome back!</h2>
          <p>Sign in to manage your appointments.</p>
        </div>

        <form onSubmit={handleLogin}>

          <label htmlFor="email">Email Address</label>

          <div className="input-wrapper">
            <Mail size={18} />
            <input
              id="email"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <label htmlFor="password">Password</label>

          <div className="input-wrapper">
            <LockKeyhole size={18} />
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {message && (
            <div className="login-message" role="status">
              {message}
            </div>
          )}

          <button type="submit" className="primary-btn login-submit">
            Sign In
          </button>

        </form>

        <div className="login-bottom">
          <p>CarePoint Appointment Management</p>
          <span>Secure healthcare management platform</span>
        </div>

      </div>
    </div>
  );
}

export default Login;
