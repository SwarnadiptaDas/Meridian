export default function HealthBadge({ errorRate }: { errorRate: number }) {
  const [label, colour] =
    errorRate < 0.01 ? ['Healthy',  'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'] :
    errorRate < 0.05 ? ['Degraded', 'bg-amber-500/10 text-amber-400 border-amber-500/20'] :
                       ['Critical', 'bg-red-500/10 text-red-400 border-red-500/20']
  return (
    <span className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${colour}`}>
      {label}
    </span>
  )
}
