package otel

import (
    "io"
    "log"
    "net/http"
)

// Handler processes incoming OTLP trace payloads.
// For this prototype we simply read the body and log its size.
// In a real implementation you would unmarshal the protobuf
// and forward spans into the ingestion pipeline.
type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

func (h *Handler) HandleTraces(w http.ResponseWriter, r *http.Request) {
    if r.Method != http.MethodPost {
        http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
        return
    }
    body, err := io.ReadAll(r.Body)
    if err != nil {
        http.Error(w, "Failed to read body", http.StatusBadRequest)
        return
    }
    defer r.Body.Close()
    log.Printf("Received OTLP trace payload (%d bytes)", len(body))
    w.WriteHeader(http.StatusAccepted)
    w.Write([]byte("OK"))
}
