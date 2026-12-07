import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  Stethoscope,
  User,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

type AuthMode = "signin" | "signup" | "confirm" | "forgot" | "reset" | "newPassword";

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function Login() {
  const navigate = useNavigate();
  const {
    user,
    loading,
    signInUser,
    completeNewPassword,
    signUpUser,
    confirmSignUpUser,
    resendCode,
    startPasswordReset,
    finishPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const clearFeedback = () => {
    setMessage("");
    setError("");
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    clearFeedback();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearFeedback();

    if (mode === "signin" || mode === "signup") {
      if (mode === "signup" && !name.trim()) {
        setError("Please enter your full name.");
        return;
      }

      if (!email.trim() || !password) {
        setError("Please enter your email and password.");
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError("Please enter a valid email address.");
        return;
      }

      if (password.length < 8) {
        setError("Password must contain at least 8 characters.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === "signin") {
        const result = await signInUser(email, password);
        if (result.status === "SIGNED_IN") {
          navigate("/dashboard", { replace: true });
          return;
        }
        if (result.status === "CONFIRM_SIGN_UP") {
          setCode("");
          setMode("confirm");
          setMessage(
            "Your email is not verified yet. Enter the verification code sent to your email."
          );
          return;
        }
        if (result.status === "NEW_PASSWORD_REQUIRED") {
          setNewPassword("");
          setMode("newPassword");
          setMessage("Please set a new permanent password for your account.");
          return;
        }
      }

      if (mode === "signup") {
        const result = await signUpUser(name, email, password);
        if (result.needsConfirmation) {
          setCode("");
          setMode("confirm");
          setMessage(
            `Verification code sent to ${email.trim()}. Enter it below to activate your account.`
          );
          return;
        }
        await signInUser(email, password);
        navigate("/dashboard", { replace: true });
        return;
      }

      if (mode === "confirm") {
        if (!code.trim()) {
          setError("Please enter the verification code.");
          return;
        }
        await confirmSignUpUser(email, code);
        if (password) {
          const signInResult = await signInUser(email, password);
          if (signInResult.status === "SIGNED_IN") {
            navigate("/dashboard", { replace: true });
            return;
          }
        }
        setCode("");
        setMode("signin");
        setMessage("Email verified! You can now sign in.");
        return;
      }

      if (mode === "forgot") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          setError("Please enter a valid email address.");
          return;
        }
        await startPasswordReset(email);
        setCode("");
        setNewPassword("");
        setMode("reset");
        setMessage(`Password reset code sent to ${email.trim()}.`);
        return;
      }

      if (mode === "reset") {
        if (!code.trim() || newPassword.length < 8) {
          setError(
            "Enter the reset code and a new password (at least 8 characters)."
          );
          return;
        }
        await finishPasswordReset(email, code, newPassword);
        setCode("");
        setNewPassword("");
        setMode("signin");
        setMessage("Password updated! Sign in with your new password.");
        return;
      }

      if (mode === "newPassword") {
        if (newPassword.length < 8) {
          setError("New password must contain at least 8 characters.");
          return;
        }
        await completeNewPassword(newPassword);
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      setError(getErrorMessage(err, "Authentication failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    clearFeedback();
    setSubmitting(true);
    try {
      await resendCode(email);
      setMessage(`A new verification code was sent to ${email.trim()}.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not resend verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    clearFeedback();
    setMessage(
      "Google sign-in requires configuring a Google IdP & Cognito domain."
    );
  };

  const headingCopy: Record<AuthMode, { title: string; subtitle: string }> = {
    signin: {
      title: "Welcome back!",
      subtitle: "Sign in to manage your appointments.",
    },
    signup: {
      title: "Create your account",
      subtitle: "Join CarePoint to book your appointments.",
    },
    confirm: {
      title: "Verify your email",
      subtitle: `Enter the 6-digit code sent to ${email || "your email"}.`,
    },
    forgot: {
      title: "Reset password",
      subtitle: "Enter your account email to receive a reset code.",
    },
    reset: {
      title: "Set new password",
      subtitle: `Enter the code sent to ${email} and choose a new password.`,
    },
    newPassword: {
      title: "Update password",
      subtitle: "Your account requires a new permanent password.",
    },
  };

  const submitLabel: Record<AuthMode, string> = {
    signin: "Sign In",
    signup: "Create Account",
    confirm: "Verify & Continue",
    forgot: "Send Reset Code",
    reset: "Update Password",
    newPassword: "Set Password & Sign In",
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
          <h2>{headingCopy[mode].title}</h2>
          <p>{headingCopy[mode].subtitle}</p>
        </div>

        {(mode === "signin" || mode === "signup") && (
          <div className="auth-tabs">
            <button
              type="button"
              className={mode === "signin" ? "auth-tab active" : "auth-tab"}
              onClick={() => switchMode("signin")}
            >
              Sign In
            </button>

            <button
              type="button"
              className={mode === "signup" ? "auth-tab active" : "auth-tab"}
              onClick={() => switchMode("signup")}
            >
              Create Account
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === "signup" && (
            <>
              <label htmlFor="name">Full Name</label>
              <div className="input-wrapper">
                <User size={18} />
                <input
                  id="name"
                  type="text"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {(mode === "signin" || mode === "signup" || mode === "forgot") && (
            <>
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
            </>
          )}

          {(mode === "signin" || mode === "signup") && (
            <>
              <label htmlFor="password">Password</label>
              <div className="input-wrapper">
                <LockKeyhole size={18} />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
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
            </>
          )}

          {(mode === "confirm" || mode === "reset") && (
            <>
              <label htmlFor="code">Verification Code</label>
              <div className="input-wrapper">
                <KeyRound size={18} />
                <input
                  id="code"
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter 6-digit code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {(mode === "reset" || mode === "newPassword") && (
            <>
              <label htmlFor="newPassword">New Password</label>
              <div className="input-wrapper">
                <LockKeyhole size={18} />
                <input
                  id="newPassword"
                  type={showPassword ? "text" : "password"}
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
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
            </>
          )}

          {mode === "signin" && (
            <div className="forgot-password">
              <button type="button" onClick={() => switchMode("forgot")}>
                Forgot password?
              </button>
            </div>
          )}

          {mode === "confirm" && (
            <div className="auth-helper-row">
              <button
                type="button"
                className="link-btn"
                disabled={submitting}
                onClick={handleResendCode}
              >
                Resend code
              </button>
              <button
                type="button"
                className="link-btn"
                onClick={() => switchMode("signin")}
              >
                Back to Sign In
              </button>
            </div>
          )}

          {(mode === "forgot" || mode === "reset" || mode === "newPassword") && (
            <div className="forgot-password">
              <button type="button" onClick={() => switchMode("signin")}>
                Back to Sign In
              </button>
            </div>
          )}

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          {message && (
            <div className="login-message" role="status">
              {message}
            </div>
          )}

          <button
            type="submit"
            className="primary-btn login-submit"
            disabled={submitting}
          >
            {submitting ? "Please wait..." : submitLabel[mode]}
            <ArrowRight size={17} />
          </button>
        </form>

        {(mode === "signin" || mode === "signup") && (
          <>
            <div className="auth-divider">
              <span>OR CONTINUE WITH</span>
            </div>

            <button
              type="button"
              className="google-btn"
              onClick={handleGoogleLogin}
            >
              <span className="google-letter">G</span>
              Continue with Google
            </button>
          </>
        )}

        <div className="login-bottom">
          <p>CarePoint Appointment Management</p>
          <span>Secured by Amazon Cognito</span>
        </div>
      </div>
    </div>
  );
}

export default Login;
