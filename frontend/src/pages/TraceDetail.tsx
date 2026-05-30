import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { TraceTree, Span } from '../types'

const COLOURS = ['#6366F1','#10B981','#F59E0B','#EF4444','#8B5CF6','#14B8A6','#F97316','#EC4899']
const svcColour = (s: string) => COLOURS[(s||'').split('').reduce((a,c)=>a+c.charCodeAt(0),0) % COLOURS.length]

function fmtDuration(ns: number) {
  const ms = ns/1e6
  return ms >= 1000 ? `${(ms/1000).toFixed(2)}s` : `${ms.toFixed(1)}ms`
}

function flattenTree(node: any, depth = 0, result: {span: Span, depth: number}[] = []) {
  if (!node) return result
  result.push({ span: node.span, depth })
  for (const child of (node.children || [])) {
    flattenTree(child, depth+1, result)
  }
  return result
}

export default function TraceDetail() {
  const { traceId } = useParams()
  const navigate = useNavigate()
  const [tree, setTree] = useState<TraceTree | null>(null)
  const [selected, setSelected] = useState<Span | null>(null)

  useEffect(() => {
    if (traceId) api.getTrace(traceId).then(setTree).catch(()=>{})
  }, [traceId])

  if (!tree) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      Loading trace...
    </div>
  )

  const rows = flattenTree(tree.root_span)
  const totalDuration = tree.duration || 1
  const timelineW = 600

  return (
    <div className="flex h-[calc(100vh-64px)] relative">
      <div className="flex-1 p-8 overflow-y-auto">
        <button onClick={() => navigate('/traces')}
          className="text-indigo-400 text-sm mb-6 flex items-center gap-2 hover:text-indigo-300 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to traces
        </button>
        <div className="glass-panel rounded-xl border border-white/10 p-6 mb-8">
          <div className="flex flex-wrap items-center gap-8 text-sm">
            <div>
              <div className="text-gray-500 uppercase tracking-widest text-[10px] font-bold mb-1">Trace ID</div>
              <div className="font-mono text-indigo-300 text-lg">{tree.trace_id}</div>
            </div>
            <div className="w-px h-10 bg-white/10"></div>
            <div>
              <div className="text-gray-500 uppercase tracking-widest text-[10px] font-bold mb-1">Duration</div>
              <div className="font-mono font-medium text-white text-lg">{fmtDuration(tree.duration)}</div>
            </div>
            <div className="w-px h-10 bg-white/10"></div>
            <div>
              <div className="text-gray-500 uppercase tracking-widest text-[10px] font-bold mb-1">Total Spans</div>
              <div className="font-mono font-medium text-gray-300 text-lg">{tree.all_spans?.length}</div>
            </div>
            <div className="w-px h-10 bg-white/10"></div>
            <div>
              <div className="text-gray-500 uppercase tracking-widest text-[10px] font-bold mb-2">Services Involved</div>
              <div className="flex flex-wrap gap-2">
                {tree.services?.map(s => (
                  <span key={s} className="px-2.5 py-1 rounded-md text-xs font-semibold text-white/90 shadow-sm"
                    style={{ background: svcColour(s) }}>{s}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-xl border border-white/10 p-6 overflow-x-auto">
          <svg width="100%" style={{ minWidth: 800, height: rows.length * 38 + 30 }}>
            {rows.map(({ span, depth }, i) => {
              const x0 = (span.start_time_unix_ns - tree.start_time) / totalDuration * timelineW
              const w  = Math.max(3, span.duration_ns / totalDuration * timelineW)
              const y  = i * 38
              const indent = depth * 16 + 220
              const fill = svcColour(span.service_name)
              return (
                <g key={span.span_id} onClick={() => setSelected(span)} style={{ cursor: 'pointer' }} className="group">
                  <rect x={0} y={y} width="100%" height={38} fill="transparent" className="group-hover:fill-white/5 transition-colors" />
                  <text x={210} y={y+19} fontSize={12} fill="#9ca3af"
                    textAnchor="end" dominantBaseline="middle" className="font-medium group-hover:fill-white transition-colors">
                    {`${span.service_name} / ${span.operation_name}`.slice(0,28)}
                  </text>
                  <rect x={indent + x0} y={y+6} width={w} height={26}
                    rx={6} fill={fill} opacity={0.9} className="group-hover:opacity-100 transition-opacity" />
                  {w > 60 && (
                    <text x={indent + x0 + w/2} y={y+19}
                      fontSize={11} fill="white" textAnchor="middle" dominantBaseline="middle" className="font-mono font-medium">
                      {fmtDuration(span.duration_ns)}
                    </text>
                  )}
                  {w <= 60 && (
                    <text x={indent + x0 + w + 8} y={y+19}
                      fontSize={11} fill="#9ca3af" dominantBaseline="middle" className="font-mono">
                      {fmtDuration(span.duration_ns)}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      {selected && (
        <div className="w-96 glass-panel border-l border-white/10 p-6 overflow-y-auto text-sm z-10 shadow-2xl">
          <div className="flex justify-between items-start mb-6">
            <div>
              <div className="font-bold text-white text-lg mb-1">Span Details</div>
              <div className="text-xs font-mono text-gray-500">ID: {selected.span_id}</div>
            </div>
            <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-white transition-colors p-1 rounded-md hover:bg-white/10">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="space-y-3">
            {[
              ['Service', selected.service_name],
              ['Operation', selected.operation_name],
              ['Parent', selected.parent_span_id || '(root span)'],
              ['Duration', fmtDuration(selected.duration_ns)],
              ['Status Code', String(selected.status_code)],
            ].map(([k,v]) => (
              <div key={k} className="bg-white/5 border border-white/5 rounded-xl p-3 hover:bg-white/10 transition-colors">
                <div className="text-[11px] text-gray-400 uppercase tracking-wider mb-1 font-semibold">{k}</div>
                <div className={`font-mono text-sm break-all ${
                  k==='Status Code' && Number(v)>=400 ? 'text-red-400 font-bold' : 'text-gray-200'
                }`}>{v}</div>
              </div>
            ))}
            
            {selected.error_message && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mt-4">
                <div className="flex items-center gap-2 text-xs text-red-400 uppercase tracking-wider mb-2 font-bold">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                  Error Message
                </div>
                <div className="font-mono text-sm text-red-300 break-words">{selected.error_message}</div>
              </div>
            )}
            
            {Object.keys(selected.tags||{}).length > 0 && (
              <div className="bg-white/5 border border-white/5 rounded-xl p-4 mt-4">
                <div className="text-[11px] text-gray-400 uppercase tracking-wider mb-3 font-semibold">Attributes / Tags</div>
                <div className="space-y-2">
                  {Object.entries(selected.tags).map(([k,v]) => (
                    <div key={k} className="flex justify-between items-start gap-4 text-xs py-1 border-b border-white/5 last:border-0">
                      <span className="text-gray-400 shrink-0 font-medium">{k}</span>
                      <span className="font-mono text-gray-300 text-right break-all">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
