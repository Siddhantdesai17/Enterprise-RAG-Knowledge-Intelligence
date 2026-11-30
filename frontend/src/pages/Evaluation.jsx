
import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileSearch,
  Gauge,
  History,
  LoaderCircle,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  XCircle,
  Zap,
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
  getEvaluationHistory,
  getEvaluationRunDetails,
  runEvaluation,
} from '../services/api'


const METRICS = [
  {
    key: 'faithfulness',
    label: 'Faithfulness',
    description: 'Grounded in retrieved context',
    icon: ShieldCheck,
    color: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    stroke: '#22d3ee',
  },
  {
    key: 'answer_relevancy',
    label: 'Answer Relevancy',
    description: 'Relevance to user question',
    icon: Target,
    color: 'text-violet-400',
    bg: 'bg-violet-500/10',
    stroke: '#a78bfa',
  },
  {
    key: 'context_precision',
    label: 'Context Precision',
    description: 'Quality of retrieved context',
    icon: FileSearch,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    stroke: '#34d399',
  },
  {
    key: 'context_recall',
    label: 'Context Recall',
    description: 'Coverage of reference information',
    icon: BrainCircuit,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    stroke: '#fbbf24',
  },
]


function formatPercent(value) {
  if (value === null || value === undefined || value === '') {
    return '--'
  }

  const number = Number(value)

  if (!Number.isFinite(number)) return '--'

  return `${(number <= 1 ? number * 100 : number).toFixed(1)}%`
}


function formatSeconds(value) {
  if (value === null || value === undefined) return '--'

  const number = Number(value)

  return Number.isFinite(number) ? `${number.toFixed(2)}s` : '--'
}


function formatDate(value) {
  if (!value) return '--'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return '--'

  return date.toLocaleString()
}


function getScoreValue(value) {
  if (value === null || value === undefined) return null

  if (typeof value === 'object') {
    return getScoreValue(
      value.score ?? value.value ?? value.result
    )
  }

  const number = Number(value)

  if (!Number.isFinite(number)) return null

  return number <= 1 ? number * 100 : number
}


function getMetricScore(row, metricKey) {
  if (!row) return null

  const possibleContainers = [
    row,
    row.evaluation,
    row.evaluation_details,
    row.metrics,
    row.metric_scores,
  ]

  const possibleKeys = [
    `${metricKey}_score`,
    metricKey,
  ]

  for (const container of possibleContainers) {
    if (!container || typeof container !== 'object') continue

    for (const key of possibleKeys) {
      const value = getScoreValue(container[key])

      if (value !== null) return value
    }
  }

  return null
}


function extractResultRows(payload) {
  if (!payload) return []

  const candidates = [
    payload.results,
    payload.details,
    payload.question_results,
    payload.run?.results,
    payload.data?.results,
    payload.data?.details,
  ]

  return candidates.find(Array.isArray) || []
}


function MetricCard({ metric, value }) {
  const Icon = metric.icon

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 transition duration-300 hover:-translate-y-1 hover:border-white/20">
      <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/[0.025] blur-2xl transition group-hover:bg-white/[0.06]" />

      <div className="relative flex items-start justify-between">
        <div>
          <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${metric.bg}`}>
            <Icon size={21} className={metric.color} />
          </div>

          <p className="text-sm font-medium text-slate-400">
            {metric.label}
          </p>

          <h3 className="mt-2 text-3xl font-bold tracking-tight text-white">
            {value === null ? '--' : `${value.toFixed(1)}%`}
          </h3>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          AI Metric
        </div>
      </div>

      <p className="relative mt-4 text-xs text-slate-500">
        {metric.description}
      </p>
    </div>
  )
}


function ScoreBar({ label, value, color }) {
  const score = value === null ? 0 : Math.min(100, Math.max(0, value))

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm text-slate-300">{label}</span>

        <span className="text-sm font-semibold text-white">
          {value === null ? '--' : `${value.toFixed(1)}%`}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{
            width: `${score}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  )
}


function EmptyState({ icon: Icon, title, description }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
        <Icon size={25} className="text-slate-400" />
      </div>

      <h3 className="text-base font-semibold text-white">{title}</h3>

      <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
        {description}
      </p>
    </div>
  )
}


