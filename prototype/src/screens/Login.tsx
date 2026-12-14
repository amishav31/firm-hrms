import { FormEvent, useState } from 'react'
import { motion } from 'framer-motion'
import { BrandMark } from '../components/BrandMark'
import { LoginArtwork } from '../components/Graphics'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'

export function Login() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login">
      <section className="login-stage">
        <div className="login-atmosphere" aria-hidden>
          <div className="gfx-blob gfx-blob-1" />
          <div className="gfx-blob gfx-blob-2" />
          <div className="gfx-blob gfx-blob-3" />
        </div>

        <motion.div
          className="login-brand"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="login-brand-lockup">
            <BrandMark height={72} />
            <div className="brand-word">
              <span>HRMS</span>
            </div>
          </div>
        </motion.div>

        <motion.div
          className="login-copy"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.08 }}
        >
          <div className="login-kicker">People operations, visualized</div>
          <h1>
            Work that feels as <em>designed</em> as your product.
          </h1>
          <p>
            Attendance, leave, and people ops — composed like a modern brand site, not a dusty admin
            panel.
          </p>
        </motion.div>

        <motion.div
          className="login-art-zone"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2 }}
        >
          <LoginArtwork />
        </motion.div>

        <motion.div
          className="login-meta"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.5 }}
        >
          <div>
            <small>Presence</small>
            <strong>GPS · selfie · offline</strong>
          </div>
          <div>
            <small>Leave</small>
            <strong>Balances · approvals</strong>
          </div>
          <div>
            <small>People</small>
            <strong>Profiles · roles</strong>
          </div>
        </motion.div>
      </section>

      <section className="login-panel">
        <motion.form
          className="auth-card"
          onSubmit={submit}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.12 }}
        >
          <h2>Welcome back</h2>
          <p className="sub">Sign in with your HRMS account.</p>

          <div className="field">
            <label htmlFor="email">Work email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@orion.com"
              autoComplete="username"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="auth-row">
            <label className="check">
              <input type="checkbox" defaultChecked />
              Keep me signed in
            </label>
            <span style={{ color: 'var(--mute)' }}>12h session</span>
          </div>

          <motion.button
            className="btn-primary"
            type="submit"
            disabled={loading}
            whileTap={{ scale: 0.98 }}
          >
            {loading ? 'Signing in…' : 'Enter workspace'}
          </motion.button>

        </motion.form>
      </section>
    </div>
  )
}
