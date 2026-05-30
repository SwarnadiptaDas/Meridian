export interface Span {
  trace_id: string; span_id: string; parent_span_id: string
  service_name: string; operation_name: string
  start_time_unix_ns: number; duration_ns: number
  status_code: number; error_message: string
  tags: Record<string, string>
}
export interface TraceNode { span: Span; children: TraceNode[] }
export interface TraceTree {
  trace_id: string; root_span: TraceNode; all_spans: Span[]
  start_time: number; duration: number; services: string[]; error_rate: number
}
export interface TraceSummary {
  trace_id: string; root_service: string; duration_ms: number
  span_count: number; has_error: boolean; start_time: number
}
export interface TopologyNode {
  id: string; service: string; errorRate: number
  requestsPerSec: number; p99LatencyMs: number
}
export interface TopologyEdge {
  source: string; target: string
  requestsPerSec: number; p99LatencyMs: number
}
export interface TopologyGraph { nodes: TopologyNode[]; edges: TopologyEdge[] }
export interface Alert {
  id: string; service: string; metric_name: string
  value: number; baseline: number; z_score: number
  timestamp: string; message: string
}
export interface DataPoint { timestamp_ns: number; value: number }
