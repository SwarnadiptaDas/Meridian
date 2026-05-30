import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { TraceSummary } from '../types'

const COLOURS = ['#6366F1','#10B981','#F59E0B','#EF4444','#8B5CF6','#14B8A6','#F97316','#EC4899']
const svcColour = (s: string) => COLOURS[(s||'').split('').reduce((a,c)=>a+c.charCodeAt(0),0) % COLOURS.length]

function timeAgo(ns: number) {
  const s = (Date.now() - ns/1e6) / 1000
  if (s < 60)  return `${Math.round(s)}s ago`
  if (s < 3600) return `${Math.round(s/60)}m ago`
  return `${Math.round(s/3600)}h ago`
}

function fmtDuration(ms: number) {
  return ms >= 1000 ? `${(ms/1000).toFixed(2)}s` : `${ms.toFixed(0)}ms`
}

export default function TraceList() {
  const [traces, setTraces] = useState<TraceSummary[]>([])
  const [search, setSearch] = useState('')
  const [errorsOnly, setErrorsOnly] = useState(false)
  const [page, setPage] = useState(0)
  const navigate = useNavigate()
  const PER_PAGE = 20

  useEffect(() => {
    const load = () => api.getTraces(500).then(d => setTraces(d.traces || [])).catch(()=>{})
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  }, [])

  const filtered = traces.filter(t =>
    (!search || t.trace_id.startsWith(search)) &&
    (!errorsOnly || t.has_error)
  )
  const paged = filtered.slice(page * PER_PAGE, (page+1) * PER_PAGE)

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Distributed Traces</h1>
          <p className="text-sm text-gray-400">Search and analyze end-to-end request flows</p>
        </div>
      </div>

      <div className="flex items-center gap-4 mb-6">
        <div className="relative">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            value={search} onChange={e => { setSearch(e.target.value); setPage(0) }}
            placeholder="Search trace ID..."
            className="bg-white/5 border border-white/10 text-white rounded-lg pl-9 pr-4 py-2 text-sm w-72 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all placeholder-gray-500"
          />
        </div>
        <button
          onClick={() => { setErrorsOnly(!errorsOnly); setPage(0) }}
          className={`px-4 py-2 rounded-lg text-sm font-medium border transition-all duration-200 ${
            errorsOnly ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-white/5 text-gray-400 border-white/10 hover:bg-white/10 hover:text-white'
          }`}>
          {errorsOnly ? '⚠️ Errors Only' : 'Show All'}
        </button>
        <span className="ml-auto text-sm text-gray-400 font-mono">
          {filtered.length} traces found
        </span>
      </div>

      <div className="glass-panel rounded-xl overflow-hidden border border-white/10">
        <table className="w-full text-sm text-left">
          <thead className="bg-black/20 text-xs text-gray-400 uppercase tracking-widest border-b border-white/5">
            <tr>
              <th className="px-6 py-4 font-semibold">Trace ID</th>
              <th className="px-6 py-4 font-semibold">Root Service</th>
              <th className="px-6 py-4 font-semibold">Duration</th>
              <th className="px-6 py-4 font-semibold">Spans</th>
              <th className="px-6 py-4 font-semibold">Status</th>
              <th className="px-6 py-4 font-semibold text-right">Started</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {paged.length === 0 && (
              <tr><td colSpan={6} className="text-center py-16 text-gray-500">
                <div className="flex flex-col items-center">
                  <svg className="w-10 h-10 mb-3 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                  </svg>
                  No traces found.
                </div>
              </td></tr>
            )}
            {paged.map(t => (
              <tr key={t.trace_id}
                onClick={() => navigate(`/traces/${t.trace_id}`)}
                className="hover:bg-white/5 cursor-pointer transition-colors group">
                <td className="px-6 py-4 font-mono text-indigo-400 group-hover:text-indigo-300 transition-colors">
                  {t.trace_id.slice(0,8)}
                </td>
                <td className="px-6 py-4">
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold text-white/90 shadow-sm inline-block"
                    style={{ background: svcColour(t.root_service) }}>
                    {t.root_service}
                  </span>
                </td>
                <td className="px-6 py-4 font-mono text-gray-300">{fmtDuration(t.duration_ms)}</td>
                <td className="px-6 py-4 text-gray-400 font-mono">{t.span_count}</td>
                <td className="px-6 py-4">
                  {t.has_error
                    ? <span className="inline-flex items-center gap-1.5 text-red-400 font-medium bg-red-500/10 px-2 py-1 rounded border border-red-500/20 text-xs"><span>⚠️</span> Error</span>
                    : <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20 text-xs"><span>✓</span> OK</span>}
                </td>
                <td className="px-6 py-4 text-gray-500 font-mono text-right">{timeAgo(t.start_time)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between mt-6">
        <span className="text-sm text-gray-500 font-mono">
          Showing {page*PER_PAGE+1}–{Math.min((page+1)*PER_PAGE, filtered.length)} of {filtered.length}
        </span>
        <div className="flex gap-2">
          <button disabled={page===0} onClick={() => setPage(p=>p-1)}
            className="px-4 py-2 text-sm text-gray-300 bg-white/5 border border-white/10 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/10 transition-colors">
            ← Prev
          </button>
          <button disabled={(page+1)*PER_PAGE >= filtered.length} onClick={() => setPage(p=>p+1)}
            className="px-4 py-2 text-sm text-gray-300 bg-white/5 border border-white/10 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/10 transition-colors">
            Next →
          </button>
        </div>
      </div>
    </div>
  )
}
