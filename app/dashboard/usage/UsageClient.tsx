'use client'

import Nav from '@/app/components/Nav'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'

type AiLog = {
  id: string
  action: string
  model_id: string
  input_tokens: number | null
  output_tokens: number | null
  cost_usd: number | null
  latency_ms: number | null
  status: string
  created_at: string
}

function formatUsd(n: number): string {
  if (n < 0.01) return `$${n.toFixed(6)}`
  return `$${n.toFixed(4)}`
}

function buildDailyData(logs: AiLog[]) {
  const counts: Record<string, { input: number; output: number }> = {}
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000
  for (const log of logs) {
    const ts = new Date(log.created_at).getTime()
    if (ts < cutoff) continue
    const day = log.created_at.slice(0, 10)
    if (!counts[day]) counts[day] = { input: 0, output: 0 }
    counts[day].input += log.input_tokens ?? 0
    counts[day].output += log.output_tokens ?? 0
  }
  return Object.entries(counts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, ...v }))
}

function buildActionBreakdown(logs: AiLog[]) {
  const map: Record<string, { calls: number; totalLatency: number; totalCost: number; latencyCount: number }> = {}
  for (const log of logs) {
    if (!map[log.action]) map[log.action] = { calls: 0, totalLatency: 0, totalCost: 0, latencyCount: 0 }
    const row = map[log.action]
    row.calls++
    if (log.latency_ms != null) { row.totalLatency += log.latency_ms; row.latencyCount++ }
    if (log.cost_usd != null) row.totalCost += log.cost_usd
  }
  return Object.entries(map)
    .sort(([, a], [, b]) => b.calls - a.calls)
    .map(([action, v]) => ({
      action,
      calls: v.calls,
      avgLatencyMs: v.latencyCount > 0 ? Math.round(v.totalLatency / v.latencyCount) : null,
      totalCost: v.totalCost,
    }))
}

export default function UsageClient({ logs, demoUser = false }: { logs: AiLog[]; demoUser?: boolean }) {
  const totalCost = logs.reduce((s, l) => s + (l.cost_usd ?? 0), 0)
  const totalCalls = logs.length
  const successRate = totalCalls === 0
    ? 100
    : Math.round((logs.filter(l => l.status === 'success').length / totalCalls) * 100)

  const dailyData = buildDailyData(logs)
  const actionRows = buildActionBreakdown(logs)

  return (
    <div className="min-h-screen bg-stone-950 text-stone-200">
      <Nav demoUser={demoUser} />
      <div className="mx-auto max-w-5xl px-4 py-10 space-y-10">

        <h1 className="text-xl font-semibold text-stone-100">Usage — last 1000 calls</h1>

        {/* Stat row */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Total cost', value: formatUsd(totalCost) },
            { label: 'Total calls', value: totalCalls.toLocaleString() },
            { label: 'Success rate', value: `${successRate}%` },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-xl border border-stone-800 bg-stone-900 p-5">
              <p className="text-xs text-stone-500">{label}</p>
              <p className="mt-1 text-2xl font-bold text-stone-100">{value}</p>
            </div>
          ))}
        </div>

        {/* Action breakdown table */}
        <div>
          <p className="mb-3 text-sm font-medium text-stone-400">By action</p>
          <div className="overflow-hidden rounded-xl border border-stone-800">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-800 bg-stone-900">
                  <th className="px-4 py-3 text-left font-medium text-stone-500">Action</th>
                  <th className="px-4 py-3 text-right font-medium text-stone-500">Calls</th>
                  <th className="px-4 py-3 text-right font-medium text-stone-500">Avg latency (ms)</th>
                  <th className="px-4 py-3 text-right font-medium text-stone-500">Total cost</th>
                </tr>
              </thead>
              <tbody>
                {actionRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-stone-600">No data yet.</td>
                  </tr>
                ) : actionRows.map((row) => (
                  <tr key={row.action} className="border-b border-stone-800/50 last:border-0 hover:bg-stone-900/50">
                    <td className="px-4 py-3 font-mono text-xs text-orange-400">{row.action}</td>
                    <td className="px-4 py-3 text-right text-stone-300">{row.calls}</td>
                    <td className="px-4 py-3 text-right text-stone-300">
                      {row.avgLatencyMs != null ? row.avgLatencyMs : '—'}
                    </td>
                    <td className="px-4 py-3 text-right text-stone-300">
                      {row.totalCost > 0 ? formatUsd(row.totalCost) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Daily token chart */}
        <div>
          <p className="mb-3 text-sm font-medium text-stone-400">Daily tokens — last 14 days</p>
          {dailyData.length === 0 ? (
            <p className="text-sm text-stone-600">No data yet.</p>
          ) : (
            <div className="rounded-xl border border-stone-800 bg-stone-900 p-5">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={dailyData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#292524" />
                  <XAxis dataKey="date" tick={{ fill: '#78716c', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#78716c', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1c1917', border: '1px solid #44403c', borderRadius: 8 }}
                    labelStyle={{ color: '#a8a29e' }}
                    itemStyle={{ color: '#d6d3d1' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, color: '#78716c' }} />
                  <Bar dataKey="input" name="Input tokens" stackId="a" fill="#ea580c" />
                  <Bar dataKey="output" name="Output tokens" stackId="a" fill="#78716c" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}
