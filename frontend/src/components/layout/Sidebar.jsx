
import { NavLink, useNavigate } from 'react-router-dom'

import {
  LayoutDashboard,
  Files,
  MessageSquare,
  ChartNoAxesCombined,
  Network,
  BrainCircuit,
  LogOut,
} from 'lucide-react'

import { useAuth } from '../../context/AuthContext'

const links = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Documents', path: '/documents', icon: Files },
  { name: 'AI Knowledge Chat', path: '/chat', icon: MessageSquare },
  { name: 'RAG Evaluation', path: '/evaluation', icon: ChartNoAxesCombined },
  { name: 'Knowledge Graph', path: '/knowledge-graph', icon: Network },
]

export default function Sidebar() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside className="fixed left-0 top-0 flex h-screen w-64 flex-col bg-slate-950 text-white">
      <div className="flex items-center gap-3 border-b border-slate-800 px-6 py-6">
        <div className="rounded-xl bg-blue-600 p-2">
          <BrainCircuit size={25} />
        </div>

        <div>
          <h1 className="text-sm font-bold">Enterprise RAG</h1>
          <p className="text-xs text-slate-400">
            Knowledge Intelligence
          </p>
        </div>
      </div>

      <div className="px-4 py-6">
        <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Workspace
        </p>

        <nav className="space-y-2">
          {links.map(({ name, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`
              }
            >
              <Icon size={19} />
              {name}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="mt-auto border-t border-slate-800 p-5">
        <p className="text-xs text-slate-400">AI Platform</p>
        <p className="mt-1 text-sm font-medium">
          Development Environment
        </p>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-5 flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-300 transition hover:bg-red-500/10 hover:text-red-400"
        >
          <LogOut size={18} />
          Sign out
        </button>
      </div>
    </aside>
  )
}
