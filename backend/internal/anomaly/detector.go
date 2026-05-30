package anomaly

import (
  "bytes"
  "encoding/json"
  "math"
  "net/http"
  "sync"
  "time"

  "github.com/meridian/backend/internal/metrics"
)

type EWMA struct {
  Alpha   float64
  current float64
  count   int
}

func (e *EWMA) Update(v float64) float64 {
  if e.count == 0 {
    e.current = v
  } else {
    e.current = e.Alpha*v + (1-e.Alpha)*e.current
  }
  e.count++
  return e.current
}

type ZScoreDetector struct {
  window    [100]float64
  pos       int
  full      bool
  Threshold float64
}

func (z *ZScoreDetector) Score(v float64) float64 {
  z.window[z.pos%100] = v
  z.pos++
  if z.pos >= 100 {
    z.full = true
  }
  n := z.pos
  if z.full {
    n = 100
  }
  if n < 2 {
    return 0
  }
  var sum float64
  for i := 0; i < n; i++ {
    sum += z.window[i]
  }
  mean := sum / float64(n)
  var variance float64
  for i := 0; i < n; i++ {
    d := z.window[i] - mean
    variance += d * d
  }
  stddev := math.Sqrt(variance / float64(n))
  if stddev == 0 {
    return 0
  }
  return math.Abs((v - mean) / stddev)
}

type Alert struct {
  ID         string    `json:"id"`
  Service    string    `json:"service"`
  MetricName string    `json:"metric_name"`
  Value      float64   `json:"value"`
  Baseline   float64   `json:"baseline"`
  ZScore     float64   `json:"z_score"`
  Timestamp  time.Time `json:"timestamp"`
  Message    string    `json:"message"`
}

type monitor struct {
  ewma        *EWMA
  zscore      *ZScoreDetector
  lastAlertAt time.Time
  cooldown    time.Duration
}

type Detector struct {
  mu       sync.RWMutex
  monitors map[string]*monitor
  alerts   [100]*Alert
  alertPos int
  alertMu  sync.RWMutex
  webhook  string
  cooldown time.Duration
  threshold float64
}

func NewDetector(webhook string, threshold float64, cooldown time.Duration) *Detector {
  return &Detector{
    monitors:  make(map[string]*monitor),
    webhook:   webhook,
    threshold: threshold,
    cooldown:  cooldown,
  }
}

func (d *Detector) Observe(service, metric string, value float64) {
  key := service + ":" + metric
  d.mu.Lock()
  m, ok := d.monitors[key]
  if !ok {
    m = &monitor{
      ewma:     &EWMA{Alpha: 0.1},
      zscore:   &ZScoreDetector{Threshold: d.threshold},
      cooldown: d.cooldown,
    }
    d.monitors[key] = m
  }
  d.mu.Unlock()

  // Update EWMA and Z‑Score
  baseline := m.ewma.Update(value)
  score := m.zscore.Score(value)

  // If the score exceeds the threshold, create an alert
  if score > d.threshold {
    alert := &Alert{
      Service:    service,
      MetricName: metric,
      Value:      value,
      Baseline:   baseline,
      ZScore:     score,
      Timestamp:  time.Now(),
      Message:    "Anomaly detected",
    }
    d.alertMu.Lock()
    d.alerts[d.alertPos%100] = alert
    d.alertPos++
    d.alertMu.Unlock()
    // Increment metric for anomaly detection per service
    metrics.AnomalyDetected.WithLabelValues(service).Inc()
    if d.webhook != "" {
      go d.sendWebhook(alert)
    }
  }
}

func (d *Detector) sendWebhook(a *Alert) {
  body, _ := json.Marshal(map[string]string{
    "text": "🚨 Meridian Alert: " + a.Service + " " + a.MetricName,
  })
  http.Post(d.webhook, "application/json", bytes.NewReader(body))
}

func (d *Detector) RecentAlerts(n int) []*Alert {
  d.alertMu.RLock()
  defer d.alertMu.RUnlock()
  var out []*Alert
  for i := d.alertPos - 1; i >= 0 && len(out) < n; i-- {
    a := d.alerts[i%100]
    if a != nil {
      out = append(out, a)
    }
  }
  return out
}
