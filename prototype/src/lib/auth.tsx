import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  api,
  clearSession,
  loadSession,
  saveSession,
  type Role,
  type SessionUser,
} from './api'

type AuthCtx = {
  user: SessionUser | null
  ready: boolean
  login: (email: string, password: string) => Promise<SessionUser>
  logout: () => void
  clearMustChangePassword: () => void
}

const AuthContext = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => loadSession())
  const [ready] = useState(true)

  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('orion:session-expired', onExpired)
    return () => window.removeEventListener('orion:session-expired', onExpired)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email.trim().toLowerCase(), password)
    const session: SessionUser = {
      token: res.token,
      name: res.name,
      role: res.role as Role,
      mustChangePassword: !!res.mustChangePassword,
    }
    saveSession(session)
    setUser(session)
    return session
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setUser(null)
  }, [])

  const clearMustChangePassword = useCallback(() => {
    setUser((prev) => {
      if (!prev) return prev
      const next = { ...prev, mustChangePassword: false }
      saveSession(next)
      return next
    })
  }, [])

  const value = useMemo(
    () => ({ user, ready, login, logout, clearMustChangePassword }),
    [user, ready, login, logout, clearMustChangePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
