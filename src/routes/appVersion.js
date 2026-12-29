import { Router } from 'express'

/* GET /api/public/app-version — public (no sign-in).
   Tells the Android app which version is the newest and which is the oldest still allowed, so it can show
   "Update available" (older than latest: Update / Later) or "Update required" (older than minimum: must update).
   Values come from the server settings (APP_LATEST_VERSION, APP_MIN_VERSION, APP_STORE_URL, APP_UPDATE_NOTES),
   so a release only needs those settings changed — no new app build. Unset → nulls → the app shows nothing. */
const VERSION = /^\d+(\.\d+){0,3}$/            // 1 · 1.2 · 1.2.3 · 1.2.3.4 (the app's versionName)
const clean = (v) => (VERSION.test(String(v || '').trim()) ? String(v).trim() : null)

export function appVersionRoutes({ config }) {
  const r = Router()
  r.get('/', (_req, res) => {
    const a = config.app || {}
    res.set('Cache-Control', 'no-store')
    res.json({
      latest: clean(a.latestVersion),
      minimum: clean(a.minVersion),
      storeUrl: a.storeUrl || null,
      notes: a.notes ? String(a.notes).slice(0, 300) : null,
    })
  })
  return r
}
