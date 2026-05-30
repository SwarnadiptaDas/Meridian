package api

import (
  "encoding/json"
  "net/http"
  "sync"
  "time"

  "github.com/gorilla/websocket"
  pb "github.com/meridian/backend/proto"
)

var upgrader = websocket.Upgrader{
  CheckOrigin: func(r *http.Request) bool { return true },
}

type WSHub struct {
  mu      sync.RWMutex
  clients map[*websocket.Conn]bool
  spans   func() []*pb.Span
}

func NewWSHub(recentSpans func() []*pb.Span) *WSHub {
  hub := &WSHub{
    clients: make(map[*websocket.Conn]bool),
    spans:   recentSpans,
  }
  go hub.broadcast()
  return hub
}

func (h *WSHub) HandleWS(w http.ResponseWriter, r *http.Request) {
  conn, err := upgrader.Upgrade(w, r, nil)
  if err != nil {
    return
  }
  h.mu.Lock()
  h.clients[conn] = true
  h.mu.Unlock()

  go func() {
    defer func() {
      h.mu.Lock()
      delete(h.clients, conn)
      h.mu.Unlock()
      conn.Close()
    }()
    for {
      if _, _, err := conn.ReadMessage(); err != nil {
        break
      }
    }
  }()
}

func (h *WSHub) broadcast() {
  ticker := time.NewTicker(500 * time.Millisecond)
  for range ticker.C {
    spans := h.spans()
    topo := computeTopology(spans)
    data, _ := json.Marshal(topo)

    h.mu.RLock()
    for conn := range h.clients {
      conn.WriteMessage(websocket.TextMessage, data)
    }
    h.mu.RUnlock()
  }
}
