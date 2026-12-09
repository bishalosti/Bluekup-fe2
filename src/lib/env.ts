/** Typed access to build-time environment variables. */
const raw = import.meta.env;

export const env = {
  apiBaseUrl: (raw.VITE_API_BASE_URL || "https://dlb539tsjv78h.cloudfront.net").replace(/\/+$/, ""),
  cognito: {
    region: raw.VITE_COGNITO_REGION || "",
    userPoolId: raw.VITE_COGNITO_USER_POOL_ID || "",
    clientId: raw.VITE_COGNITO_CLIENT_ID || "",
  },
  /** Dev-only preview mode: sign in as any role, no Cognito, no network. Never enabled in production builds. */
  previewMode: import.meta.env.DEV && raw.VITE_AUTH_MODE === "preview",
  /** Optional contact for demo requests and subscription renewal. */
  supportEmail: raw.VITE_SUPPORT_EMAIL || "",
};

export const cognitoConfigured = Boolean(env.cognito.userPoolId && env.cognito.clientId);
