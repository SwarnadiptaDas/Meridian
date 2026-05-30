import { NavLink } from 'react-router-dom'
import { useEffect, useState } from 'react'

export default function Navbar() {
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:8081/ws/topology')
    ws.onopen  = () => setConnected(true)
    ws.onclose = () => setConnected(false)
    return () => ws.close()
  }, [])

  const link = ({ isActive }: { isActive: boolean }) =>
    `px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
      isActive 
        ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]' 
        : 'text-gray-400 hover:text-white hover:bg-white/5'
    }`

  return (
    <nav className="h-16 glass-panel sticky top-0 z-50 flex items-center px-6 gap-6 shrink-0 border-b border-white/10">
      <div className="flex items-center gap-3 mr-4">
        <div className="w-8 h-8 rounded bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
          <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>
        <span className="text-xl font-bold font-mono tracking-widest text-gradient">
          MERIDIAN
        </span>
      </div>
      
      <div className="flex items-center gap-2">
        <NavLink to="/topology" className={link}>Topology</NavLink>
        <NavLink to="/traces"   className={link}>Traces</NavLink>
        <NavLink to="/dashboard"  className={link}>Metrics</NavLink>
      </div>

      <div className="ml-auto flex items-center gap-3 px-3 py-1.5 rounded-full bg-black/20 border border-white/5">
        <div className="relative flex h-2.5 w-2.5">
          {connected && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
          <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${connected ? 'bg-emerald-500' : 'bg-gray-500'}`}></span>
        </div>
        <span className="text-xs font-medium text-gray-300 uppercase tracking-wider">{connected ? 'System Live' : 'Connecting...'}</span>
      </div>
    </nav>
  )
}
