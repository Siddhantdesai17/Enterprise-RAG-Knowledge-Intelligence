
import { Outlet } from 'react-router-dom'
import { Bell, UserCircle } from 'lucide-react'

import Sidebar from './Sidebar'
import { useAuth } from '../../context/AuthContext'

export default function MainLayout() {
  const { user } = useAuth()

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar />

      <div className="ml-64 min-h-screen">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-8">
          <div>
            <p className="text-sm font-medium text-slate-500">
              Enterprise Knowledge Workspace
            </p>
          </div>

          <div className="flex items-center gap-5">
            <button
              type="button"
              className="text-slate-500 hover:text-blue-600"
              aria-label="Notifications"
            >
              <Bell size={20} />
            </button>

            <div className="flex items-center gap-2">
              <UserCircle size={25} className="text-slate-500" />

              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {user?.full_name || 'User'}
                </p>
                <p className="text-xs capitalize text-slate-500">
                  {user?.role || 'Employee'}
                  {user?.department ? ` · ${user.department}` : ''}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
