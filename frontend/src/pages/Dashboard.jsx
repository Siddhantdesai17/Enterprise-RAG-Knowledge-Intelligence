
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  Database,
  FileText,
  Layers3,
  RefreshCw,
  Server,
  Sparkles,
  Zap,
  ChartNoAxesCombined,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import {
  getDashboardOverview,
  getEvaluationHistory,
} from '../services/api'

const formatPercent = (value) => {
  if (value === null || value === undefined || value === '') return '--'

  const number = Number(value)
  if (!Number.isFinite(number)) return '--'

  return `${(number <= 1 ? number * 100 : number).toFixed(1)}%`
}

const formatSeconds = (value) => {
  if (value === null || value === undefined) return '--'

  const number = Number(value)
  return Number.isFinite(number) ? `${number.toFixed(2)} s` : '--'
}

const formatDate = (value) => {
  if (!value) return '--'

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '--'
    : date.toLocaleString()
}

function StatCard({ title, value, subtitle, icon: Icon, accent, iconBg }) {
  return (
    <div className={`group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-br ${accent} p-5 transition duration-300 hover:-translate-y-1 hover:border-white/15`}>
      <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/[0.04] blur-2xl transition group-hover:bg-white/[0.08]" />

      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-400">{title}</p>
          <h3 className="mt-3 text-3xl font-bold tracking-tight text-white">
            {value}
          </h3>
        </div>

        <div className={`rounded-xl p-3 ${iconBg}`}>
          <Icon size={21} />
        </div>
      </div>

      <div className="relative mt-5 flex items-center justify-between">
        <p className="text-xs text-slate-500">{subtitle}</p>
        <ArrowUpRight size={16} className="text-slate-500 transition group-hover:text-white" />
      </div>
    </div>
  )
}

