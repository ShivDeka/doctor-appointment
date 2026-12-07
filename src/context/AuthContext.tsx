import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";
import {
  confirmResetPassword,
  confirmSignIn,
  confirmSignUp,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from "aws-amplify/auth";
import type { User, UserRole } from "../types";

export type SignInResult =
  | { status: "SIGNED_IN" }
  | { status: "CONFIRM_SIGN_UP" }
  | { status: "NEW_PASSWORD_REQUIRED" };

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInUser: (email: string, password: string) => Promise<SignInResult>;
  completeNewPassword: (newPassword: string) => Promise<void>;
  signUpUser: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ needsConfirmation: boolean }>;
  confirmSignUpUser: (email: string, code: string) => Promise<void>;
  resendCode: (email: string) => Promise<void>;
  startPasswordReset: (email: string) => Promise<void>;
  finishPasswordReset: (
    email: string,
    code: string,
    newPassword: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  hasRole: (role: UserRole) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function resolveUserRole(
  groups: unknown,
  customRole?: string
): UserRole {
  const normalizedGroups = Array.isArray(groups)
    ? groups.map((g) => String(g).toLowerCase())
    : [];

  if (normalizedGroups.includes("admin")) return "admin";
  if (normalizedGroups.includes("doctor")) return "doctor";
  if (normalizedGroups.includes("patient")) return "patient";

  if (customRole) {
    const lower = customRole.toLowerCase();
    if (lower === "admin" || lower === "doctor" || lower === "patient") {
      return lower;
    }
  }

  return "patient";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAuthenticatedUser = useCallback(async (): Promise<User | null> => {
    try {
      const currentUser = await getCurrentUser();
      const [session, attributes] = await Promise.all([
        fetchAuthSession(),
        fetchUserAttributes(),
      ]);

      const idTokenPayload = session.tokens?.idToken?.payload;
      const groups = idTokenPayload?.["cognito:groups"];
      const customRole =
        typeof attributes["custom:role"] === "string"
          ? attributes["custom:role"]
          : undefined;

      const email =
        attributes.email ?? currentUser.signInDetails?.loginId ?? "";
      const name =
        attributes.name ?? (email ? email.split("@")[0] : "CarePoint User");

      return {
        userId: currentUser.userId,
        name,
        email,
        role: resolveUserRole(groups, customRole),
      };
    } catch {
      return null;
    }
  }, []);

  const loadAuthenticatedUser = useCallback(async () => {
    const resolvedUser = await fetchAuthenticatedUser();
    setUser(resolvedUser);
    setLoading(false);
  }, [fetchAuthenticatedUser]);

  useEffect(() => {
    let active = true;
    fetchAuthenticatedUser().then((resolvedUser) => {
      if (!active) return;
      setUser(resolvedUser);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchAuthenticatedUser]);

  const signInUser = async (
    email: string,
    password: string
  ): Promise<SignInResult> => {
    const result = await signIn({
      username: email.trim(),
      password,
    });

    if (result.isSignedIn) {
      await loadAuthenticatedUser();
      return { status: "SIGNED_IN" };
    }

    const step = result.nextStep.signInStep;
    if (step === "CONFIRM_SIGN_UP") {
      return { status: "CONFIRM_SIGN_UP" };
    }
    if (step === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") {
      return { status: "NEW_PASSWORD_REQUIRED" };
    }

    throw new Error(`Additional authentication step required: ${step}`);
  };

  const completeNewPassword = async (newPassword: string) => {
    const result = await confirmSignIn({ challengeResponse: newPassword });
    if (!result.isSignedIn) {
      throw new Error(
        `Additional authentication step required: ${result.nextStep.signInStep}`
      );
    }
    await loadAuthenticatedUser();
  };

  const signUpUser = async (
    name: string,
    email: string,
    password: string
  ) => {
    const normalizedEmail = email.trim();
    const result = await signUp({
      username: normalizedEmail,
      password,
      options: {
        userAttributes: {
          email: normalizedEmail,
          name: name.trim(),
        },
      },
    });

    return {
      needsConfirmation: !result.isSignUpComplete,
    };
  };

  const confirmSignUpUser = async (email: string, code: string) => {
    await confirmSignUp({
      username: email.trim(),
      confirmationCode: code.trim(),
    });
  };

  const resendCode = async (email: string) => {
    await resendSignUpCode({ username: email.trim() });
  };

  const startPasswordReset = async (email: string) => {
    await resetPassword({ username: email.trim() });
  };

  const finishPasswordReset = async (
    email: string,
    code: string,
    newPassword: string
  ) => {
    await confirmResetPassword({
      username: email.trim(),
      confirmationCode: code.trim(),
      newPassword,
    });
  };

  const logout = async () => {
    await signOut();
    setUser(null);
  };

  const getIdToken = async (): Promise<string | null> => {
    try {
      const session = await fetchAuthSession();
      return session.tokens?.idToken?.toString() ?? null;
    } catch {
      return null;
    }
  };

  const hasRole = (role: UserRole) => user?.role === role;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signInUser,
        completeNewPassword,
        signUpUser,
        confirmSignUpUser,
        resendCode,
        startPasswordReset,
        finishPasswordReset,
        logout,
        getIdToken,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
