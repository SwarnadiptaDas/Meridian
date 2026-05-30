package tracer

import (
  "encoding/json"
  "log"
  "math/rand"
  "os"
  "sort"
  "sync"
  "sync/atomic"
  "time"

  "github.com/meridian/backend/internal/metrics"
  pb "github.com/meridian/backend/proto"
)

type TraceNode struct {
  Span     *pb.Span   `json:"span"`
  Children []*TraceNode `json:"children"`
}

type TraceTree struct {
  TraceId   string      `json:"trace_id"`
  RootSpan  *TraceNode  `json:"root_span"`
  AllSpans  []*pb.Span  `json:"all_spans"`
  StartTime int64       `json:"start_time"`
  Duration  int64       `json:"duration"`
  Services  []string    `json:"services"`
  ErrorRate float64     `json:"error_rate"`
}

type TraceSummary struct {
  TraceId     string  `json:"trace_id"`
  RootService string  `json:"root_service"`
  DurationMs  float64 `json:"duration_ms"`
  SpanCount   int     `json:"span_count"`
  HasError    bool    `json:"has_error"`
  StartTime   int64   `json:"start_time"`
}

type traceEntry struct {
  spans    []*pb.Span
  lastSeen time.Time
}

type Stitcher struct {
  mu        sync.RWMutex
  traces    map[string]*traceEntry
  completed [1000]*TraceTree
  compPos   int
  compMu    sync.RWMutex
  timeout   time.Duration
  tracesFile string
  
  // Sampling stats
  droppedCount int64
  keptCount    int64
}

func NewStitcher(timeout time.Duration, dataDir string) *Stitcher {
  s := &Stitcher{
    traces:     make(map[string]*traceEntry),
    timeout:    timeout,
    tracesFile: dataDir + "/traces.jsonl",
  }
  go s.reap()
  return s
}

func (s *Stitcher) Ingest(spans []*pb.Span) {
  s.mu.Lock()
  defer s.mu.Unlock()
  for _, span := range spans {
    if s.traces[span.TraceId] == nil {
      s.traces[span.TraceId] = &traceEntry{}
    }
    s.traces[span.TraceId].spans = append(s.traces[span.TraceId].spans, span)
    s.traces[span.TraceId].lastSeen = time.Now()
  }
}

func (s *Stitcher) reap() {
  ticker := time.NewTicker(500 * time.Millisecond)
  for range ticker.C {
    s.mu.Lock()
    var ready []string
    for id, entry := range s.traces {
      if time.Since(entry.lastSeen) > s.timeout {
        ready = append(ready, id)
      }
    }
    var toProcess []*traceEntry
    for _, id := range ready {
      toProcess = append(toProcess, s.traces[id])
      delete(s.traces, id)
    }
    s.mu.Unlock()

    for _, entry := range toProcess {
      tree := s.buildTree(entry.spans)
      if tree == nil {
        continue
      }

      // Tail-Based Sampling Logic
      keep := false
      reason := "healthy"
      
      // 1. Always keep traces with errors
      if tree.ErrorRate > 0 {
        keep = true
        reason = "error"
      } else if tree.Duration > 500*1e6 { // 2. Always keep slow traces (>500ms)
        keep = true
        reason = "slow"
      } else if rand.Float64() < 0.05 { // 3. Keep 5% of normal traces
        keep = true
        reason = "sampled"
      }

      if keep {
        atomic.AddInt64(&s.keptCount, 1)
        metrics.TracesSampled.WithLabelValues(reason).Inc()
        s.compMu.Lock()
        s.completed[s.compPos%1000] = tree
        s.compPos++
        s.compMu.Unlock()
        s.appendToFile(tree)
      } else {
        atomic.AddInt64(&s.droppedCount, 1)
        metrics.TracesDropped.Inc()
      }
    }
    
    // Log stats occasionally and update Gauge
    kept := atomic.LoadInt64(&s.keptCount)
    dropped := atomic.LoadInt64(&s.droppedCount)
    total := kept + dropped
    if total > 0 {
       dropRate := float64(dropped) / float64(total) * 100.0
       metrics.SamplerDropRate.Set(dropRate)
       if total%100 == 0 {
          log.Printf("[Sampler] Kept: %d, Dropped: %d (%.1f%% reduction in storage)", kept, dropped, dropRate)
       }
    }
  }
}