export default function Evaluation() {
  const [history, setHistory] = useState([])
  const [selectedRunId, setSelectedRunId] = useState(null)
  const [runDetails, setRunDetails] = useState(null)

  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState(false)

  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const loadHistory = useCallback(async () => {
    const response = await getEvaluationHistory(10)
    const runs = response?.runs || []

    setHistory(runs)

    return runs
  }, [])


  const loadRunDetails = useCallback(async (runId) => {
    if (!runId) return

    setSelectedRunId(runId)
    setDetailsLoading(true)
    setRunDetails(null)

    try {
      const response = await getEvaluationRunDetails(runId)
      setRunDetails(response)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to load evaluation details.'
      )
    } finally {
      setDetailsLoading(false)
    }
  }, [])


  const refreshData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const runs = await loadHistory()

      if (runs.length > 0) {
        const currentExists = runs.some(
          (run) => String(run.run_id) === String(selectedRunId)
        )

        const targetId = currentExists
          ? selectedRunId
          : runs[0].run_id

        await loadRunDetails(targetId)
      } else {
        setSelectedRunId(null)
        setRunDetails(null)
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to load evaluation history. Please check the backend.'
      )
    } finally {
      setLoading(false)
    }
  }, [loadHistory, loadRunDetails, selectedRunId])


  useEffect(() => {
    refreshData()
  }, [])


  const handleRunBenchmark = async () => {
    setRunning(true)
    setError('')
    setSuccessMessage('')

    try {
      await runEvaluation()

      const runs = await loadHistory()

      if (runs.length > 0) {
        await loadRunDetails(runs[0].run_id)
      }

      setSuccessMessage(
        'Benchmark execution completed. Evaluation results have been refreshed.'
      )
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.response?.data?.message ||
        err.message ||
        'Benchmark execution failed.'
      )
    } finally {
      setRunning(false)
    }
  }


  const questionResults = useMemo(
    () => extractResultRows(runDetails),
    [runDetails]
  )


  const selectedRun = useMemo(
    () => history.find(
      (run) => String(run.run_id) === String(selectedRunId)
    ),
    [history, selectedRunId]
  )


  const metricAverages = useMemo(() => {
    return METRICS.map((metric) => {
      const values = questionResults
        .map((row) => getMetricScore(row, metric.key))
        .filter((value) => value !== null)

      const average = values.length
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : null

      return {
        ...metric,
        value: average,
      }
    })
  }, [questionResults])


  const chartHistory = useMemo(() => {
    return [...history]
      .reverse()
      .map((run, index) => ({
        name: `Run ${run.run_id ?? index + 1}`,
        hitRate: Number(run.retrieval_hit_rate || 0) * 100,
        latency: Number(run.average_latency_seconds || 0),
      }))
  }, [history])


  const totalQuestions = selectedRun?.total_questions ?? questionResults.length
  const successfulQuestions = selectedRun?.successful_questions ?? 0
  const failedQuestions = selectedRun?.failed_questions ?? 0

  const retrievalHitRate = selectedRun
    ? Number(selectedRun.retrieval_hit_rate || 0) * 100
    : null

  const averageLatency = selectedRun?.average_latency_seconds ?? null


  return (
    <div className="min-h-screen space-y-7 bg-[#080f1e] p-4 text-white sm:p-6 lg:p-8">

      {/* Header */}
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            <Activity size={14} />
            AI Observability
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            RAG Intelligence
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Evaluation Center
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Measure retrieval quality, response reliability and LLM performance
            across your enterprise knowledge base.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={refreshData}
            disabled={loading || running}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#111c32] px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-cyan-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={handleRunBenchmark}
            disabled={running || loading}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-900/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {running ? (
              <>
                <LoaderCircle size={17} className="animate-spin" />
                Running Benchmark...
              </>
            ) : (
              <>
                <Play size={17} fill="currentColor" />
                Run Benchmark
              </>
            )}
          </button>
        </div>
      </div>


      {/* Benchmark execution banner */}
      <div className="relative overflow-hidden rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-[#102b4b] via-[#14234a] to-[#251c50] p-6 sm:p-8">
        <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="absolute -bottom-32 right-1/3 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-7 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-xs font-semibold text-cyan-300">
              <Sparkles size={13} />
              ENTERPRISE RAG QUALITY ENGINE
            </div>

            <h2 className="text-2xl font-bold leading-tight sm:text-3xl">
              Trust your AI responses.
              <span className="block text-cyan-300">
                Validate every retrieval.
              </span>
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100/70">
              Execute your benchmark dataset against the LangGraph RAG pipeline.
              Evaluate answer quality with Groq-powered LLM judges and measure
              retrieval performance.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:min-w-[280px]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <div className="mb-3 flex items-center gap-2 text-cyan-300">
                <Zap size={17} />
                <span className="text-xs font-medium text-blue-100/70">
                  Benchmark
                </span>
              </div>
              <p className="text-2xl font-bold">5</p>
              <p className="mt-1 text-xs text-blue-100/50">
                Current test cases
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <div className="mb-3 flex items-center gap-2 text-violet-300">
                <BrainCircuit size={17} />
                <span className="text-xs font-medium text-blue-100/70">
                  Evaluators
                </span>
              </div>
              <p className="text-2xl font-bold">4</p>
              <p className="mt-1 text-xs text-blue-100/50">
                Quality dimensions
              </p>
            </div>
          </div>
        </div>

        {running && (
          <div className="relative mt-7">
            <div className="mb-2 flex items-center justify-between text-xs text-cyan-200">
              <span>Executing benchmark and evaluating responses...</span>
              <span>Please wait</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-cyan-400 to-blue-400" />
            </div>
          </div>
        )}
      </div>


      {/* Notifications */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          <XCircle size={18} className="mt-0.5 shrink-0" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError('')} aria-label="Dismiss error">
            <XCircle size={16} />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <div className="flex-1">{successMessage}</div>
          <button
            onClick={() => setSuccessMessage('')}
            aria-label="Dismiss success message"
          >
            <XCircle size={16} />
          </button>
        </div>
      )}


      {/* Summary cards */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              Evaluation Overview
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRun
                ? `Performance summary for Run #${selectedRun.run_id}`
                : 'Select an evaluation run to view its performance'}
            </p>
          </div>

          {selectedRun && (
            <span className="rounded-lg border border-cyan-400/20 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-300">
              Latest selected run
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-blue-400/15 bg-gradient-to-br from-blue-500/15 to-[#111c32] p-5">
            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-blue-400/15 p-3 text-blue-300">
                <FileSearch size={21} />
              </div>
              <ArrowUpRight size={17} className="text-blue-300/60" />
            </div>
            <p className="mt-5 text-sm text-slate-400">Total Questions</p>
            <p className="mt-1 text-3xl font-bold">
              {loading ? '--' : totalQuestions}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Benchmark test cases
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-400/15 bg-gradient-to-br from-emerald-500/15 to-[#111c32] p-5">
            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-emerald-400/15 p-3 text-emerald-300">
                <CheckCircle2 size={21} />
              </div>
              <ArrowUpRight size={17} className="text-emerald-300/60" />
            </div>
            <p className="mt-5 text-sm text-slate-400">Successful</p>
            <p className="mt-1 text-3xl font-bold">
              {loading ? '--' : successfulQuestions}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Successfully processed
            </p>
          </div>

          <div className="rounded-2xl border border-rose-400/15 bg-gradient-to-br from-rose-500/15 to-[#111c32] p-5">
            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-rose-400/15 p-3 text-rose-300">
                <XCircle size={21} />
              </div>
              <ArrowDownRight size={17} className="text-rose-300/60" />
            </div>
            <p className="mt-5 text-sm text-slate-400">Failed</p>
            <p className="mt-1 text-3xl font-bold">
              {loading ? '--' : failedQuestions}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Failed benchmark cases
            </p>
          </div>

          <div className="rounded-2xl border border-violet-400/15 bg-gradient-to-br from-violet-500/15 to-[#111c32] p-5">
            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-violet-400/15 p-3 text-violet-300">
                <Gauge size={21} />
              </div>
              <Activity size={17} className="text-violet-300/60" />
            </div>
            <p className="mt-5 text-sm text-slate-400">Retrieval Hit Rate</p>
            <p className="mt-1 text-3xl font-bold">
              {loading || retrievalHitRate === null
                    ? '--'
                    : formatPercent(retrievalHitRate / 100)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Expected chunk retrieval
            </p>
          </div>
        </div>
      </section>


      {/* Charts */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 sm:p-6">
          <div className="mb-6 flex items-start justify-between">
            <div>
              <h3 className="font-semibold text-white">
                Retrieval Performance
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Hit rate across benchmark executions
              </p>
            </div>
            <div className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-300">
              <Activity size={19} />
            </div>
          </div>

          <div className="h-[250px]">
            {chartHistory.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartHistory}>
                  <defs>
                    <linearGradient id="hitRateGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    stroke="#25334a"
                    strokeDasharray="4 4"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <YAxis
                    domain={[0, 100]}
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickFormatter={(value) => `${value}%`}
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
                    fill="url(#hitRateGradient)"
                    activeDot={{ r: 6, fill: '#22d3ee' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                icon={Activity}
                title="No performance data"
                description="Run a benchmark to start tracking retrieval performance."
              />
            )}
          </div>
        </div>


        <div className="rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 sm:p-6">
          <div className="mb-6 flex items-start justify-between">
            <div>
              <h3 className="font-semibold text-white">
                Response Latency
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Average response time per benchmark run
              </p>
            </div>
            <div className="rounded-xl bg-violet-400/10 p-2.5 text-violet-300">
              <Clock3 size={19} />
            </div>
          </div>

          <div className="h-[250px]">
            {chartHistory.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartHistory}>
                  <defs>
                    <linearGradient id="latencyGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a78bfa" />
                      <stop offset="100%" stopColor="#6366f1" />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    stroke="#25334a"
                    strokeDasharray="4 4"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickFormatter={(value) => `${value}s`}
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
                    formatter={(value) => [`${Number(value).toFixed(2)}s`, 'Latency']}
                  />

                  <Bar
                    dataKey="latency"
                    fill="url(#latencyGradient)"
                    radius={[7, 7, 0, 0]}
                    maxBarSize={55}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                icon={Clock3}
                title="No latency data"
                description="Benchmark execution times will appear here."
              />
            )}
          </div>
        </div>
      </section>


      {/* Metric analysis */}
      <section className="rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 sm:p-6">
        <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-white">
              LLM Quality Metrics
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Average metric scores for the selected evaluation run
            </p>
          </div>

          <span className="w-fit rounded-lg border border-violet-400/20 bg-violet-400/10 px-3 py-1.5 text-xs font-semibold text-violet-300">
            Groq LLM-as-a-Judge
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metricAverages.map((metric) => (
            <MetricCard
              key={metric.key}
              metric={metric}
              value={metric.value}
            />
          ))}
        </div>

        <div className="mt-7 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {metricAverages.map((metric) => (
            <ScoreBar
              key={metric.key}
              label={metric.label}
              value={metric.value}
              color={metric.stroke}
            />
          ))}
        </div>

        {questionResults.length === 0 && !detailsLoading && (
          <p className="mt-5 rounded-xl border border-amber-400/15 bg-amber-400/5 p-3 text-xs leading-5 text-amber-200/80">
            Metric scores are not available in the selected run details.
            Verify the evaluation detail response and its metric field names
            if scores remain unavailable after a benchmark.
          </p>
        )}
      </section>


      {/* Evaluation history */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111c32]">
        <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <History size={19} className="text-cyan-400" />
              <h2 className="text-lg font-bold text-white">
                Evaluation History
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Review previous benchmark executions
            </p>
          </div>

          <span className="w-fit rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-400">
            {history.length} recent runs
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-slate-400">
            <LoaderCircle size={19} className="animate-spin text-cyan-400" />
            Loading evaluation history...
          </div>
        ) : history.length === 0 ? (
          <EmptyState
            icon={History}
            title="No evaluation runs yet"
            description="Execute your first benchmark to populate the evaluation history."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-4 font-semibold">Run ID</th>
                  <th className="px-6 py-4 font-semibold">Questions</th>
                  <th className="px-6 py-4 font-semibold">Successful</th>
                  <th className="px-6 py-4 font-semibold">Hit Rate</th>
                  <th className="px-6 py-4 font-semibold">Avg Latency</th>
                  <th className="px-6 py-4 font-semibold">Executed At</th>
                  <th className="px-6 py-4 font-semibold">Details</th>
                </tr>
              </thead>

              <tbody>
                {history.map((run) => {
                  const active =
                    String(selectedRunId) === String(run.run_id)

                  return (
                    <tr
                      key={run.run_id}
                      onClick={() => loadRunDetails(run.run_id)}
                      className={`cursor-pointer border-b border-white/[0.05] transition hover:bg-white/[0.04] ${
                        active ? 'bg-cyan-400/[0.06]' : ''
                      }`}
                    >
                      <td className="px-6 py-4">
                        <span className="font-semibold text-cyan-300">
                          #{run.run_id}
                        </span>
                        {active && (
                          <span className="ml-2 inline-block h-1.5 w-1.5 rounded-full bg-cyan-400" />
                        )}
                      </td>

                      <td className="px-6 py-4 text-sm text-slate-300">
                        {run.total_questions}
                      </td>

                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1.5 text-sm text-emerald-300">
                          <CheckCircle2 size={14} />
                          {run.successful_questions}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-sm font-semibold text-white">
                        {formatPercent(run.retrieval_hit_rate)}
                      </td>

                      <td className="px-6 py-4 text-sm text-slate-300">
                        {formatSeconds(run.average_latency_seconds)}
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-400">
                        {formatDate(run.created_at)}
                      </td>

                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300">
                          View
                          <ChevronRight size={15} />
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>


      {/* Selected run details */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111c32]">
        <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <BrainCircuit size={19} className="text-violet-400" />
              <h2 className="text-lg font-bold text-white">
                Question-Level Analysis
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Individual benchmark answers and their quality scores
            </p>
          </div>

          {selectedRunId && (
            <span className="w-fit rounded-lg border border-violet-400/20 bg-violet-400/10 px-3 py-1.5 text-xs font-semibold text-violet-300">
              Run #{selectedRunId}
            </span>
          )}
        </div>

        {detailsLoading ? (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-slate-400">
            <LoaderCircle size={19} className="animate-spin text-violet-400" />
            Loading question-level results...
          </div>
        ) : questionResults.length === 0 ? (
          <EmptyState
            icon={BrainCircuit}
            title="No question-level results"
            description="Select a run with available detailed results to inspect individual answers and metric scores."
          />
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {questionResults.map((result, index) => {
              const question =
                result.question ||
                result.query ||
                result.benchmark_id ||
                `Question ${index + 1}`

              const answer =
                result.answer ||
                result.generated_answer ||
                'No answer available.'

              const status = String(result.status || '').toLowerCase()

              const successful =
                status === 'success' ||
                status === 'completed' ||
                status === 'passed'

              return (
                <div key={result.id || result.benchmark_id || index} className="p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="flex gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-sm font-bold text-cyan-300">
                        {String(index + 1).padStart(2, '0')}
                      </div>

                      <div>
                        <p className="text-sm font-semibold leading-6 text-white">
                          {question}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {result.benchmark_id || 'Benchmark question'}
                        </p>
                      </div>
                    </div>

                    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                      successful
                        ? 'bg-emerald-400/10 text-emerald-300'
                        : status === 'failed'
                          ? 'bg-rose-400/10 text-rose-300'
                          : 'bg-slate-700/60 text-slate-300'
                    }`}>
                      {successful
                        ? <CheckCircle2 size={13} />
                        : status === 'failed'
                          ? <XCircle size={13} />
                          : <Activity size={13} />
                      }
                      {result.status || 'Result'}
                    </span>
                  </div>

                  <div className="mt-5 rounded-xl border border-white/[0.06] bg-[#0b1528] p-4">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Generated Answer
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-slate-300">
                      {answer}
                    </p>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                    {METRICS.map((metric) => {
                      const score = getMetricScore(result, metric.key)
                      const Icon = metric.icon

                      return (
                        <div
                          key={metric.key}
                          className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
                        >
                          <div className="flex items-center gap-2">
                            <Icon size={14} className={metric.color} />
                            <span className="truncate text-[11px] text-slate-400">
                              {metric.label}
                            </span>
                          </div>

                          <p className="mt-2 text-lg font-bold text-white">
                            {score === null ? '--' : `${score.toFixed(1)}%`}
                          </p>
                        </div>
                      )
                    })}
                  </div>

                  {result.error && (
                    <p className="mt-4 rounded-lg bg-rose-400/10 p-3 text-xs leading-5 text-rose-300">
                      {result.error}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>


      {/* Footer */}
      <div className="flex flex-col justify-between gap-2 border-t border-white/[0.06] pt-5 text-xs text-slate-600 sm:flex-row">
        <p>Enterprise RAG Knowledge Intelligence Platform</p>
        <p className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Evaluation dashboard
        </p>
      </div>
    </div>
  )
}