function Panel({ title, subtitle, icon: Icon, children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 sm:p-6 ${className}`}>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-white">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p>
        </div>
        {Icon && (
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.04] p-2.5 text-cyan-300">
            <Icon size={19} />
          </div>
        )}
      </div>
      {children}
    </section>
  )
}

function EmptyState({ message }) {
  return (
    <div className="flex h-56 flex-col items-center justify-center text-center">
      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4">
        <Activity size={25} className="text-slate-500" />
      </div>
      <p className="mt-4 max-w-sm text-sm text-slate-400">{message}</p>
    </div>
  )
}

export default function Dashboard() {
  const [overview, setOverview] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [overviewError, setOverviewError] = useState('')
  const [historyError, setHistoryError] = useState('')

  const loadDashboard = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)

    setOverviewError('')
    setHistoryError('')

    const [overviewResult, historyResult] = await Promise.allSettled([
      getDashboardOverview(),
      getEvaluationHistory(10),
    ])

    if (overviewResult.status === 'fulfilled') {
      setOverview(overviewResult.value)
    } else {
      setOverviewError(
        overviewResult.reason?.response?.data?.detail ||
        'Unable to load dashboard statistics.'
      )
    }

    if (historyResult.status === 'fulfilled') {
      setHistory(historyResult.value?.runs || [])
    } else {
      setHistoryError(
        historyResult.reason?.response?.data?.detail ||
        'Unable to load evaluation history.'
      )
    }

    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const chartData = useMemo(() => {
    return [...history].reverse().map((run, index) => {
      const rate = Number(run.retrieval_hit_rate || 0)

      return {
        name: `Run ${run.run_id ?? index + 1}`,
        hitRate: rate <= 1 ? rate * 100 : rate,
        latency: Number(run.average_latency_seconds || 0),
      }
    })
  }, [history])

  const stats = [
    {
      title: 'Total Documents',
      value: overview?.total_documents ?? '--',
      subtitle: 'Knowledge base documents',
      icon: FileText,
      accent: 'from-blue-500/15 to-[#111c32]',
      iconBg: 'bg-blue-400/10 text-blue-300',
    },
    {
      title: 'Indexed Chunks',
      value: overview?.total_chunks ?? '--',
      subtitle: 'Searchable content segments',
      icon: Layers3,
      accent: 'from-violet-500/15 to-[#111c32]',
      iconBg: 'bg-violet-400/10 text-violet-300',
    },
    {
      title: 'Evaluation Runs',
      value: overview?.total_evaluation_runs ?? '--',
      subtitle: 'Benchmark executions',
      icon: ChartNoAxesCombined,
      accent: 'from-amber-500/15 to-[#111c32]',
      iconBg: 'bg-amber-400/10 text-amber-300',
    },
    {
      title: 'Retrieval Hit Rate',
      value: formatPercent(overview?.average_retrieval_hit_rate),
      subtitle: 'Average benchmark performance',
      icon: Activity,
      accent: 'from-emerald-500/15 to-[#111c32]',
      iconBg: 'bg-emerald-400/10 text-emerald-300',
    },
  ]

  const apiConnected = Boolean(overview)

  return (
    <main className="min-h-screen space-y-7 bg-[#080f1e] p-4 text-white sm:p-6 lg:p-8">

      {/* Header */}
      <header className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            <Activity size={14} />
            Platform Analytics
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            Enterprise RAG
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Dashboard Overview
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Monitor your knowledge intelligence platform, document indexing
            and retrieval evaluation performance from one place.
          </p>
        </div>

        <button
          onClick={() => loadDashboard(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#111c32] px-4 py-3 text-sm font-semibold text-slate-300 transition hover:border-cyan-400/40 hover:text-white disabled:opacity-50"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          Refresh Data
        </button>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-cyan-400/15 bg-gradient-to-br from-[#102b4b] via-[#14234a] to-[#251c50] p-6 sm:p-8">
        <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="absolute -bottom-32 right-1/3 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-xs font-semibold text-cyan-300">
              <Sparkles size={13} />
              KNOWLEDGE INTELLIGENCE PLATFORM
            </div>

            <h2 className="text-2xl font-bold leading-tight sm:text-3xl">
              Your enterprise knowledge.
              <span className="block text-cyan-300">
                Connected with AI.
              </span>
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100/70">
              Explore your indexed documents, retrieve contextual answers
              through the RAG pipeline and monitor the quality of your AI
              responses.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:min-w-[290px]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <div className="mb-3 flex items-center gap-2 text-cyan-300">
                <Database size={18} />
                <span className="text-xs text-blue-100/70">Knowledge Base</span>
              </div>
              <p className="text-xl font-bold">
                {loading ? '--' : overview?.total_documents ?? '--'}
              </p>
              <p className="mt-1 text-xs text-blue-100/50">Documents</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <div className="mb-3 flex items-center gap-2 text-violet-300">
                <BrainCircuit size={18} />
                <span className="text-xs text-blue-100/70">RAG Engine</span>
              </div>
              <p className="text-xl font-bold">
                {loading ? '--' : overview?.total_chunks ?? '--'}
              </p>
              <p className="mt-1 text-xs text-blue-100/50">Indexed chunks</p>
            </div>
          </div>
        </div>
      </section>

      {/* API status */}
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
        apiConnected
          ? 'border-emerald-400/15 bg-emerald-400/[0.06]'
          : 'border-amber-400/15 bg-amber-400/[0.06]'
      }`}>
        <div className="flex items-center gap-3">
          {apiConnected ? (
            <CheckCircle2 size={19} className="text-emerald-400" />
          ) : (
            <AlertCircle size={19} className="text-amber-400" />
          )}
          <div>
            <p className={`text-sm font-semibold ${apiConnected ? 'text-emerald-300' : 'text-amber-300'}`}>
              {apiConnected ? 'Dashboard API connected' : 'Dashboard data unavailable'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {apiConnected
                ? 'Dashboard statistics loaded successfully.'
                : overviewError || 'Waiting for dashboard API response.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className={`h-2 w-2 rounded-full ${apiConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          API status
        </div>
      </div>

      {/* Error */}
      {overviewError && (
        <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-4 text-sm text-rose-300">
          {overviewError}
        </div>
      )}

      {/* KPI cards */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-white">Platform Overview</h2>
          <p className="mt-1 text-xs text-slate-500">
            Key statistics from your knowledge base and evaluation history
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <StatCard
              key={stat.title}
              {...stat}
              value={loading ? '--' : stat.value}
            />
          ))}
        </div>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel
          title="Retrieval Performance"
          subtitle="Retrieval hit rate across benchmark executions"
          icon={Activity}
        >
          <div className="h-[260px]">
            {historyError ? (
              <EmptyState message={historyError} />
            ) : chartData.length === 0 ? (
              <EmptyState message="Run a benchmark to start tracking retrieval performance." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="dashboardHitGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid stroke="#25334a" strokeDasharray="4 4" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(value) => `${value}%`}
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1528',
                      border: '1px solid #334155',
                      borderRadius: '12px',
                      color: '#fff',
                    }}
                    formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Hit Rate']}
                  />
                  <Area
                    type="monotone"
                    dataKey="hitRate"
                    stroke="#22d3ee"
                    strokeWidth={3}
                    fill="url(#dashboardHitGradient)"
                    activeDot={{ r: 6, fill: '#22d3ee' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel
          title="Response Latency"
          subtitle="Average response time across benchmark runs"
          icon={Clock3}
        >
          <div className="h-[260px]">
            {historyError ? (
              <EmptyState message={historyError} />
            ) : chartData.length === 0 ? (
              <EmptyState message="No benchmark latency data is available yet." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <defs>
                    <linearGradient id="dashboardLatencyGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a78bfa" />
                      <stop offset="100%" stopColor="#6366f1" />
                    </linearGradient>
                  </defs>

                  <CartesianGrid stroke="#25334a" strokeDasharray="4 4" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(value) => `${value}s`}
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1528',
                      border: '1px solid #334155',
                      borderRadius: '12px',
                      color: '#fff',
                    }}
                    formatter={(value) => [`${Number(value).toFixed(2)} s`, 'Latency']}
                  />
                  <Bar
                    dataKey="latency"
                    fill="url(#dashboardLatencyGradient)"
                    radius={[7, 7, 0, 0]}
                    maxBarSize={55}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>
      </section>

      {/* Recent evaluations */}
      <Panel
        title="Recent Evaluation Activity"
        subtitle="Latest RAG benchmark executions"
        icon={ChartNoAxesCombined}
      >
        {historyError ? (
          <EmptyState message={historyError} />
        ) : history.length === 0 ? (
          <EmptyState message="No evaluation runs found. Execute your first benchmark to populate this section." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-4 font-semibold">Run ID</th>
                  <th className="px-4 py-4 font-semibold">Questions</th>
                  <th className="px-4 py-4 font-semibold">Successful</th>
                  <th className="px-4 py-4 font-semibold">Hit Rate</th>
                  <th className="px-4 py-4 font-semibold">Avg Latency</th>
                  <th className="px-4 py-4 font-semibold">Executed At</th>
                </tr>
              </thead>

              <tbody>
                {history.map((run) => (
                  <tr
                    key={run.run_id}
                    className="border-b border-white/[0.05] transition hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-4 font-semibold text-cyan-300">
                      #{run.run_id}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-300">
                      {run.total_questions ?? '--'}
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex items-center gap-1.5 text-sm text-emerald-300">
                        <CheckCircle2 size={14} />
                        {run.successful_questions ?? '--'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-sm font-semibold text-white">
                      {formatPercent(run.retrieval_hit_rate)}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-300">
                      {formatSeconds(run.average_latency_seconds)}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-400">
                      {formatDate(run.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Platform modules */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-white">Platform Capabilities</h2>
          <p className="mt-1 text-xs text-slate-500">
            Core components of the Enterprise RAG platform
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[
            {
              title: 'Document Intelligence',
              description: 'Upload and process enterprise knowledge documents.',
              icon: FileText,
              color: 'text-blue-300',
              bg: 'bg-blue-400/10',
              href: '/documents',
            },
            {
              title: 'AI Knowledge Chat',
              description: 'Ask questions using contextual RAG retrieval.',
              icon: BrainCircuit,
              color: 'text-cyan-300',
              bg: 'bg-cyan-400/10',
              href: '/chat',
            },
            {
              title: 'System Analytics',
              description: 'Review retrieval and answer quality metrics.',
              icon: Server,
              color: 'text-violet-300',
              bg: 'bg-violet-400/10',
              href: '/evaluation',
            },
          ].map((item) => {
            const Icon = item.icon

            return (
              <a
                key={item.title}
                href={item.href}
                className="group rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 transition hover:-translate-y-1 hover:border-cyan-400/25 hover:bg-[#14213a]"
              >
                <div className="flex items-start justify-between">
                  <div className={`rounded-xl p-3 ${item.bg} ${item.color}`}>
                    <Icon size={21} />
                  </div>
                  <ArrowUpRight size={17} className="text-slate-600 transition group-hover:text-cyan-300" />
                </div>
                <h3 className="mt-5 font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  {item.description}
                </p>
              </a>
            )
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="flex flex-col justify-between gap-2 border-t border-white/[0.06] pt-5 text-xs text-slate-600 sm:flex-row">
        <p>Enterprise RAG Knowledge Intelligence Platform</p>
        <p className="flex items-center gap-2">
          <Zap size={13} className="text-cyan-500" />
          Platform dashboard
        </p>
      </footer>
    </main>
  )
}
