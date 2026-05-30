const http = require('http')
const crypto = require('crypto')
const { AsyncLocalStorage } = require('async_hooks')

const store = new AsyncLocalStorage()
let cfg = {}
let buf = []

const flush = () => {
  if (!buf.length) return
  const batch = JSON.stringify({ spans: [...buf] })
  buf = []
  try {
    const u = new URL('/v1/spans', cfg.endpoint)
    const req = http.request({ hostname: u.hostname, port: u.port,
      path: u.pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json' } })
    req.on('error', () => {})
    req.write(batch); req.end()
  } catch {}
}

setInterval(flush, 200)

module.exports = {
  init(c) { cfg = { endpoint: 'http://localhost:8081', ...c } },
  middleware() {
    return (req, res, next) => {
      const traceId = req.headers['x-trace-id'] || crypto.randomBytes(16).toString('hex')
      const spanId  = crypto.randomBytes(8).toString('hex')
      const start   = process.hrtime.bigint()
      store.run({ traceId, spanId }, () => {
        res.on('finish', () => {
          buf.push({
            trace_id: traceId, span_id: spanId,
            parent_span_id: req.headers['x-parent-span-id'] || '',
            service_name: cfg.service,
            operation_name: req.method + ' ' + req.path,
            start_time_unix_ns: Date.now() * 1000000,
            duration_ns: Number(process.hrtime.bigint() - start),
            status_code: res.statusCode, error_message: '',
            tags: { 'http.method': req.method, 'http.path': req.path }
          })
        })
        next()
      })
    }
  },
  getHeaders() {
    const ctx = store.getStore() || {}
    return { 'x-trace-id': ctx.traceId || '', 'x-parent-span-id': ctx.spanId || '' }
  }
}
