const BASE = 'http://localhost:8081'

export const api = {
  getTraces: (limit = 100) =>
    fetch(`${BASE}/api/traces?limit=${limit}&_t=${Date.now()}`).then(r => r.json()),
  getTrace: (id: string) =>
    fetch(`${BASE}/api/traces/${id}?_t=${Date.now()}`).then(r => r.json()),
  getServices: () =>
    fetch(`${BASE}/api/services?_t=${Date.now()}`).then(r => r.json()),
  getAlerts: (limit = 20) =>
    fetch(`${BASE}/api/alerts?limit=${limit}&_t=${Date.now()}`).then(r => r.json()),
  getTopology: () =>
    fetch(`${BASE}/api/topology?_t=${Date.now()}`).then(r => r.json()),
  getPrometheus: () =>
    fetch(`${BASE}/metrics?_t=${Date.now()}`).then(r => r.text()),
}
