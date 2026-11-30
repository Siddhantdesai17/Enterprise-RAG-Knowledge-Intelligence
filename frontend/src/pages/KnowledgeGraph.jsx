
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  BrainCircuit,
  Building2,
  CircleDot,
  Database,
  FileText,
  GitBranch,
  Network,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  Workflow,
  X,
} from 'lucide-react'

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts'

import {
  getKnowledgeGraphOverview,
  getKnowledgeGraph,
  searchKnowledgeGraphEntities,
  getKnowledgeGraphEntityDetails,
} from '../services/api'

const COLORS = [
  '#22d3ee',
  '#a78bfa',
  '#fbbf24',
  '#34d399',
  '#fb7185',
  '#60a5fa',
]

const TYPE_STYLES = {
  PERSON: {
    color: '#22d3ee',
    background: 'rgba(34,211,238,0.12)',
    border: 'rgba(34,211,238,0.55)',
    icon: UserRound,
  },
  DEPARTMENT: {
    color: '#a78bfa',
    background: 'rgba(167,139,250,0.12)',
    border: 'rgba(167,139,250,0.55)',
    icon: Building2,
  },
  POLICY: {
    color: '#fbbf24',
    background: 'rgba(251,191,36,0.12)',
    border: 'rgba(251,191,36,0.55)',
    icon: ShieldCheck,
  },
  DOCUMENT: {
    color: '#34d399',
    background: 'rgba(52,211,153,0.12)',
    border: 'rgba(52,211,153,0.55)',
    icon: FileText,
  },
  DEFAULT: {
    color: '#60a5fa',
    background: 'rgba(96,165,250,0.12)',
    border: 'rgba(96,165,250,0.55)',
    icon: CircleDot,
  },
}

const getTypeStyle = (type) =>
  TYPE_STYLES[String(type || '').toUpperCase()] || TYPE_STYLES.DEFAULT

const getArray = (value) => Array.isArray(value) ? value : []

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.detail || error?.message || fallback

const formatNumber = (value) =>
  Number(value || 0).toLocaleString()

function EntityNode({ data, selected }) {
  const style = getTypeStyle(data.entity_type)
  const Icon = style.icon

  return (
    <div
      className="min-w-[190px] rounded-xl border px-4 py-3 shadow-xl transition-all duration-200"
      style={{
        background: '#101d32',
        borderColor: selected ? '#ffffff' : style.border,
        boxShadow: selected
          ? `0 0 0 2px ${style.color}, 0 0 28px ${style.color}35`
          : `0 8px 28px rgba(0,0,0,0.28)`,
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-2 !border-slate-900"
        style={{ background: style.color }}
      />

      <div className="flex items-center gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
          style={{ background: style.background, color: style.color }}
        >
          <Icon size={19} />
        </div>

        <div className="min-w-0">
          <p className="max-w-[145px] truncate text-sm font-semibold text-slate-100">
            {data.name}
          </p>
          <span
            className="mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider"
            style={{
              background: style.background,
              color: style.color,
            }}
          >
            {data.entity_type || 'ENTITY'}
          </span>
        </div>
      </div>

      {data.description && (
        <p className="mt-3 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
          {data.description}
        </p>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-2 !border-slate-900"
        style={{ background: style.color }}
      />
    </div>
  )
}

const nodeTypes = {
  entity: EntityNode,
}

function StatCard({ title, value, subtitle, icon: Icon, accent }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-700/70 bg-[#111f35] p-5 shadow-lg transition hover:-translate-y-1 hover:border-slate-500">
      <div
        className="absolute -right-8 -top-8 h-28 w-28 rounded-full blur-3xl opacity-15"
        style={{ background: accent }}
      />

      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {title}
          </p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-white">
            {value}
          </p>
          <p className="mt-2 text-xs text-slate-500">{subtitle}</p>
        </div>

        <div
          className="rounded-xl p-3"
          style={{
            color: accent,
            background: `${accent}18`,
          }}
        >
          <Icon size={22} />
        </div>
      </div>
    </div>
  )
}

function SectionHeading({ icon: Icon, title, subtitle }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <div className="rounded-lg bg-cyan-400/10 p-2 text-cyan-300">
        <Icon size={19} />
      </div>
      <div>
        <h3 className="font-semibold text-white">{title}</h3>
        {subtitle && (
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        )}
      </div>
    </div>
  )
}

function EmptyPanel({ message }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center text-center">
      <Network size={30} className="text-slate-600" />
      <p className="mt-3 max-w-sm text-sm text-slate-400">{message}</p>
    </div>
  )
}

function DetailRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-700/60 py-3 last:border-0">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-right text-xs font-medium text-slate-200">
        {value || '—'}
      </span>
    </div>
  )
}