func (s *Stitcher) buildTree(spans []*pb.Span) *TraceTree {
  if len(spans) == 0 {
    return nil
  }

  // find root
  var root *pb.Span
  for _, sp := range spans {
    if sp.ParentSpanId == "" {
      root = sp
      break
    }
  }
  if root == nil {
    root = spans[0]
    for _, sp := range spans {
      if sp.StartTimeUnixNs < root.StartTimeUnixNs {
        root = sp
      }
    }
  }

  // build node map
  nodes := map[string]*TraceNode{}
  for _, sp := range spans {
    nodes[sp.SpanId] = &TraceNode{Span: sp}
  }

  // attach children
  for _, sp := range spans {
    if sp.ParentSpanId != "" {
      if parent, ok := nodes[sp.ParentSpanId]; ok {
        parent.Children = append(parent.Children, nodes[sp.SpanId])
      }
    }
  }

  // collect unique services
  svcMap := map[string]bool{}
  var errorCount int
  for _, sp := range spans {
    svcMap[sp.ServiceName] = true
    if sp.StatusCode >= 400 || sp.ErrorMessage != "" {
      errorCount++
    }
  }
  var services []string
  for svc := range svcMap {
    services = append(services, svc)
  }
  sort.Strings(services)

  // compute duration
  var minStart, maxEnd int64
  for i, sp := range spans {
    end := sp.StartTimeUnixNs + sp.DurationNs
    if i == 0 {
      minStart = sp.StartTimeUnixNs
      maxEnd = end
    } else {
      if sp.StartTimeUnixNs < minStart {
        minStart = sp.StartTimeUnixNs
      }
      if end > maxEnd {
        maxEnd = end
      }
    }
  }

  errorRate := 0.0
  if len(spans) > 0 {
    errorRate = float64(errorCount) / float64(len(spans))
  }

  return &TraceTree{
    TraceId:   root.TraceId,
    RootSpan:  nodes[root.SpanId],
    AllSpans:  spans,
    StartTime: minStart,
    Duration:  maxEnd - minStart,
    Services:  services,
    ErrorRate: errorRate,
  }
}

func (s *Stitcher) appendToFile(tree *TraceTree) {
  if tree == nil {
    return
  }
  f, err := os.OpenFile(s.tracesFile, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
  if err != nil {
    return
  }
  defer f.Close()
  line, _ := json.Marshal(tree)
  f.Write(append(line, '\n'))
}

func (s *Stitcher) ListSummaries(limit int) []TraceSummary {
  s.compMu.RLock()
  defer s.compMu.RUnlock()
  var out []TraceSummary
  lowerBound := s.compPos - 1000
  if lowerBound < 0 {
    lowerBound = 0
  }
  for i := s.compPos - 1; i >= lowerBound && len(out) < limit; i-- {
    tree := s.completed[i%1000]
    if tree == nil {
      continue
    }
    rootSvc := ""
    if tree.RootSpan != nil {
      rootSvc = tree.RootSpan.Span.ServiceName
    }
    out = append(out, TraceSummary{
      TraceId:     tree.TraceId,
      RootService: rootSvc,
      DurationMs:  float64(tree.Duration) / 1e6,
      SpanCount:   len(tree.AllSpans),
      HasError:    tree.ErrorRate > 0,
      StartTime:   tree.StartTime,
    })
  }
  return out
}

func (s *Stitcher) GetTrace(traceId string) (*TraceTree, bool) {
  s.compMu.RLock()
  defer s.compMu.RUnlock()
  for i := s.compPos - 1; i >= 0 && i >= s.compPos-1000; i-- {
    tree := s.completed[i%1000]
    if tree != nil && tree.TraceId == traceId {
      return tree, true
    }
  }
  return nil, false
}

func (s *Stitcher) RecentSpans(seconds int) []*pb.Span {
  cutoff := time.Now().Add(-time.Duration(seconds) * time.Second).UnixNano()
  s.mu.RLock()
  defer s.mu.RUnlock()
  var out []*pb.Span
  for _, entry := range s.traces {
    for _, sp := range entry.spans {
      if sp.StartTimeUnixNs >= cutoff {
        out = append(out, sp)
      }
    }
  }
  s.compMu.RLock()
  defer s.compMu.RUnlock()
  for i := s.compPos - 1; i >= 0 && i >= s.compPos-1000; i-- {
    tree := s.completed[i%1000]
    if tree == nil {
      continue
    }
    for _, sp := range tree.AllSpans {
      if sp.StartTimeUnixNs >= cutoff {
        out = append(out, sp)
      }
    }
  }
  return out
}
