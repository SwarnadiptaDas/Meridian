package ingestion

import (
  "sync/atomic"
)

const BufferSize = 1_000_000

type slot struct {
  data atomic.Value
}

type RingBuffer struct {
  slots   [BufferSize]slot
  head    atomic.Int64
  tail    atomic.Int64
  dropped atomic.Int64
}

func NewRingBuffer() *RingBuffer {
  return &RingBuffer{}
}

func (r *RingBuffer) Write(data []byte) bool {
  for {
    head := r.head.Load()
    tail := r.tail.Load()
    if head-tail >= BufferSize {
      r.dropped.Add(1)
      return false
    }
    if r.head.CompareAndSwap(head, head+1) {
      r.slots[head%BufferSize].data.Store(data)
      return true
    }
  }
}

func (r *RingBuffer) Read() ([]byte, bool) {
  for {
    tail := r.tail.Load()
    head := r.head.Load()
    if tail >= head {
      return nil, false
    }
    data := r.slots[tail%BufferSize].data.Load()
    if r.tail.CompareAndSwap(tail, tail+1) {
      if b, ok := data.([]byte); ok {
        return b, true
      }
      return nil, false
    }
  }
}

func (r *RingBuffer) DroppedTotal() int64 {
  return r.dropped.Load()
}
