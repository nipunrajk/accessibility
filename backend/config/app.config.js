/**
 * Application Configuration
 * Server and application-level settings
 */

export const appConfig = {
  // Server Configuration
  server: {
    port: process.env.PORT || 3001,
    env: process.env.NODE_ENV || "development",
    frontendUrl: process.env.FRONTEND_URL || "http://localhost:5176",
  },

  // Request Configuration
  request: {
    sizeLimit: "10mb",
    timeout: 60000, // 60 seconds
  },

  // CORS Configuration
  cors: {
    origin: [
      process.env.FRONTEND_URL,
      "http://localhost:5176",
      "http://localhost:5177",
      "http://localhost:5173",
    ].filter(Boolean),
    credentials: true,
  },

  // Analysis Configuration
  analysis: {
    maxPages: parseInt(process.env.MAX_PAGES_TO_SCAN) || 10,
    timeout: 60000, // 60 seconds
    lighthouseTimeout: 90000, // 90 seconds
  },

  // Puppeteer Configuration
  puppeteer: {
    headless: "new",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--disable-gpu",
      "--window-size=1920x1080",
      "--disable-web-security",
      "--disable-features=IsolateOrigins,site-per-process",
    ],
    waitUntil: "networkidle0",
    defaultTimeout: 30000,
  },

  // GitHub Configuration
  github: {
    apiBaseUrl: "https://api.github.com",
    minTokenLength: 10,
  },

  // Supabase Auth (used by requireAuth middleware)
  supabase: {
    // Strict JWT verification is on in production (unless AUTH_REQUIRED=false)
    // or whenever AUTH_REQUIRED=true. Otherwise the API runs in Local Guest Mode.
    authRequired:
      process.env.AUTH_REQUIRED === "true" ||
      (process.env.NODE_ENV === "production" &&
        process.env.AUTH_REQUIRED !== "false"),
    url: process.env.SUPABASE_URL || "",
    anonKey:
      process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      "",
  },
};

export default appConfig;
