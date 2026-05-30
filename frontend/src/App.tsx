import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/shared/Navbar'
import Topology from './pages/Topology'
import TraceList from './pages/TraceList'
import TraceDetail from './pages/TraceDetail'
import MetricsDashboard from './pages/MetricsDashboard'

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-hidden">
          <Routes>
            <Route path="/" element={<Navigate to="/topology" replace />} />
            <Route path="/topology" element={<Topology />} />
            <Route path="/traces" element={<TraceList />} />
            <Route path="/traces/:traceId" element={<TraceDetail />} />
            <Route path="/dashboard" element={<MetricsDashboard />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
