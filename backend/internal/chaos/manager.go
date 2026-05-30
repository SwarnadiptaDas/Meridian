package chaos

import (
    "encoding/json"
    "log"
    "net/http"
    "github.com/gorilla/mux"
)

type Manager struct {}

func NewManager() *Manager {
    return &Manager{}
}

// HandleKill simulates killing a service. In a real deployment this would
// invoke container / VM control logic. Here we just log and return 200.
func (m *Manager) HandleKill(w http.ResponseWriter, r *http.Request) {
    vars := mux.Vars(r)
    service := vars["service"]
    log.Printf("Chaos request: kill service %s", service)
    // Respond with JSON status
    resp := map[string]string{"status": "killed", "service": service}
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(resp)
}
