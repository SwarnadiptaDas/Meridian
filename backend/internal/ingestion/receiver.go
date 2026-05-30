package ingestion

import (
  "encoding/json"
  "io"
  "net/http"
  "sync/atomic"
  "time"

  pb "github.com/meridian/backend/proto"
  "google.golang.org/protobuf/proto"
)

type Receiver struct {
  buffer         *RingBuffer
  onBatch        func([][]byte)
  eventsReceived atomic.Int64
}

func NewReceiver(buf *RingBuffer, onBatch func([][]byte)) *Receiver {
  r := &Receiver{buffer: buf, onBatch: onBatch}
  go r.drain()
  return r
}

func (r *Receiver) drain() {
  ticker := time.NewTicker(10 * time.Millisecond)
  for range ticker.C {
    var batch [][]byte
    for i := 0; i < 5000; i++ {
      data, ok := r.buffer.Read()
      if !ok {
        break
      }
      batch = append(batch, data)
    }
    if len(batch) > 0 {
      r.onBatch(batch)
    }
  }
}

func (r *Receiver) HandleHTTP(w http.ResponseWriter, req *http.Request) {
  body, err := io.ReadAll(req.Body)
  if err != nil {
    http.Error(w, "read error", 400)
    return
  }

  var spanBatch pb.SpanBatch

  // try protobuf first, fallback to JSON
  if err := proto.Unmarshal(body, &spanBatch); err != nil {
    if err2 := json.Unmarshal(body, &spanBatch); err2 != nil {
      http.Error(w, "parse error", 400)
      return
    }
  }

  for _, span := range spanBatch.Spans {
    data, _ := proto.Marshal(span)
    r.buffer.Write(data)
    r.eventsReceived.Add(1)
  }

  w.WriteHeader(http.StatusAccepted)
}

func (r *Receiver) Metrics() map[string]int64 {
  return map[string]int64{
    "events_received": r.eventsReceived.Load(),
    "events_dropped":  r.buffer.DroppedTotal(),
  }
}
