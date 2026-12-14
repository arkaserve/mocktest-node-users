import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { makeAuth } from './middleware/auth.js'
import { meRoutes } from './routes/me.js'
import { authRoutes } from './routes/auth.js'
import { studentRoutes, publicRoutes } from './routes/student.js'
import { pythonRoutes } from './routes/python.js'
import { appVersionRoutes } from './routes/appVersion.js'
import { AccessError } from './services/accessStore.js'
import { log } from './lib/log.js'

/**
 * Build the Express app. Dependencies are injected so tests can use fakes:
 *   store   — access store (Supabase-backed in production)
 *   mainApi — axios client for the existing MockTest API (or null if not configured)
 *   config  — loadConfig() result
 *   missing — list of missing env settings (shown by /health)
 */
export function createApp({ store, subscriptions = null, authService = null, students = null, payments = null, mainApi, pythonApi = null, caApi = null, config, missing = [] }) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(helmet())
  app.use(cors({
    origin: (origin, cb) => cb(null, !origin || config.allowedOrigins.includes(origin)),
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  }))
  app.use(express.json({
    limit: '4mb',
    // keep the raw body for the Cashfree webhook signature check
    verify: (req, _res, buf) => { if (req.originalUrl.startsWith('/api/payments/cashfree/webhook')) req.rawBody = buf.toString('utf8') },
  }))   // big test results (result_json); Vercel's request limit is 4.5 MB
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }))

  app.get('/health', (_req, res) => res.json({ ok: true, service: 'mocktest-node-users', missingConfig: missing }))

  app.use('/api/public/app-version', appVersionRoutes({ config }))   // Android app update prompt (settings only, no database)

  if (!store) {
    app.use('/api', (_req, res) => res.status(503).json({ error: `Admin server not configured: ${missing.join(', ')}` }))
  } else {
    const auth = makeAuth(store)
    app.use('/api/python', pythonRoutes({ auth, pythonApi }))
    app.use('/api/auth', authRoutes({ store, config, authService, auth }))   // sign-in, session, passwords, Google/Apple
    app.use('/api/me', meRoutes({ auth, store }))
    if (students) app.use('/api/me', studentRoutes({ auth, students }))      // website data (own rows only)
    if (students) app.use('/api/public', publicRoutes({ students }))
  }

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }))

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof AccessError) return res.status(err.status).json({ error: err.message })
    if (err?.response) {                       // error response from the existing API → relay it
      return res.status(err.response.status).json(err.response.data ?? { error: 'Upstream error' })
    }
    // An upstream server (main API / question-generation server) did not answer at all
    if (err?.isAxiosError && !err.response) {
      const ca = /\/(run-ca|ca-status|ca-log)$/.test(req.path)
      log('upstream.unreachable', { path: req.path, code: err.code })
      return res.status(502).json({ error: ca ? 'Could not reach the question-generation server (CA_API_URL) — it is offline or its port is blocked' : 'Could not reach the MockTest API — please try again' })
    }
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File too large — max 20MB' })
    log('error', { path: req.path, message: err?.message })
    res.status(500).json({ error: 'Server error' })
  })

  return app
}
