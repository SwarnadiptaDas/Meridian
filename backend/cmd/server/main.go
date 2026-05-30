package main

import (
    "log"
    "net/http"
    "os"
    "time"

    "github.com/gorilla/mux"
    "github.com/meridian/backend/internal/anomaly"
    "github.com/meridian/backend/internal/api"
    "github.com/meridian/backend/internal/ingestion"
    "github.com/meridian/backend/internal/tracer"
    "github.com/meridian/backend/internal/metrics"
    "github.com/meridian/backend/internal/chaos"
    "github.com/meridian/backend/internal/otel"
    "github.com/prometheus/client_golang/prometheus/promhttp"
    pb "github.com/meridian/backend/proto"
    "google.golang.org/protobuf/proto"
)

func main() {
  dataDir := "./data"
  os.MkdirAll(dataDir+"/segments", 0755)

  stitcher := tracer.NewStitcher(2*time.Second, dataDir)
  detector := anomaly.NewDetector("", 3.0, 60*time.Second)
  buf      := ingestion.NewRingBuffer()

  onBatch := func(rawSpans [][]byte) {
    var spans []*pb.Span
    for _, raw := range rawSpans {
      var sp pb.Span
      if err := proto.Unmarshal(raw, &sp); err == nil {
        spans = append(spans, &sp)
        durationMs := float64(sp.DurationNs) / 1e6
        detector.Observe(sp.ServiceName, "http.duration_ms", durationMs)
        if sp.StatusCode >= 400 {
          detector.Observe(sp.ServiceName, "error_rate", 1.0)
        } else {
          detector.Observe(sp.ServiceName, "error_rate", 0.0)
        }
      }
    }
    if len(spans) > 0 {
      stitcher.Ingest(spans)
    }
  }

  receiver := ingestion.NewReceiver(buf, onBatch)
  handler := api.NewHandler(stitcher, detector, receiver.Metrics)

  wsHub := api.NewWSHub(func() []*pb.Span {
      return stitcher.RecentSpans(300)
  })
  r := mux.NewRouter()
  handler.Register(r)

  // Simple health endpoint to avoid 404 on root
  r.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
        w.WriteHeader(http.StatusOK)
        w.Write([]byte("Meridian backend is running"))
    })
    r.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
        w.WriteHeader(http.StatusOK)
        w.Write([]byte("OK"))
    })

    r.HandleFunc("/v1/spans", receiver.HandleHTTP).Methods("POST", "OPTIONS")
    r.HandleFunc("/ws/topology", wsHub.HandleWS)
    // Register Prometheus metrics
    metrics.InitMetrics()

    // Chaos endpoint for killing services
    chaosMgr := chaos.NewManager()
    r.HandleFunc("/chaos/kill/{service}", chaosMgr.HandleKill).Methods("POST")

    // OpenTelemetry trace ingestion endpoint
    otelHandler := otel.NewHandler()
    r.HandleFunc("/otel/v1/traces", otelHandler.HandleTraces).Methods("POST")

    // Start Prometheus metrics server on a separate goroutine
    go func() {
        http.Handle("/metrics", promhttp.Handler())
        log.Println("Prometheus metrics endpoint running on :9090")
        if err := http.ListenAndServe(":9090", nil); err != nil {
            log.Printf("Metrics server error: %v", err)
        }
    }()

  log.Println("Meridian backend running on :8081")
  log.Fatal(http.ListenAndServe(":8081", r))
}
