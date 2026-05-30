package metrics

import (
    "github.com/prometheus/client_golang/prometheus"
)

// Define metrics
var (
    RingBufferUtilization = prometheus.NewGauge(prometheus.GaugeOpts{
        Name: "ring_buffer_utilization_percent",
        Help: "Ring buffer utilization percentage",
    })
    SpansIngested = prometheus.NewCounter(prometheus.CounterOpts{
        Name: "spans_ingested_total",
        Help: "Total number of spans ingested",
    })
    TracesSampled = prometheus.NewCounterVec(prometheus.CounterOpts{
        Name: "traces_sampled_total",
        Help: "Total sampled traces with reason label",
    }, []string{"reason"})
    TracesDropped = prometheus.NewCounter(prometheus.CounterOpts{
        Name: "traces_dropped_total",
        Help: "Total number of dropped traces",
    })
    SamplerDropRate = prometheus.NewGauge(prometheus.GaugeOpts{
        Name: "sampler_drop_rate_percent",
        Help: "Sampler drop rate percentage",
    })
    AnomalyDetected = prometheus.NewCounterVec(prometheus.CounterOpts{
        Name: "anomaly_detected_total",
        Help: "Number of anomalies detected per service",
    }, []string{"service"})
    WebsocketPushLatency = prometheus.NewHistogram(prometheus.HistogramOpts{
        Name:    "websocket_push_latency_seconds",
        Help:    "Latency of websocket push operations",
        Buckets: prometheus.DefBuckets,
    })
)

func InitMetrics() {
    prometheus.MustRegister(
        RingBufferUtilization,
        SpansIngested,
        TracesSampled,
        TracesDropped,
        SamplerDropRate,
        AnomalyDetected,
        WebsocketPushLatency,
    )
}
