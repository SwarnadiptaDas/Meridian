const http = require('http')

const RATE_PER_SEC = 5       // requests per second
const BURST_SIZE   = 3       // concurrent requests per tick
const INTERVAL_MS  = Math.round(1000 / RATE_PER_SEC)

let sent = 0, success = 0, errors = 0

function fire() {
  for (let i = 0; i < BURST_SIZE; i++) {
    const req = http.request({
      hostname: 'localhost', port: 3001,
      path: '/order', method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, res => {
      sent++
      if (res.statusCode < 400) success++
      else errors++
    })
    req.on('error', () => { sent++; errors++ })
    req.write('{}')
    req.end()
  }
}

setInterval(fire, INTERVAL_MS)

setInterval(() => {
  const rps = (sent / (process.uptime())).toFixed(1)
  console.log(`[loadgen] sent=${sent} ok=${success} err=${errors} rps=${rps}`)
}, 5000)

console.log(`Meridian load generator: ${RATE_PER_SEC * BURST_SIZE} req/s → http://localhost:3001/order`)
