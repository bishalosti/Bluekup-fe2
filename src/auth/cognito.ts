import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserPool,
  type CognitoUserSession,
} from "amazon-cognito-identity-js";
import { env } from "@/lib/env";

/**
 * Thin promise wrapper over amazon-cognito-identity-js.
 * The backend reads role and tenant from `cognito:groups` and `custom:*` claims, which live in the ID token,
 * so the ID token is the Bearer token.
 */

let pool: CognitoUserPool | null = null;
function getPool() {
  if (!pool) {
    if (!env.cognito.userPoolId || !env.cognito.clientId) {
      throw new AuthError("NotConfigured", "Sign-in is not configured. Set the Cognito environment variables.");
    }
    pool = new CognitoUserPool({ UserPoolId: env.cognito.userPoolId, ClientId: env.cognito.clientId });
  }
  return pool;
}

export class AuthError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Friendly messages for Cognito errors (spec 6.1). */
function friendly(err: unknown): AuthError {
  const e = err as { code?: string; name?: string; message?: string };
  const code = e?.code || e?.name || "Unknown";
  const map: Record<string, string> = {
    NotAuthorizedException: "Email or password is incorrect.",
    UserNotFoundException: "Email or password is incorrect.",
    UserNotConfirmedException: "Your account is not confirmed yet. Contact your administrator.",
    PasswordResetRequiredException: "You need to reset your password. Use Forgot password.",
    CodeMismatchException: "That code is not correct. Check the email and try again.",
    ExpiredCodeException: "That code has expired. Request a new one.",
    LimitExceededException: "Too many attempts. Wait a few minutes and try again.",
    TooManyRequestsException: "Too many attempts. Wait a few minutes and try again.",
    InvalidPasswordException: "The password does not meet the requirements.",
    InvalidParameterException: "Some details are not valid. Check and try again.",
    NetworkError: "Cannot reach the sign-in service. Check your connection.",
  };
  if (code === "NotAuthorizedException" && /disabled/i.test(e?.message ?? "")) {
    return new AuthError(code, "This account is disabled. Contact your administrator.");
  }
  return new AuthError(code, map[code] ?? e?.message ?? "Something went wrong. Try again.");
}

export type SignInResult =
  | { kind: "signedIn"; idToken: string }
  | { kind: "newPasswordRequired"; email: string };

/** Held in memory only, between sign-in and the forced password change. */
let pendingChallenge: { user: CognitoUser; email: string } | null = null;
export const getPendingChallenge = () => pendingChallenge;

export function signIn(email: string, password: string): Promise<SignInResult> {
  const user = new CognitoUser({ Username: email.trim(), Pool: getPool() });
  const details = new AuthenticationDetails({ Username: email.trim(), Password: password });
  return new Promise((resolve, reject) => {
    user.authenticateUser(details, {
      onSuccess: (session) => {
        pendingChallenge = null;
        resolve({ kind: "signedIn", idToken: session.getIdToken().getJwtToken() });
      },
      onFailure: (err) => reject(friendly(err)),
      newPasswordRequired: () => {
        pendingChallenge = { user, email: email.trim() };
        resolve({ kind: "newPasswordRequired", email: email.trim() });
      },
    });
  });
}

export function completeNewPassword(newPassword: string): Promise<string> {
  const challenge = pendingChallenge;
  if (!challenge) return Promise.reject(new AuthError("NoChallenge", "Your sign-in session expired. Sign in again."));
  return new Promise((resolve, reject) => {
    challenge.user.completeNewPasswordChallenge(newPassword, {}, {
      onSuccess: (session) => {
        pendingChallenge = null;
        resolve(session.getIdToken().getJwtToken());
      },
      onFailure: (err) => reject(friendly(err)),
    });
  });
}

export function forgotPassword(email: string): Promise<void> {
  const user = new CognitoUser({ Username: email.trim(), Pool: getPool() });
  return new Promise((resolve, reject) => {
    user.forgotPassword({ onSuccess: () => resolve(), onFailure: (err) => reject(friendly(err)), inputVerificationCode: () => resolve() });
  });
}

export function confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void> {
  const user = new CognitoUser({ Username: email.trim(), Pool: getPool() });
  return new Promise((resolve, reject) => {
    user.confirmPassword(code.trim(), newPassword, { onSuccess: () => resolve(), onFailure: (err) => reject(friendly(err)) });
  });
}

function currentSession(): Promise<{ user: CognitoUser; session: CognitoUserSession } | null> {
  const user = getPool().getCurrentUser();
  if (!user) return Promise.resolve(null);
  return new Promise((resolve) => {
    // getSession refreshes silently with the refresh token when the ID token has expired.
    user.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session?.isValid()) resolve(null);
      else resolve({ user, session });
    });
  });
}

/** Returns a valid ID token, refreshing silently when needed; null when the session cannot be restored. */
export async function getIdToken(): Promise<string | null> {
  const current = await currentSession();
  return current ? current.session.getIdToken().getJwtToken() : null;
}

/** Forces a refresh (used after a 401). Returns null if the refresh token is no longer valid. */
export async function refreshIdToken(): Promise<string | null> {
  const current = await currentSession();
  if (!current) return null;
  const refreshToken = current.session.getRefreshToken();
  return new Promise((resolve) => {
    current.user.refreshSession(refreshToken, (err: Error | null, session: CognitoUserSession | null) => {
      resolve(err || !session ? null : session.getIdToken().getJwtToken());
    });
  });
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  const current = await currentSession();
  if (!current) throw new AuthError("NoSession", "Your session has expired. Sign in again.");
  return new Promise((resolve, reject) => {
    current.user.changePassword(oldPassword, newPassword, (err) => (err ? reject(friendly(err)) : resolve()));
  });
}

export function signOut() {
  pendingChallenge = null;
  try {
    getPool().getCurrentUser()?.signOut();
  } catch {
    /* not configured: nothing to sign out of */
  }
}
