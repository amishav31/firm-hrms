import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { PunchArtwork } from '../components/Graphics'
import { Shell, type EmployeeTab } from '../components/Shell'
import {
  ApiError,
  api,
  formatTime,
  prefetchGeo,
  todayISO,
  type Leave,
  type LeaveBalance,
  type Punch,
} from '../lib/api'
import { useAuth } from '../lib/auth'
import { HolidaysModule } from './admin/AdminModules'
import { PunchCaptureModal } from '../components/PunchCaptureModal'
import { ChangePasswordForm } from '../components/ChangePasswordForm'

export function EmployeeDashboard() {
  const { user, logout } = useAuth()
  const token = user?.token ?? ''
  const [tab, setTab] = useState<EmployeeTab>('Home')
  const [punches, setPunches] = useState<Punch[]>([])
  const [balance, setBalance] = useState<LeaveBalance | null>(null)
  const [leaves, setLeaves] = useState<Leave[]>([])
  const [error, setError] = useState('')
  const [okMsg, setOkMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [punchBusy, setPunchBusy] = useState(false)
  const [pendingType, setPendingType] = useState<'in' | 'out' | null>(null)
  const [note, setNote] = useState('')
  const [showLeave, setShowLeave] = useState(false)
  const [leaveForm, setLeaveForm] = useState({
    type: 'Casual',
    from: todayISO(),
    to: todayISO(),
    reason: '',
  })

  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const dayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  const load = useCallback(async () => {
    if (!token) return
    setError('')
    try {
      const [mine, bal, lv] = await Promise.all([
        api.punchesMine(token),
        api.leaveBalance(token),
        api.leaves(token),
      ])
      setPunches(mine)
      setBalance(bal)
      setLeaves(lv)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout()
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [token, logout])

  useEffect(() => {
    void load()
    // Warm GPS/Wi‑Fi location so punch can resolve in <5s (often instantly from cache)
    prefetchGeo()
  }, [load])

  const todayFromTs = useMemo(() => {
    const d = todayISO()
    return punches.filter((p) => {
      try {
        return new Date(p.ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === d
      } catch {
        return false
      }
    })
  }, [punches])

  const lastToday = todayFromTs[0]
  const nextType: 'in' | 'out' = !lastToday ? 'in' : lastToday.type === 'in' ? 'out' : 'in'
  const onPremises = lastToday?.type === 'in'
  const pendingLeaves = leaves.filter((l) => l.status === 'Pending')

  const startPunch = (type: 'in' | 'out') => {
    setPendingType(type)
    setOkMsg('')
    setError('')
  }

  const submitPunch = async (payload: {
    selfie: string
    lat: number
    lng: number
    acc?: number
  }) => {
    if (!pendingType) return
    setPunchBusy(true)
    setError('')
    try {
      const res = await api.punch(token, {
        type: pendingType,
        lat: payload.lat,
        lng: payload.lng,
        acc: payload.acc,
        selfie: payload.selfie,
        note: note || undefined,
      })
      setOkMsg(`Punched ${pendingType} · ${res.mode}${res.site ? ` · ${res.site}` : ''}`)
      setNote('')
      setPendingType(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Punch failed')
    } finally {
      setPunchBusy(false)
    }
  }

  const submitLeave = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await api.requestLeave(token, leaveForm)
      setShowLeave(false)
      setOkMsg('Leave request submitted')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Leave request failed')
    }
  }

  const balRows = balance
    ? (['Casual', 'Sick', 'Earned'] as const).map((t) => {
        const b = balance[t] || { total: 0, used: 0, pending: 0 }
        const left = Math.max(0, b.total - b.used - b.pending)
        const pct = b.total ? Math.round((left / b.total) * 100) : 0
        return { t, left, total: b.total, pct }
      })
    : []

  if (!user) return null

  return (
    <Shell
      role="employee"
      name={user.name}
      active={tab}
      onNavigate={(t) => setTab(t as EmployeeTab)}
      onLogout={logout}
    >
      {pendingType && (
        <PunchCaptureModal
          type={pendingType}
          note={note}
          busy={punchBusy}
          token={token}
          onCancel={() => {
            if (!punchBusy) setPendingType(null)
          }}
          onConfirm={(payload) => void submitPunch(payload)}
        />
      )}

      {error && (
        <div className="form-error" style={{ marginBottom: 14 }} role="alert">
          {error}
        </div>
      )}
      {okMsg && (
        <div className="form-ok" style={{ marginBottom: 14 }} role="status">
          {okMsg}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28 }}
        >
          {(tab === 'Home' || tab === 'Attendance') && (
            <>
              {tab === 'Home' && (
                <div className="topbar">
                  <div className="greeting">
                    <div className="eyebrow">{dayLabel}</div>
                    <h1>Hello, {user.name.split(' ')[0]}.</h1>
                    <p>
                      {loading
                        ? 'Loading your desk…'
                        : onPremises
                          ? 'You’re checked in. Use Attendance to punch out.'
                          : 'Ready to punch in from the Attendance tab.'}
                    </p>
                  </div>
                  <div className="top-actions">
                    <button type="button" className="btn-ghost" onClick={() => setTab('Leave')}>
                      Request leave
                    </button>
                    <button type="button" className="btn-solid" onClick={() => void load()}>
                      Refresh
                    </button>
                  </div>
                </div>
              )}

              {tab === 'Attendance' && (
                <div className="page-head">
                  <div>
                    <h2>Attendance</h2>
                    <p>Punch with GPS + selfie · offline sync supported by API</p>
                  </div>
                </div>
              )}

              <div className={tab === 'Home' ? 'dash dash-employee' : 'dash'} style={tab === 'Attendance' ? { gridTemplateColumns: '1fr' } : undefined}>
                <motion.section className="punch punch-hero">
                  <div>
                    <div
                      className="punch-status"
                      style={{ color: onPremises ? 'var(--ok)' : 'var(--amber)' }}
                    >
                      <i style={{ background: onPremises ? 'var(--ok)' : 'var(--amber)' }} />
                      {onPremises ? 'On premises / punched in' : 'Not punched in'}
                    </div>
                    <h2>{onPremises ? 'Ready when you leave.' : 'Ready when you are.'}</h2>
                    <div className="clock">
                      Local time {time}
                      {lastToday
                        ? ` · Last: ${lastToday.type} (${lastToday.mode || '—'})`
                        : ' · No punch today'}
                    </div>
                    <div className="field" style={{ marginTop: 16, maxWidth: 320 }}>
                      <label htmlFor="note">Visit note (optional)</label>
                      <input
                        id="note"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Client visit, WFH, etc."
                      />
                    </div>
                    <div className="punch-cta">
                      <motion.button
                        type="button"
                        className="btn-primary"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        disabled={punchBusy}
                        onClick={() => startPunch(nextType)}
                      >
                        {punchBusy ? 'Submitting…' : nextType === 'in' ? 'Punch in' : 'Punch out'}
                      </motion.button>
                    </div>
                  </div>
                  <PunchArtwork />
                </motion.section>

                {tab === 'Home' && (
                  <motion.section className="panel balances">
                    <div className="panel-head">
                      <h3>Leave balance</h3>
                      <div className="meta">This year</div>
                    </div>
                    <div className="balance-stack">
                      {balRows.map((r, i) => (
                        <div className="balance-row" key={r.t}>
                          <div className="name">{r.t}</div>
                          <div className="left">
                            <AnimatedNumber value={r.left} /> / {r.total} left
                          </div>
                          <div className={`bar${i === 1 ? ' amber' : i === 2 ? ' rose' : ''}`}>
                            <motion.span
                              initial={{ width: 0 }}
                              animate={{ width: `${r.pct}%` }}
                              transition={{ delay: 0.2 + i * 0.08, duration: 0.7 }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.section>
                )}

                <motion.section className="panel timeline" style={tab === 'Attendance' ? { gridColumn: '1 / -1' } : undefined}>
                  <div className="panel-head">
                    <h3>Recent punches</h3>
                    <div className="meta">{punches.length} records</div>
                  </div>
                  <div className="timeline-list">
                    {punches.length === 0 && (
                      <div style={{ color: 'var(--mist)', fontSize: 13 }}>No punches yet.</div>
                    )}
                    {punches.slice(0, tab === 'Attendance' ? 20 : 6).map((p) => (
                      <div className="tl-item" key={p.ts + p.type}>
                        <div className="tl-time">{formatTime(p.ts)}</div>
                        <div className="tl-rail">
                          <div className={`tl-dot${p.mode === 'field' ? ' amber' : ''}`} />
                        </div>
                        <div className="tl-body">
                          <div className="title">
                            Punched {p.type}
                            {p.mode ? ` · ${p.mode}` : ''}
                          </div>
                          <div className="desc">{new Date(p.ts).toLocaleString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.section>

                {tab === 'Home' && (
                  <>
                    <motion.section className="panel leave">
                      <div className="panel-head">
                        <h3>Open requests</h3>
                        <div className="meta">{pendingLeaves.length} pending</div>
                      </div>
                      {pendingLeaves.length === 0 ? (
                        <div style={{ color: 'var(--mist)', fontSize: 13 }}>No pending leave.</div>
                      ) : (
                        pendingLeaves.slice(0, 2).map((l) => (
                          <div
                            key={l.id}
                            style={{
                              padding: 14,
                              borderRadius: 14,
                              border: '1px solid rgba(239,192,122,0.28)',
                              background: 'var(--amber-soft)',
                              marginBottom: 8,
                            }}
                          >
                            <div style={{ fontWeight: 500, fontSize: 14 }}>
                              {l.type} · {l.from_d} → {l.to_d}
                            </div>
                          </div>
                        ))
                      )}
                      <button
                        type="button"
                        className="btn-solid"
                        style={{ width: '100%', marginTop: 8 }}
                        onClick={() => setTab('Leave')}
                      >
                        Leave desk
                      </button>
                    </motion.section>
                  </>
                )}
              </div>
            </>
          )}

          {tab === 'Leave' && (
            <div className="module">
              <div className="page-head">
                <div>
                  <h2>Leave</h2>
                  <p>Balances and requests</p>
                </div>
                <button type="button" className="btn-solid" onClick={() => setShowLeave(true)}>
                  New request
                </button>
              </div>
              <div className="panel" style={{ marginBottom: 16 }}>
                <div className="balance-stack">
                  {balRows.map((r, i) => (
                    <div className="balance-row" key={r.t}>
                      <div className="name">{r.t}</div>
                      <div className="left">
                        {r.left} / {r.total} left
                      </div>
                      <div className={`bar${i === 1 ? ' amber' : i === 2 ? ' rose' : ''}`}>
                        <span style={{ width: `${r.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="panel table-panel">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>From</th>
                      <th>To</th>
                      <th>Reason</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaves.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ color: 'var(--mist)' }}>
                          No leave history.
                        </td>
                      </tr>
                    )}
                    {leaves.map((l) => (
                      <tr key={l.id}>
                        <td>{l.type}</td>
                        <td>{l.from_d}</td>
                        <td>{l.to_d}</td>
                        <td>{l.reason || '—'}</td>
                        <td>
                          <span
                            className={`pill ${
                              l.status === 'Approved'
                                ? 'pill-ok'
                                : l.status === 'Pending'
                                  ? 'pill-amber'
                                  : 'pill-teal'
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'Holidays' && (
            <HolidaysModule token={token} onError={setError} canEdit={false} />
          )}

          {tab === 'Account' && (
            <div className="module">
              <div className="page-head">
                <div>
                  <h2>Account</h2>
                  <p>Set or update your login password</p>
                </div>
              </div>
              <div style={{ maxWidth: 420 }}>
                <ChangePasswordForm token={token} />
              </div>
            </div>
          )}

          {/* Payslips tab hidden for now */}
        </motion.div>
      </AnimatePresence>

      {showLeave && (
        <div className="modal-backdrop" onClick={() => setShowLeave(false)}>
          <motion.form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitLeave}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <h3>Request leave</h3>
            <p className="sub">Posts to /api/leaves</p>
            <div className="field">
              <label>Type</label>
              <select
                value={leaveForm.type}
                onChange={(e) => setLeaveForm({ ...leaveForm, type: e.target.value })}
                style={{
                  border: '1px solid var(--line-strong)',
                  background: 'rgba(5,7,13,0.45)',
                  color: 'var(--ivory)',
                  borderRadius: 14,
                  padding: '14px 16px',
                }}
              >
                <option>Casual</option>
                <option>Sick</option>
                <option>Earned</option>
                <option>Unpaid</option>
              </select>
            </div>
            <div className="field">
              <label>From</label>
              <input
                type="date"
                required
                value={leaveForm.from}
                onChange={(e) => setLeaveForm({ ...leaveForm, from: e.target.value })}
              />
            </div>
            <div className="field">
              <label>To</label>
              <input
                type="date"
                required
                value={leaveForm.to}
                onChange={(e) => setLeaveForm({ ...leaveForm, to: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Reason</label>
              <input
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowLeave(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                Submit
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </Shell>
  )
}
