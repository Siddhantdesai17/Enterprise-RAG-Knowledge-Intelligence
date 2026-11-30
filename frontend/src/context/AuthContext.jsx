
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import {
  authApi,
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const logout = useCallback(() => {
    clearAccessToken()
    setUser(null)
  }, [])

  const login = useCallback(async (email, password) => {
    const response = await authApi.login({ email, password })

    const token = response.data.access_token
    const authenticatedUser = response.data.user

    setAccessToken(token)
    setUser(authenticatedUser)

    return authenticatedUser
  }, [])

  const register = useCallback(async (payload) => {
    const response = await authApi.register(payload)
    return response.data
  }, [])

  const refreshUser = useCallback(async () => {
    const token = getAccessToken()

    if (!token) {
      setUser(null)
      return null
    }

    const response = await authApi.me()
    setUser(response.data)

    return response.data
  }, [])

  useEffect(() => {
    let mounted = true

    async function initializeAuth() {
      try {
        if (getAccessToken()) {
          const response = await authApi.me()

          if (mounted) {
            setUser(response.data)
          }
        }
      } catch {
        clearAccessToken()

        if (mounted) {
          setUser(null)
        }
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    }

    initializeAuth()

    const handleExpiredSession = () => {
      if (mounted) {
        setUser(null)
      }
    }

    window.addEventListener('auth:expired', handleExpiredSession)

    return () => {
      mounted = false
      window.removeEventListener('auth:expired', handleExpiredSession)
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, loading, login, register, logout, refreshUser],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}
