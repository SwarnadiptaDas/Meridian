import { useState, useEffect, useRef, useCallback } from 'react'
import * as d3 from 'd3'
import { useWebSocket } from '../hooks/useWebSocket'
import { api } from '../api/client'
import type { TopologyGraph, TopologyNode } from '../types'
import HealthBadge from '../components/shared/HealthBadge'
import { useNavigate } from 'react-router-dom'

const COLOURS = ['#6366F1','#10B981','#F59E0B','#EF4444','#8B5CF6','#14B8A6','#F97316','#EC4899']
const svcColour = (s: string) => COLOURS[s.split('').reduce((a,c)=>a+c.charCodeAt(0),0) % COLOURS.length]

export default function Topology() {
  const svgRef = useRef<SVGSVGElement>(null)
  const simRef = useRef<d3.Simulation<any,any> | null>(null)
  const [selected, setSelected] = useState<TopologyNode | null>(null)
  const [graph, setGraph] = useState<TopologyGraph>({ nodes: [], edges: [] })
  const navigate = useNavigate()

  const updateGraph = useCallback((data: TopologyGraph) => {
    setGraph(data)
  }, [])

  useWebSocket<TopologyGraph>('ws://localhost:8081/ws/topology', updateGraph)

  useEffect(() => {
    api.getTopology().then(updateGraph).catch(() => {})
    const t = setInterval(() => api.getTopology().then(updateGraph).catch(()=>{}), 5000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!svgRef.current) return
    const svg = d3.select(svgRef.current)
    svg.selectAll('*').remove()

    const W = svgRef.current.clientWidth || 800
    const H = svgRef.current.clientHeight || 600

    const nodes = graph.nodes.map(n => ({ ...n }))
    const edges = graph.edges.map(e => ({ ...e }))

    const maxRPS = Math.max(...edges.map(e => e.requestsPerSec), 1)

    const sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(edges).id((d:any) => d.id).distance(180))
      .force('charge', d3.forceManyBody().strength(-500))
      .force('center', d3.forceCenter(W/2, H/2))
      .force('collision', d3.forceCollide(60))

    simRef.current = sim

    const edgeEl = svg.append('g').selectAll('line').data(edges).enter().append('line')
      .attr('stroke', (d:any) =>
        d.p99LatencyMs < 200 ? 'rgba(52, 211, 153, 0.4)' : // emerald-400
        d.p99LatencyMs < 500 ? 'rgba(251, 191, 36, 0.4)' : 'rgba(248, 113, 113, 0.4)') // amber-400, red-400
      .attr('stroke-width', (d:any) => 1 + (d.requestsPerSec / maxRPS) * 3)

    const edgeLabel = svg.append('g').selectAll('text').data(edges).enter().append('text')
      .attr('font-size', 10).attr('fill', '#9ca3af').attr('text-anchor', 'middle')
      .attr('class', 'font-mono')
      .text((d:any) => `${d.requestsPerSec.toFixed(1)} req/s`)

    const nodeEl = svg.append('g').selectAll('circle').data(nodes).enter().append('circle')
      .attr('r', 28)
      .attr('fill', '#111827') // gray-900
      .attr('stroke', (d:any) =>
        d.errorRate < 0.01 ? '#34d399' :
        d.errorRate < 0.05 ? '#fbbf24' : '#f87171')
      .attr('stroke-width', 3)
      .attr('cursor', 'pointer')
      .on('click', (_, d:any) => setSelected(d))
      .call(d3.drag<any,any>()
        .on('start', (e,d) => { sim.alphaTarget(0.3).restart(); d.fx=d.x; d.fy=d.y })
        .on('drag',  (e,d) => { d.fx=e.x; d.fy=e.y })
        .on('end',   (e,d) => { sim.alphaTarget(0); d.fx=null; d.fy=null }))

    // Add glowing drop shadow to nodes
    const defs = svg.append('defs');
    const filter = defs.append('filter').attr('id', 'glow');
    filter.append('feGaussianBlur').attr('stdDeviation', '4').attr('result', 'coloredBlur');
    const feMerge = filter.append('feMerge');
    feMerge.append('feMergeNode').attr('in', 'coloredBlur');
    feMerge.append('feMergeNode').attr('in', 'SourceGraphic');
    nodeEl.style('filter', 'url(#glow)');

    const labelEl = svg.append('g').selectAll('text').data(nodes).enter().append('text')
      .attr('font-size', 12).attr('fill', '#f3f4f6')
      .attr('font-weight', '500')
      .attr('text-anchor', 'middle').attr('dy', 48)
      .text((d:any) => d.service)
      .attr('pointer-events', 'none')

    sim.on('tick', () => {
      edgeEl
        .attr('x1', (d:any) => d.source.x).attr('y1', (d:any) => d.source.y)
        .attr('x2', (d:any) => d.target.x).attr('y2', (d:any) => d.target.y)
      edgeLabel
        .attr('x', (d:any) => (d.source.x + d.target.x)/2)
        .attr('y', (d:any) => (d.source.y + d.target.y)/2)
      nodeEl.attr('cx', (d:any) => d.x).attr('cy', (d:any) => d.y)
      labelEl.attr('x', (d:any) => d.x).attr('y', (d:any) => d.y)
    })

    return () => { sim.stop() }
  }, [graph])

  return (
    <div className="flex h-[calc(100vh-64px)] relative">
      <div className="flex-1 relative z-0">
        {graph.nodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-gray-500">
            <div className="glass-panel p-8 rounded-2xl flex flex-col items-center">
              <div className="w-12 h-12 rounded bg-white/5 flex items-center justify-center mb-4 border border-white/10">
                <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
              <div className="text-sm font-medium text-white mb-1">Awaiting Telemetry Data</div>
              <div className="text-xs text-gray-400">Generate traffic to api-gateway to render topology</div>
            </div>
          </div>
        )}
        <svg ref={svgRef} className="w-full h-full" />
      </div>

      {selected && (
        <div className="w-80 glass-panel border-l border-white/10 p-5 overflow-y-auto z-10 shadow-2xl">
          <div className="flex justify-between items-start mb-6">
            <div>
              <div className="font-bold text-white text-lg mb-1">{selected.service}</div>
              <HealthBadge errorRate={selected.errorRate} />
            </div>
            <button onClick={() => setSelected(null)}
              className="text-gray-400 hover:text-white transition-colors p-1 rounded-md hover:bg-white/10">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="space-y-4 text-sm">
            <div className="bg-white/5 border border-white/5 rounded-xl p-4 transition-colors hover:bg-white/10">
              <div className="text-gray-400 text-xs mb-1 tracking-wider uppercase">Throughput</div>
              <div className="font-mono text-xl text-indigo-400">{selected.requestsPerSec.toFixed(1)} <span className="text-sm text-gray-500">req/s</span></div>
            </div>
            <div className="bg-white/5 border border-white/5 rounded-xl p-4 transition-colors hover:bg-white/10">
              <div className="text-gray-400 text-xs mb-1 tracking-wider uppercase">p99 Latency</div>
              <div className="font-mono text-xl text-amber-400">{selected.p99LatencyMs.toFixed(1)} <span className="text-sm text-gray-500">ms</span></div>
            </div>
            <div className="bg-white/5 border border-white/5 rounded-xl p-4 transition-colors hover:bg-white/10">
              <div className="text-gray-400 text-xs mb-1 tracking-wider uppercase">Error Rate</div>
              <div className="font-mono text-xl text-red-400">{(selected.errorRate*100).toFixed(1)} <span className="text-sm text-gray-500">%</span></div>
            </div>
            
            <button
              onClick={() => navigate('/traces')}
              className="w-full mt-6 py-2.5 bg-indigo-600/20 hover:bg-indigo-600/40 border border-indigo-500/50 text-indigo-300 font-medium rounded-lg transition-all duration-200">
              Investigate Traces →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
