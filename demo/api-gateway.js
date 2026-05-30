const express = require('express')
const http    = require('http')
const sdk     = require('./sdk')
sdk.init({ service: 'api-gateway' })
const app = express()
app.use(express.json())
app.use(sdk.middleware())

function call(host, port, path, method='GET', body=null, extraHeaders={}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null
    const req  = http.request({ hostname: host, port, path, method,
      headers: { 'Content-Type': 'application/json',
                 ...sdk.getHeaders(), ...extraHeaders }}, res => {
      let raw = ''
      res.on('data', d => raw += d)
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(raw) }) }
        catch { resolve({ status: res.statusCode, body: raw }) }
      })
    })
    req.on('error', reject)
    if (data) req.write(data)
    req.end()
  })
}

app.post('/order', async (req, res) => {
  try {
    await call('localhost', 3002, '/user/123')
    const orderRes = await call('localhost', 3003, '/order', 'POST', { item: 'laptop' })
    await call('localhost', 3004, '/charge', 'POST', { amount: 999 })
    await call('localhost', 3005, '/notify', 'POST', { message: 'confirmed' })
    res.json({ success: true, orderId: orderRes.body.orderId })
  } catch(e) { res.status(500).json({ error: e.message }) }
})
app.get('/health', (_, res) => res.json({ ok: true }))
app.listen(3001, () => console.log('api-gateway :3001'))
