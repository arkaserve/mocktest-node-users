import 'dotenv/config'

const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean)

export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT) || 4004,
    supabaseUrl: env.SUPABASE_URL || '',
    // Secret (server-only) key: new Supabase name SUPABASE_SECRET_KEY (sb_secret_…);
    // SUPABASE_SERVICE_ROLE_KEY still accepted for older setups.
    supabaseServiceRoleKey: env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '',
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY || '',   // user-facing sign-in (login, refresh, reset, Google/Apple)
    // Random secret that seals the Google/Apple sign-in state and the 60-second sign-in code. Without it,
    // Google/Apple sign-in through the server is off (email + password still works).
    authStateSecret: env.AUTH_STATE_SECRET || '',
    // Cashfree payment gateway (server-only). Payments are off when the keys are missing (website and app show "payments unavailable").
    cashfree: { appId: env.CASHFREE_APP_ID || '', secret: env.CASHFREE_SECRET_KEY || '', env: (env.CASHFREE_ENV || 'sandbox').trim().toLowerCase() },
    supabaseJwksUrl: env.SUPABASE_JWKS_URL || '',                  // not used yet (local JWT verification later)
    superAdminEmails: list(env.SUPER_ADMIN_EMAILS).map((e) => e.toLowerCase()),
    // Public address of this server as browsers see it, e.g. https://api.arkaserve.com/users (the proxy strips /users).
    // Used for the Google/Apple return address and cookie path. Empty → taken from the request (local runs).
    publicUrl: (env.PUBLIC_URL || '').trim().replace(/\/+$/, ''),
    allowedOrigins: list(env.ALLOWED_ORIGINS || 'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003,http://localhost:3004'),
    mainApiUrl: (env.MAIN_API_URL || '').replace(/\/+$/, ''),
    mainApiAdminKey: env.MAIN_API_ADMIN_KEY || '',
    // Student-facing Python API. This client deliberately has no admin key;
    // each request carries the user's verified Supabase access token instead.
    pythonApiUrl: (env.PYTHON_API_URL || '').replace(/\/+$/, ''),
    // Current Affairs / question-generation server (run-ca, ca-status, ca-log). Defaults to the main API.
    caApiUrl: (env.CA_API_URL || env.MAIN_API_URL || '').replace(/\/+$/, ''),
    caApiAdminKey: env.CA_API_ADMIN_KEY || env.MAIN_API_ADMIN_KEY || '',
    // Users & Subscriptions: changes to the `subscriptions` table are OFF unless this is exactly "true".
    allowSubscriptionWrites: String(env.ALLOW_SUBSCRIPTION_WRITES || '').trim().toLowerCase() === 'true',
    // Android app update prompt (GET /api/public/app-version). Optional: unset = no prompt.
    app: {
      latestVersion: (env.APP_LATEST_VERSION || '').trim(),   // newest app versionName, e.g. 1.1 → older apps see "Update available"
      minVersion: (env.APP_MIN_VERSION || '').trim(),         // oldest allowed versionName → older apps must update
      storeUrl: (env.APP_STORE_URL || 'https://play.google.com/store/apps/details?id=com.arkaserve.prep').trim(),
      notes: (env.APP_UPDATE_NOTES || '').trim(),             // optional one line shown in the prompt
    },
  }
}

/** Which required settings are missing (reported by /health; secrets themselves are never returned). */
export function missingConfig(config) {
  const missing = []
  if (!config.supabaseUrl) missing.push('SUPABASE_URL')
  if (!config.supabaseServiceRoleKey) missing.push('SUPABASE_SECRET_KEY')
  if (!config.supabasePublishableKey) missing.push('SUPABASE_PUBLISHABLE_KEY')
  if (!config.authStateSecret) missing.push('AUTH_STATE_SECRET')
  if (!config.pythonApiUrl) missing.push('PYTHON_API_URL')
  return missing
}
