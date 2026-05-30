package api

import (
  "encoding/json"
  "net/http"
  "sort"
  "strconv"

  "github.com/gorilla/mux"
  "github.com/meridian/backend/internal/anomaly"
  "github.com/meridian/backend/internal/tracer"
  pb "github.com/meridian/backend/proto"
)

type Handler struct {
  stitcher *tracer.Stitcher
  detector *anomaly.Detector
  metrics  func() map[string]int64
}

func NewHandler(s *tracer.Stitcher, d *anomaly.Detector, m func() map[string]int64) *Handler {
  return &Handler{stitcher: s, detector: d, metrics: m}
}

func cors(next http.HandlerFunc) http.HandlerFunc {
  return func(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Access-Control-Allow-Origin", "*")
    w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
    if r.Method == "OPTIONS" {
      w.WriteHeader(200)
      return
    }
    next(w, r)
  }
}

func writeJSON(w http.ResponseWriter, v any) {
  w.Header().Set("Content-Type", "application/json")
  json.NewEncoder(w).Encode(v)
}

func (h *Handler) Register(r *mux.Router) {
  r.HandleFunc("/api/traces", cors(h.listTraces)).Methods("GET", "OPTIONS")
  r.HandleFunc("/api/traces/{traceId}", cors(h.getTrace)).Methods("GET", "OPTIONS")
  r.HandleFunc("/api/services", cors(h.listServices)).Methods("GET", "OPTIONS")
  r.HandleFunc("/api/alerts", cors(h.listAlerts)).Methods("GET", "OPTIONS")
  r.HandleFunc("/api/topology", cors(h.getTopology)).Methods("GET", "OPTIONS")
  r.HandleFunc("/metrics", cors(h.promMetrics)).Methods("GET")
}

func (h *Handler) listTraces(w http.ResponseWriter, r *http.Request) {
  limit := 100
  if l := r.URL.Query().Get("limit"); l != "" {
    if n, err := strconv.Atoi(l); err == nil {
      limit = n
    }
  }
  summaries := h.stitcher.ListSummaries(limit)
  writeJSON(w, map[string]any{"traces": summaries})
}

func (h *Handler) getTrace(w http.ResponseWriter, r *http.Request) {
  traceId := mux.Vars(r)["traceId"]
  tree, ok := h.stitcher.GetTrace(traceId)
  if !ok {
    http.Error(w, "not found", 404)
    return
  }
  writeJSON(w, tree)
}

func (h *Handler) listServices(w http.ResponseWriter, r *http.Request) {
  spans := h.stitcher.RecentSpans(3600)
  svcMap := map[string]bool{}
  for _, sp := range spans {
    svcMap[sp.ServiceName] = true
  }
  var services []string
  for svc := range svcMap {
    services = append(services, svc)
  }
  sort.Strings(services)
  writeJSON(w, map[string]any{"services": services})
}

func (h *Handler) listAlerts(w http.ResponseWriter, r *http.Request) {
  limit := 20
  if l := r.URL.Query().Get("limit"); l != "" {
    if n, err := strconv.Atoi(l); err == nil {
      limit = n
    }
  }
  alerts := h.detector.RecentAlerts(limit)
  writeJSON(w, map[string]any{"alerts": alerts})
}

func (h *Handler) getTopology(w http.ResponseWriter, r *http.Request) {
  spans := h.stitcher.RecentSpans(300)
  writeJSON(w, computeTopology(spans))
}

func computeTopology(spans []*pb.Span) map[string]any {
  type nodeStats struct {
    total    int
    errors   int
    durations []float64
  }
  type edgeKey struct{ src, dst string }
  type edgeStats struct {
    count    int
    durations []float64
  }

  nodes := map[string]*nodeStats{}
  edges := map[edgeKey]*edgeStats{}
  spanMap := map[string]*pb.Span{}

  for _, sp := range spans {
    spanMap[sp.SpanId] = sp
    if nodes[sp.ServiceName] == nil {
      nodes[sp.ServiceName] = &nodeStats{}
    }
    nodes[sp.ServiceName].total++
    nodes[sp.ServiceName].durations = append(
      nodes[sp.ServiceName].durations,
      float64(sp.DurationNs)/1e6,
    )
    if sp.StatusCode >= 400 || sp.ErrorMessage != "" {
      nodes[sp.ServiceName].errors++
    }
  }

  for _, sp := range spans {
    if sp.ParentSpanId != "" {
      if parent, ok := spanMap[sp.ParentSpanId]; ok {
        if parent.ServiceName != sp.ServiceName {
          key := edgeKey{parent.ServiceName, sp.ServiceName}
          if edges[key] == nil {
            edges[key] = &edgeStats{}
          }
          edges[key].count++
          edges[key].durations = append(edges[key].durations, float64(sp.DurationNs)/1e6)
        }
      }
    }
  }

  p99 := func(ds []float64) float64 {
    if len(ds) == 0 {
      return 0
    }
    sorted := make([]float64, len(ds))
    copy(sorted, ds)
    sort.Float64s(sorted)
    idx := int(float64(len(sorted)) * 0.99)
    if idx >= len(sorted) {
      idx = len(sorted) - 1
    }
    return sorted[idx]
  }

  var nodeList []map[string]any
  for svc, stats := range nodes {
    errorRate := 0.0
    if stats.total > 0 {
      errorRate = float64(stats.errors) / float64(stats.total)
    }
    nodeList = append(nodeList, map[string]any{
      "id":             svc,
      "service":        svc,
      "errorRate":      errorRate,
      "requestsPerSec": float64(stats.total) / 60.0,
      "p99LatencyMs":   p99(stats.durations),
    })
  }

  var edgeList []map[string]any
  for key, stats := range edges {
    edgeList = append(edgeList, map[string]any{
      "source":         key.src,
      "target":         key.dst,
      "requestsPerSec": float64(stats.count) / 60.0,
      "p99LatencyMs":   p99(stats.durations),
    })
  }

  if nodeList == nil {
    nodeList = []map[string]any{}
  }
  if edgeList == nil {
    edgeList = []map[string]any{}
  }

  return map[string]any{"nodes": nodeList, "edges": edgeList}
}

func (h *Handler) promMetrics(w http.ResponseWriter, r *http.Request) {
  m := h.metrics()
  w.Header().Set("Content-Type", "text/plain")
  for k, v := range m {
    w.Write([]byte("meridian_" + k + " " + strconv.FormatInt(v, 10) + "\n"))
  }
}
