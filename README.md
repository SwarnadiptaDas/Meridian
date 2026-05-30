# Meridian – Distributed Observability Platform

---  

## 🎯 Overview  
Meridian is a **high‑performance, end‑to‑end observability platform** built for modern micro‑service ecosystems. It seamlessly ingests traces, constructs live topology maps, detects statistical anomalies, and offers a sleek React dashboard with real‑time metrics, alerts, and chaos‑engineering controls.

---  

## ✨ Core Features  

- **Real‑time tracing** – OpenTelemetry ingestion (`/otel/v1/traces`) + custom SDK ingestion.  
- **Dynamic topology** – Live graph visualizing service‑to‑service interactions.  
- **Statistical anomaly detection** – EWMA & Z‑Score‑based alerts with Prometheus metrics.  
- **Smart sampling** – 100 % error/slow‑trace retention, 5 % random sampling for healthy traces.  
- **Chaos‑engineering endpoint** – `/chaos/kill/{service}` to terminate services on demand.  
- **Prometheus metrics** – `/metrics` endpoint for Grafana dashboards.  
- **Rich React UI** – Glass‑panel design, dark mode, micro‑animations, responsive layout.  
- **Docker‑ready** – Backend and frontend Dockerfiles for effortless container deployment.  

---  

## 🏗️ Architecture
+----------------+ +-------------------+ +----------------+ | Frontend UI | <--->| Backend Server |<---->| Demo Services | | (React + Vite) | | (Go) | | (Node.js) | +----------------+ +-------------------+ +----------------+ ^ | ^ | ^ | | | | | | | | | HTTP/WS (JSON) | | WebSocket (WS) | | (gRPC/REST) | +---------------------+ +-----------------------+ | +---------------------------------------------------+



- **Backend** (`cmd/server/main.go`): HTTP router, WebSocket hub, OpenTelemetry handler, chaos manager, Prometheus exporter.  
- **Tracer** (`internal/tracer`): Stitcher assembles spans into trace trees, provides recent spans for topology.  
- **Anomaly Detector** (`internal/anomaly`): EWMA & Z‑Score, alerts stored in memory.  
- **Frontend** (`frontend/src`): TypeScript + Tailwind, components for topology, trace list/detail, metrics dashboard.  
---  
## 📦 Getting Started  
### Prerequisites  
- **Go 1.22+**  
- **Node.js 20+** (for the frontend)  
- **Git**  
- **Docker** (optional, for container deployment)  
### Installation  
```bash
# Clone the repo
git clone https://github.com/SwarnadiptaDas/Meridian.git
cd Meridian
# Backend dependencies
cd backend
go mod tidy
# Frontend dependencies
cd ../frontend
npm ci

Running locally
bash


# Terminal 1 – Backend
cd backend
go run ./cmd/server   # API on :8081, Prometheus on :9090
# Terminal 2 – Frontend (Vite dev server)
cd ../frontend
npm run dev          # http://localhost:5173
# Terminal 3 – Demo services (optional)
cd ../demo
node loadgen.js      # generates traffic
⚙️ Configuration
backend/config.yaml – adjust ports, data directory, anomaly thresholds.
Environment variables override any config key,
🤝 Contributing
Fork the repository.
Create a feature branch (git checkout -b feat/awesome-feature).
Write tests and ensure go test ./... and npm test pass.
Submit a Pull Request.
All contributions must follow the Code of Conduct and pass the CI pipeline (Go lint, TypeScript type‑check, Prettier).

📜 License
This project is licensed under the MIT License – see the LICENSE file for details.

🙏 Acknowledgements
Gorilla/mux – HTTP routing.
OpenTelemetry – tracing standards.
Prometheus – metrics collection.
TailwindCSS – beautiful UI utilities.
Vite – lightning‑fast dev server.
Enjoy exploring the micro‑service universe with Meridian! 🚀



- By Swarnadipta Das
