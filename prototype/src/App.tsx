import { AnimatePresence, motion } from 'framer-motion'
import { AuthProvider, useAuth } from './lib/auth'
import { AdminDashboard } from './screens/AdminDashboard'
import { EmployeeDashboard } from './screens/EmployeeDashboard'
import { Login } from './screens/Login'
import { ChangePasswordForm } from './components/ChangePasswordForm'

function Gate() {
  const { user, ready, clearMustChangePassword, logout } = useAuth()

  if (!ready) return null

  // Forced password change blocks all app navigation until complete
  if (user?.mustChangePassword) {
    return (
      <div className="app-root">
        <div className="modal-backdrop" style={{ zIndex: 80 }} role="dialog" aria-modal="true">
          <ChangePasswordForm
            token={user.token}
            forced
            onDone={() => clearMustChangePassword()}
          />
          <button
            type="button"
            className="btn-ghost"
            style={{ marginTop: 16, color: 'var(--mute)' }}
            onClick={logout}
          >
            Sign out instead
          </button>
        </div>
      </div>
    )
  }

  const key = !user ? 'login' : user.role === 'admin' ? 'admin' : 'employee'

  return (
    <div className="app-root">
      <AnimatePresence mode="wait">
        <motion.div
          key={key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          {!user && <Login />}
          {user?.role === 'admin' && <AdminDashboard />}
          {user?.role === 'employee' && <EmployeeDashboard />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
