import { Router } from 'express'

// The user application may reach student/test endpoints only. Admin and debug
// routes stay on the author/super-admin services and are never proxied here.
const ALLOWED = [
  ['GET', /^\/$/, false],
  ['GET', /^\/exams$/, false],
  ['GET', /^\/questions\/count$/, false],
  ['GET', /^\/exams\/[A-Za-z0-9_-]+\/blueprint$/, false],
  ['GET', /^\/visitor\/count$/, false],
  ['POST', /^\/visitor\/ping$/, false],
  ['POST', /^\/tests\/(generate|submit|topic|mini|concept-mini)$/, true],
  ['GET', /^\/tests\/[0-9a-f-]{36}(\/solution-pdf)?$/i, true],
  ['GET', /^\/concepts(?:\/[A-Za-z0-9_-]+)?$/, true],
  ['GET', /^\/formulas\/[A-Za-z0-9_-]+$/, true],
  ['GET', /^\/di\/set$/, true],
]

const responseHeaders = (headers = {}) => {
  const out = {}
  for (const name of ['content-type', 'content-disposition', 'cache-control']) {
    if (headers[name]) out[name] = headers[name]
  }
  return out
}

async function forward(req, res, pythonApi) {
  if (!pythonApi) return res.status(503).json({ error: 'Python API proxy is not configured' })
  const path = req.path || '/'
  // The router's preflight middleware already checks this, but keep the check
  // here so future direct callers cannot turn this into an open proxy.
  if (!ALLOWED.some(([method, pattern]) => method === req.method && pattern.test(path))) {
    return res.status(404).json({ error: 'Python endpoint not available through the user API' })
  }
  const headers = {}
  const authorization = req.get('authorization')
  const contentType = req.get('content-type')
  if (authorization) headers.authorization = authorization
  if (contentType) headers['content-type'] = contentType

  try {
    const upstream = await pythonApi.request({
      method: req.method,
      url: path,
      params: req.query,
      data: ['GET', 'HEAD'].includes(req.method) ? undefined : req.body,
      headers,
      responseType: path.endsWith('/solution-pdf') ? 'arraybuffer' : 'json',
      validateStatus: () => true,
    })
    res.status(upstream.status)
    for (const [name, value] of Object.entries(responseHeaders(upstream.headers))) res.set(name, value)
    return res.send(upstream.data)
  } catch {
    return res.status(502).json({ error: 'Python API is temporarily unavailable' })
  }
}

export function pythonRoutes({ auth, pythonApi }) {
  const r = Router()
  r.use((req, res) => {
    const route = ALLOWED.find(([method, pattern]) => method === req.method && pattern.test(req.path || '/'))
    if (!route) return res.status(404).json({ error: 'Python endpoint not available through the user API' })
    if (route[2]) return auth.requireAuth(req, res, () => forward(req, res, pythonApi))
    return forward(req, res, pythonApi)
  })
  return r
}
