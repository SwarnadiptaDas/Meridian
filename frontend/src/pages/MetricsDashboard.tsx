import { useEffect, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { api } from '../api/client'
import type { Alert } from '../types'

const COLOURS = ['#6366F1','#10B981','#F59E0B','#EF4444','#8B5CF6','#14B8A6','#F97316','#EC4899']
const svcColour = (s: string) => COLOURS[(s||'').split('').reduce((a,c)=>a+c.charCodeAt(0),0) % COLOURS.length]

function MetricCard({ label, value, colour }: { label: string; value: string; colour: string }) {
  return (
    <div className="glass-panel rounded-xl p-6 transition-transform duration-200 hover:-translate-y-1 hover:shadow-lg">
      <div className="text-xs text-gray-400 uppercase tracking-widest font-semibold mb-2">{label}</div>
      <div className={`text-4xl font-light font-mono ${colour}`}>{value}</div>
    </div>
  )
}

function timeAgo(ts: string) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000
  if (s < 60) return `${Math.round(s)}s ago`
  return `${Math.round(s/60)}m ago`
}

export default function MetricsDashboard() {
  const [eventsTotal, setEventsTotal] = useState(0)
  const [serviceCount, setServiceCount] = useState(0)
  const [avgP99, setAvgP99] = useState(0)
  const [alerts, setAlerts] = useState<Alert[]>([])

  useEffect(() => {
    const load = async () => {
      try {
        const [svcData, alertData, topoData, promText] = await Promise.all([
          api.getServices(),
          api.getAlerts(50),
          api.getTopology(),
          api.getPrometheus(),
        ])
        setServiceCount((svcData.services || []).length)
        setAlerts(alertData.alerts || [])

        const nodes = topoData.nodes || []
        if (nodes.length > 0) {
          setAvgP99(nodes.reduce((a: number, n: any) => a + n.p99LatencyMs, 0) / nodes.length)
        }

        const match = promText.match(/meridian_events_received (\d+)/)
        if (match) setEventsTotal(parseInt(match[1]))
      } catch {}
    }
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [])

  const activeAlerts = alerts.filter(a =>
    Date.now() - new Date(a.timestamp).getTime() < 5 * 60 * 1000
  ).length

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Observability Dashboard</h1>
          <p className="text-sm text-gray-400">Real-time system health and telemetry</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <MetricCard label="Events Ingested" value={eventsTotal.toLocaleString()} colour="text-indigo-400" />
        <MetricCard label="Active Services" value={String(serviceCount)} colour="text-emerald-400" />
        <MetricCard label="Avg p99 Latency" value={`${avgP99.toFixed(0)}ms`} colour="text-amber-400" />
        <MetricCard label="Active Alerts" value={String(activeAlerts)}
          colour={activeAlerts > 0 ? 'text-red-400' : 'text-emerald-400'} />
      </div>

      <div className="glass-panel rounded-xl p-6 mb-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-widest">Anomaly Alerts</h2>
          <span className="text-xs text-gray-500 font-mono">Last 50 events</span>
        </div>
        
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-500 text-sm">
            <svg className="w-12 h-12 mb-3 text-gray-600/50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            No anomalies detected
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.slice(0,20).map((a, i) => (
              <div key={i} className={`flex items-center gap-4 px-5 py-4 rounded-lg border border-white/5 transition-colors hover:bg-white/5 ${
                a.z_score > 5 ? 'bg-red-500/10 border-red-500/20' :
                a.z_score > 3 ? 'bg-amber-500/10 border-amber-500/20' :
                                 'bg-white/5'
              }`}>
                <span className="text-gray-400 font-mono text-xs w-20 shrink-0">{timeAgo(a.timestamp)}</span>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold text-white/90 shrink-0 shadow-sm"
                  style={{ background: svcColour(a.service) }}>{a.service}</span>
                <span className="text-gray-300 flex-1 font-medium">{a.metric_name}</span>
                <span className="font-mono text-sm text-gray-400">{a.value.toFixed(1)} <span className="text-gray-600">vs</span> {a.baseline.toFixed(1)}</span>
                <span className={`font-mono text-sm font-semibold ml-4 ${a.z_score > 5 ? 'text-red-400' : 'text-amber-400'}`}>z={a.z_score.toFixed(1)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
