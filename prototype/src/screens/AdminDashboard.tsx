import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { AdminArtwork, MetricSpark } from '../components/Graphics'
import { Shell, type AdminTab } from '../components/Shell'
import { IconClock, IconHoliday, IconLeave, IconPeople, IconPlus } from '../components/Icons'
import {
  api,
  formatTime,
  monthISO,
  todayISO,
  type Leave,
  type Punch,
  type ReportRow,
  ApiError,
} from '../lib/api'
import { useAuth } from '../lib/auth'
import {
  AttendanceModule,
  HolidaysModule,
  LeaveModule,
  PeopleModule,
  ReportsModule,
} from './admin/AdminModules'

type TimelineItem = { time: string; title: string; desc: string; tone: 'teal' | 'amber' }

export function AdminDashboard() {
  const { user, logout } = useAuth()
  const token = user?.token ?? ''
  const [tab, setTab] = useState<AdminTab>('Overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [employees, setEmployees] = useState(0)
  const [activeStaff, setActiveStaff] = useState(0)
  const [punches, setPunches] = useState<Punch[]>([])
  const [leaves, setLeaves] = useState<Leave[]>([])
  const [report, setReport] = useState<ReportRow[]>([])
  const [busy, setBusy] = useState('')

  const month = monthISO()
  const dayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  const load = useCallback(async () => {
    if (!token) return
    setError('')
    try {
      const [emps, p, lv, rep] = await Promise.all([
        api.employees(token),
        api.punchesToday(token),
        api.leaves(token),
        api.report(token, month),
      ])
      const staff = emps.filter((e) => e.active && e.role === 'employee')
      setEmployees(emps.filter((e) => e.active).length)
      setActiveStaff(staff.length)
      setPunches(p)
      setLeaves(lv)
      setReport(rep)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout()
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }, [token, month, logout])

  useEffect(() => {
    void load()
  }, [load])

  const presentNames = useMemo(() => {
    const set = new Set<string>()
    for (const p of punches) if (p.type === 'in' && p.name) set.add(p.name)
    return set
  }, [punches])

  const presentCount = presentNames.size
  const fieldToday = punches.filter((p) => p.type === 'in' && (p.mode === 'field' || p.mode === 'site')).length
  const pendingLeaves = leaves.filter((l) => l.status === 'Pending')
  const fieldDaysMonth = report.reduce((s, r) => s + (Number(r.field_days) || 0), 0)

  const timeline: TimelineItem[] = useMemo(() => {
    const items: TimelineItem[] = []
    for (const p of punches.slice(0, 6)) {
      items.push({
        time: formatTime(p.ts),
        title: `${p.name} punched ${p.type}`,
        desc: [p.mode, p.site, p.note].filter(Boolean).join(' · ') || 'Attendance event',
        tone: p.mode === 'field' ? 'amber' : 'teal',
      })
    }
    for (const l of pendingLeaves.slice(0, 3)) {
      items.push({
        time: 'Leave',
        title: `${l.name} · ${l.type}`,
        desc: `${l.from_d} → ${l.to_d}${l.reason ? ` · ${l.reason}` : ''}`,
        tone: 'amber',
      })
    }
    return items.slice(0, 8)
  }, [punches, pendingLeaves])

  const decide = async (id: number, status: 'Approved' | 'Rejected') => {
    setBusy(`leave-${id}`)
    try {
      await api.decideLeave(token, id, status)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update leave')
    } finally {
      setBusy('')
    }
  }

  if (!user) return null

  return (
    <Shell
      role="admin"
      name={user.name}
      active={tab}
      onNavigate={(t) => setTab(t as AdminTab)}
      onLogout={logout}
    >
      {error && (
        <div className="form-error" style={{ marginBottom: 16 }} role="alert">
          {error}
        </div>
      )}

      <AnimatePresence mode="wait">
        {tab !== 'Overview' ? (
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28 }}
          >
            {tab === 'People' && <PeopleModule token={token} onError={setError} />}
            {tab === 'Attendance' && <AttendanceModule token={token} onError={setError} />}
            {tab === 'Leave' && <LeaveModule token={token} onError={setError} />}
            {tab === 'Holidays' && <HolidaysModule token={token} onError={setError} />}
            {/* Payroll & Sites hidden for now */}
            {tab === 'Reports' && <ReportsModule token={token} onError={setError} />}
          </motion.div>
        ) : (
          <motion.div
            key="Overview"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28 }}
          >
      <motion.div className="topbar" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="greeting">
          <div className="eyebrow">{dayLabel}</div>
          <h1>Good day, {user.name.split(' ')[0]}.</h1>
          <p>
            {loading
              ? 'Loading live workplace data…'
              : `${presentCount} present of ${activeStaff || employees} active staff · ${pendingLeaves.length} leave decisions waiting.`}
          </p>
        </div>
        <div className="top-actions">
          <button type="button" className="btn-ghost" onClick={() => void load()} disabled={loading}>
            Refresh
          </button>
          <button type="button" className="btn-solid" onClick={() => setTab('People')}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <IconPlus width={16} height={16} /> Add employee
            </span>
          </button>
        </div>
      </motion.div>

      <div className="dash dash-admin">
        <div className="hero-band">
          <motion.section
            className="hero-copy"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div>
              <div className="eyebrow" style={{ marginBottom: 12 }}>
                Workforce overview · {todayISO()}
              </div>
              <h2>Your team is in motion.</h2>
            </div>
            <div className="stat-row">
              <div className="stat">
                <div className="n">
                  <AnimatedNumber value={presentCount} />
                </div>
                <div className="l">Present / {activeStaff || '—'}</div>
              </div>
              <div className="stat">
                <div className="n">
                  <AnimatedNumber value={fieldToday} />
                </div>
                <div className="l">Field / site punches</div>
              </div>
              <div className="stat">
                <div className="n">
                  <AnimatedNumber value={pendingLeaves.length} />
                </div>
                <div className="l">Awaiting you</div>
              </div>
            </div>
          </motion.section>

          <motion.div className="hero-art" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <AdminArtwork />
          </motion.div>
        </div>

        <motion.div className="metrics" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="metric">
            <div className="label">Field days · {month}</div>
            <div className="value">
              <AnimatedNumber value={fieldDaysMonth} />
            </div>
            <div className="delta">From monthly report</div>
            <MetricSpark tone="teal" />
          </div>
          <div className="metric">
            <div className="label">Pending approvals</div>
            <div className="value">
              <AnimatedNumber value={pendingLeaves.length} />
            </div>
            <div className="delta">
              <span className="delta-warn">Leave queue</span>
            </div>
            <MetricSpark tone="amber" />
          </div>
          <div className="metric">
            <div className="label">Staff accounts</div>
            <div className="value">
              <AnimatedNumber value={employees} />
            </div>
            <div className="delta">Active directory</div>
            <MetricSpark tone="blue" />
          </div>
        </motion.div>

        <motion.section className="panel approvals" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="panel-head">
            <h3>Pending approvals</h3>
            <div className="meta">{pendingLeaves.length} open</div>
          </div>
          <div className="approval-list">
            {pendingLeaves.length === 0 && (
              <div style={{ color: 'var(--mist)', fontSize: 13, padding: '8px 4px' }}>
                No pending leave requests.
              </div>
            )}
            {pendingLeaves.map((l) => (
              <div key={l.id} className="approval" style={{ gridTemplateColumns: '40px 1fr auto' }}>
                <div className="avatar" style={{ width: 40, height: 40 }}>
                  {l.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <div>
                  <div className="who">
                    {l.name} · {l.type}
                  </div>
                  <div className="what">
                    {l.from_d} → {l.to_d}
                    {l.reason ? ` · ${l.reason}` : ''}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn-solid"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                      disabled={busy === `leave-${l.id}`}
                      onClick={() => void decide(l.id, 'Approved')}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                      disabled={busy === `leave-${l.id}`}
                      onClick={() => void decide(l.id, 'Rejected')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
                <span className="pill pill-amber">{l.status}</span>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section className="panel timeline" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="panel-head">
            <h3>Today’s rhythm</h3>
            <div className="meta">{punches.length} punch events</div>
          </div>
          <div className="timeline-list">
            {timeline.length === 0 && (
              <div style={{ color: 'var(--mist)', fontSize: 13 }}>No activity yet today.</div>
            )}
            {timeline.map((t) => (
              <div className="tl-item" key={t.time + t.title}>
                <div className="tl-time">{t.time}</div>
                <div className="tl-rail">
                  <div className={`tl-dot${t.tone === 'amber' ? ' amber' : ''}`} />
                </div>
                <div className="tl-body">
                  <div className="title">{t.title}</div>
                  <div className="desc">{t.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section className="panel actions" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="panel-head">
            <h3>Quick actions</h3>
            <div className="meta">Live API</div>
          </div>
          <div className="action-grid">
            <motion.button
              type="button"
              className="action-tile"
              whileHover={{ y: -2 }}
              onClick={() => setTab('Attendance')}
            >
              <div className="ico">
                <IconClock />
              </div>
              <div className="t">Review punches</div>
              <div className="d">{punches.length} events today</div>
            </motion.button>
            <motion.button
              type="button"
              className="action-tile"
              whileHover={{ y: -2 }}
              onClick={() => setTab('People')}
            >
              <div className="ico">
                <IconPeople />
              </div>
              <div className="t">Manage people</div>
              <div className="d">{employees} accounts</div>
            </motion.button>
            <motion.button
              type="button"
              className="action-tile"
              whileHover={{ y: -2 }}
              onClick={() => setTab('Leave')}
            >
              <div className="ico">
                <IconLeave />
              </div>
              <div className="t">Leave queue</div>
              <div className="d">{pendingLeaves.length} pending</div>
            </motion.button>
            <motion.button
              type="button"
              className="action-tile"
              whileHover={{ y: -2 }}
              onClick={() => setTab('Holidays')}
            >
              <div className="ico">
                <IconHoliday />
              </div>
              <div className="t">Holidays</div>
              <div className="d">Company calendar</div>
            </motion.button>
          </div>
        </motion.section>
      </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  )
}