function RelationshipItem({ relationship, direction }) {
  const isIncoming = direction === 'incoming'

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/40 p-3">
      <div className="flex items-center gap-2">
        {isIncoming ? (
          <ArrowDownLeft size={15} className="shrink-0 text-violet-300" />
        ) : (
          <ArrowUpRight size={15} className="shrink-0 text-cyan-300" />
        )}

        <span className="text-xs font-semibold text-slate-200">
          {relationship.relation || 'RELATED_TO'}
        </span>
      </div>

      <p className="mt-2 text-xs text-slate-400">
        {isIncoming
          ? `From: ${relationship.source_name || relationship.source || '—'}`
          : `To: ${relationship.target_name || relationship.target || '—'}`}
      </p>

      {relationship.description && (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          {relationship.description}
        </p>
      )}
    </div>
  )
}

export default function KnowledgeGraph() {
  const [overview, setOverview] = useState(null)
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] })
  const [entities, setEntities] = useState([])
  const [selectedEntity, setSelectedEntity] = useState(null)
  const [selectedId, setSelectedId] = useState(null)

  const [search, setSearch] = useState('')
  const [entityType, setEntityType] = useState('ALL')

  const [loading, setLoading] = useState(true)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadGraph = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setError('')

    try {
      const params = {
        limit: 500,
        ...(search.trim() ? { q: search.trim() } : {}),
        ...(entityType !== 'ALL' ? { entity_type: entityType } : {}),
      }

      const [overviewResult, graphResult, entityResult] =
        await Promise.all([
          getKnowledgeGraphOverview(),
          getKnowledgeGraph(params),
          searchKnowledgeGraphEntities({
            limit: 100,
            offset: 0,
            ...(search.trim() ? { q: search.trim() } : {}),
            ...(entityType !== 'ALL' ? { entity_type: entityType } : {}),
          }),
        ])

      setOverview(overviewResult)
      setGraphData({
        nodes: getArray(graphResult?.nodes),
        edges: getArray(graphResult?.edges),
      })
      setEntities(getArray(entityResult?.entities))
    } catch (err) {
      setError(
        getErrorMessage(err, 'Unable to load Knowledge Graph data.')
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [search, entityType])

  useEffect(() => {
    loadGraph()
  }, [loadGraph])

  const loadEntityDetails = useCallback(async (entityId) => {
    setSelectedId(entityId)
    setDetailsLoading(true)
    setSelectedEntity(null)

    try {
      const result = await getKnowledgeGraphEntityDetails(entityId)
      setSelectedEntity(result)
    } catch (err) {
      setError(
        getErrorMessage(err, 'Unable to load entity details.')
      )
    } finally {
      setDetailsLoading(false)
    }
  }, [])

  const graphNodes = useMemo(() => {
    const nodes = graphData.nodes

    return nodes.map((node, index) => {
      const total = nodes.length
      const angle = (2 * Math.PI * index) / Math.max(total, 1)
      const radius = Math.max(190, Math.min(360, total * 28))

      return {
        id: String(node.id),
        type: 'entity',
        position: {
          x: 430 + Math.cos(angle) * radius,
          y: 300 + Math.sin(angle) * radius,
        },
        data: {
          ...node.data,
          name: node.data?.name || `Entity ${node.id}`,
          entity_type: node.data?.entity_type || 'ENTITY',
          description: node.data?.description || '',
        },
        selected: String(node.id) === String(selectedId),
      }
    })
  }, [graphData.nodes, selectedId])

  const graphEdges = useMemo(() => {
    return graphData.edges.map((edge) => ({
      id: String(edge.id),
      source: String(edge.source),
      target: String(edge.target),
      type: 'smoothstep',
      animated: String(edge.source) === String(selectedId) ||
        String(edge.target) === String(selectedId),
      label: edge.label || edge.data?.relation || '',
      labelStyle: {
        fill: '#cbd5e1',
        fontSize: 10,
        fontWeight: 600,
      },
      labelBgStyle: {
        fill: '#14243b',
        fillOpacity: 0.95,
      },
      labelBgPadding: [6, 4],
      labelBgBorderRadius: 5,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: '#64748b',
        width: 16,
        height: 16,
      },
      style: {
        stroke: '#64748b',
        strokeWidth: 1.8,
      },
    }))
  }, [graphData.edges, selectedId])

  const entityTypes = useMemo(() => {
    const distribution =
      overview?.entity_type_distribution || {}

    return Object.keys(distribution).sort()
  }, [overview])

  const entityChartData = useMemo(() => {
    const distribution = overview?.entity_type_distribution || {}

    return Object.entries(distribution).map(([name, value]) => ({
      name,
      value: Number(value || 0),
    }))
  }, [overview])

  const relationshipChartData = useMemo(() => {
    const distribution = overview?.relationship_type_distribution || {}

    return Object.entries(distribution).map(([name, value]) => ({
      name,
      count: Number(value || 0),
    }))
  }, [overview])

  const mostConnected = getArray(overview?.most_connected_entities)

  const detailEntity =
    selectedEntity?.entity || selectedEntity?.data || selectedEntity

  const incomingRelationships = getArray(
    selectedEntity?.incoming_relationships ||
    selectedEntity?.incoming
  )

  const outgoingRelationships = getArray(
    selectedEntity?.outgoing_relationships ||
    selectedEntity?.outgoing
  )

  const onNodeClick = useCallback((_, node) => {
    loadEntityDetails(node.id)
  }, [loadEntityDetails])

  const onPaneClick = useCallback(() => {
    setSelectedId(null)
    setSelectedEntity(null)
  }, [])

  const handleSearchSubmit = (event) => {
    event.preventDefault()
    loadGraph(true)
  }

  const clearFilters = () => {
    setSearch('')
    setEntityType('ALL')
  }

  if (loading) {
    return (
      <div className="flex min-h-[65vh] flex-col items-center justify-center gap-4 bg-[#081426]">
        <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/10 p-5">
          <BrainCircuit className="animate-pulse text-cyan-300" size={36} />
        </div>
        <p className="text-sm text-slate-400">
          Loading Knowledge Graph from MySQL...
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen space-y-7 bg-[#081426] p-1 text-slate-100">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-700/60 bg-gradient-to-br from-[#142b48] via-[#10213a] to-[#241c46] p-7 shadow-2xl">
        <div className="absolute -right-20 -top-28 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="absolute -bottom-32 right-1/3 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-cyan-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Knowledge Intelligence
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Knowledge Graph
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
              Explore connected entities, discover relationships, and
              inspect the structure of your enterprise knowledge base.
            </p>
          </div>

          <button
            onClick={() => loadGraph(true)}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-5 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={refreshing ? 'animate-spin' : ''}
            />
            Refresh Graph
          </button>
        </div>

        <div className="relative mt-7 flex flex-wrap items-center gap-4 border-t border-white/10 pt-5 text-xs text-slate-300">
          <span className="inline-flex items-center gap-2">
            <Database size={15} className="text-cyan-300" />
            MySQL Knowledge Graph
          </span>
          <span className="inline-flex items-center gap-2">
            <Workflow size={15} className="text-violet-300" />
            NetworkX graph structure
          </span>
          <span className="inline-flex items-center gap-2">
            <Activity size={15} className="text-emerald-300" />
            {graphNodes.length} graph nodes loaded
          </span>
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <div className="flex-1">{error}</div>
          <button
            onClick={() => setError('')}
            className="text-rose-200 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Entities"
          value={formatNumber(overview?.total_entities)}
          subtitle="Unique knowledge entities"
          icon={Boxes}
          accent="#22d3ee"
        />
        <StatCard
          title="Relationships"
          value={formatNumber(overview?.total_relationships)}
          subtitle="Connected entity relationships"
          icon={GitBranch}
          accent="#a78bfa"
        />
        <StatCard
          title="Entity Categories"
          value={formatNumber(entityChartData.length)}
          subtitle="Distinct entity types"
          icon={CircleDot}
          accent="#fbbf24"
        />
        <StatCard
          title="Relationship Types"
          value={formatNumber(relationshipChartData.length)}
          subtitle="Distinct relationship labels"
          icon={Network}
          accent="#34d399"
        />
      </section>

      {/* Search and filter */}
      <section className="rounded-2xl border border-slate-700/70 bg-[#111f35] p-4">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-3 lg:flex-row"
        >
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search entities by name..."
              className="w-full rounded-xl border border-slate-700 bg-[#0b182b] py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-400/60"
            />
          </div>

          <select
            value={entityType}
            onChange={(event) => setEntityType(event.target.value)}
            className="rounded-xl border border-slate-700 bg-[#0b182b] px-4 py-3 text-sm text-slate-200 outline-none focus:border-cyan-400/60"
          >
            <option value="ALL">All entity types</option>
            {entityTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-900/20 transition hover:brightness-110"
          >
            Apply Filters
          </button>

          <button
            type="button"
            onClick={clearFilters}
            className="rounded-xl border border-slate-700 px-4 py-3 text-sm text-slate-300 transition hover:bg-slate-800"
          >
            Clear
          </button>
        </form>
      </section>

      {/* Main graph and entity panel */}
      <section className="grid grid-cols-1 gap-5 2xl:grid-cols-[minmax(0,1fr)_350px]">
        <div className="overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0d1b30] shadow-xl">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-700/70 px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-white">
                Interactive Entity Network
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Drag nodes, zoom, pan, and select an entity to inspect it.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 text-[10px]">
              {['PERSON', 'DEPARTMENT', 'POLICY'].map((type) => {
                const style = getTypeStyle(type)
                return (
                  <span key={type} className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: style.color }}
                    />
                    <span className="text-slate-400">{type}</span>
                  </span>
                )
              })}
            </div>
          </div>

          <div className="h-[590px] bg-[#091629]">
            {graphNodes.length === 0 ? (
              <EmptyPanel message="No graph entities match the current filters. Try clearing the search or selecting another entity type." />
            ) : (
              <ReactFlow
                nodes={graphNodes}
                edges={graphEdges}
                nodeTypes={nodeTypes}
                onNodeClick={onNodeClick}
                onPaneClick={onPaneClick}
                fitView
                fitViewOptions={{ padding: 0.25 }}
                minZoom={0.15}
                maxZoom={2}
                proOptions={{ hideAttribution: true }}
                defaultEdgeOptions={{
                  type: 'smoothstep',
                }}
              >
                <Background
                  color="#29415e"
                  gap={24}
                  size={1}
                />
                <Controls
                  className="!overflow-hidden !rounded-xl !border !border-slate-700 !bg-[#14243b] [&>button]:!border-slate-700 [&>button]:!bg-[#14243b] [&>button]:!fill-slate-200 [&>button:hover]:!bg-slate-700"
                />
                <MiniMap
                  nodeColor={(node) =>
                    getTypeStyle(node.data?.entity_type).color
                  }
                  maskColor="rgba(4, 12, 25, 0.75)"
                  className="!rounded-xl !border !border-slate-700 !bg-[#14243b]"
                />
              </ReactFlow>
            )}
          </div>
        </div>

        {/* Entity details */}
        <aside className="overflow-hidden rounded-2xl border border-slate-700/70 bg-[#111f35]">
          <div className="border-b border-slate-700/70 p-5">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-violet-400/10 p-2 text-violet-300">
                <CircleDot size={18} />
              </div>
              <div>
                <h3 className="font-semibold text-white">Entity Explorer</h3>
                <p className="text-xs text-slate-500">
                  Select an entity to inspect its connections.
                </p>
              </div>
            </div>
          </div>

          {detailsLoading ? (
            <div className="flex min-h-64 items-center justify-center">
              <RefreshCw className="animate-spin text-cyan-300" />
            </div>
          ) : detailEntity ? (
            <div className="space-y-5 p-5">
              <div>
                <span
                  className="inline-block rounded-md px-2.5 py-1 text-[10px] font-bold tracking-wider"
                  style={{
                    color: getTypeStyle(detailEntity.entity_type).color,
                    background: getTypeStyle(detailEntity.entity_type).background,
                  }}
                >
                  {detailEntity.entity_type || 'ENTITY'}
                </span>

                <h3 className="mt-3 text-xl font-bold text-white">
                  {detailEntity.name || 'Selected entity'}
                </h3>

                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {detailEntity.description || 'No description available.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-700/60 bg-slate-900/40 px-4">
                <DetailRow label="Entity ID" value={detailEntity.id} />
                <DetailRow
                  label="Entity Type"
                  value={detailEntity.entity_type}
                />
                <DetailRow
                  label="Entity Key"
                  value={detailEntity.entity_key}
                />
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Incoming Relationships
                  </h4>
                  <span className="rounded-full bg-violet-400/10 px-2 py-1 text-[10px] text-violet-300">
                    {incomingRelationships.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {incomingRelationships.length ? (
                    incomingRelationships.map((item, index) => (
                      <RelationshipItem
                        key={item.id || index}
                        relationship={item}
                        direction="incoming"
                      />
                    ))
                  ) : (
                    <p className="text-xs text-slate-600">
                      No incoming relationships.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Outgoing Relationships
                  </h4>
                  <span className="rounded-full bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-300">
                    {outgoingRelationships.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {outgoingRelationships.length ? (
                    outgoingRelationships.map((item, index) => (
                      <RelationshipItem
                        key={item.id || index}
                        relationship={item}
                        direction="outgoing"
                      />
                    ))
                  ) : (
                    <p className="text-xs text-slate-600">
                      No outgoing relationships.
                    </p>
                  )}
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedEntity(null)
                  setSelectedId(null)
                }}
                className="w-full rounded-xl border border-slate-700 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
              >
                Clear Selection
              </button>
            </div>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
              <div className="rounded-2xl bg-cyan-400/10 p-4 text-cyan-300">
                <Network size={30} />
              </div>
              <h4 className="mt-4 text-sm font-semibold text-slate-200">
                Explore an entity
              </h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Select a node in the graph to view its metadata and
                incoming and outgoing relationships.
              </p>
            </div>
          )}
        </aside>
      </section>

      {/* Analytics */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-700/70 bg-[#111f35] p-5">
          <SectionHeading
            icon={Boxes}
            title="Entity Type Distribution"
            subtitle="Distribution of entities by category"
          />

          {entityChartData.length === 0 ? (
            <EmptyPanel message="No entity type statistics available." />
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_1fr]">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={entityChartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={62}
                      outerRadius={96}
                      paddingAngle={4}
                      stroke="none"
                    >
                      {entityChartData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: '#14243b',
                        border: '1px solid #334155',
                        borderRadius: 10,
                        color: '#fff',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-3">
                {entityChartData.map((item, index) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          background: COLORS[index % COLORS.length],
                        }}
                      />
                      <span className="truncate text-xs text-slate-400">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-sm font-semibold text-white">
                      {formatNumber(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-700/70 bg-[#111f35] p-5">
          <SectionHeading
            icon={GitBranch}
            title="Relationship Type Distribution"
            subtitle="Frequency of relationship labels"
          />

          {relationshipChartData.length === 0 ? (
            <EmptyPanel message="No relationship type statistics available." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={relationshipChartData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 8 }}
                >
                  <CartesianGrid
                    stroke="#26364d"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    axisLine={{ stroke: '#334155' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#14243b',
                      border: '1px solid #334155',
                      borderRadius: 10,
                      color: '#fff',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Relationships"
                    fill="#8b5cf6"
                    radius={[7, 7, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Most connected entities */}
      <section className="rounded-2xl border border-slate-700/70 bg-[#111f35] p-5">
        <SectionHeading
          icon={Activity}
          title="Most Connected Entities"
          subtitle="Entities ranked by their graph connectivity"
        />

        {mostConnected.length === 0 ? (
          <EmptyPanel message="No connectivity statistics available." />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {mostConnected.map((entity, index) => {
              const style = getTypeStyle(entity.entity_type)
              const entityId = entity.id ?? entity.entity_id

              return (
                <button
                  key={entityId ?? entity.name}
                  onClick={() => {
                    if (entityId !== undefined && entityId !== null) {
                      loadEntityDetails(entityId)
                    }
                  }}
                  className="rounded-xl border border-slate-700/70 bg-slate-900/40 p-4 text-left transition hover:border-cyan-400/40 hover:bg-slate-800/70"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">
                      #{index + 1}
                    </span>
                    <span
                      className="rounded-md px-2 py-1 text-[9px] font-bold"
                      style={{
                        color: style.color,
                        background: style.background,
                      }}
                    >
                      {entity.entity_type || 'ENTITY'}
                    </span>
                  </div>

                  <p className="mt-3 truncate text-sm font-semibold text-white">
                    {entity.name || 'Unnamed entity'}
                  </p>

                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                    <GitBranch size={14} className="text-cyan-300" />
                    Degree: {formatNumber(entity.degree)}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Entity directory */}
      <section className="rounded-2xl border border-slate-700/70 bg-[#111f35] p-5">
        <SectionHeading
          icon={Database}
          title="Entity Directory"
          subtitle="Entities returned by the Knowledge Graph API"
        />

        {entities.length === 0 ? (
          <EmptyPanel message="No entities found for the current search." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 font-semibold">Entity</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {entities.map((entity) => {
                  const style = getTypeStyle(entity.entity_type)

                  return (
                    <tr
                      key={entity.id}
                      className="border-b border-slate-800/80 last:border-0 hover:bg-slate-800/30"
                    >
                      <td className="px-4 py-4 font-medium text-slate-200">
                        {entity.name}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className="rounded-md px-2 py-1 text-[10px] font-bold"
                          style={{
                            color: style.color,
                            background: style.background,
                          }}
                        >
                          {entity.entity_type}
                        </span>
                      </td>
                      <td className="max-w-sm truncate px-4 py-4 text-xs text-slate-500">
                        {entity.description || '—'}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <button
                          onClick={() => loadEntityDetails(entity.id)}
                          className="rounded-lg border border-cyan-400/20 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-400/10"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
