import { FormEvent, useCallback, useEffect, useState } from 'react'
import {
  api,
  formatInr,
  formatTime,
  monthISO,
  todayISO,
  type Employee,
  type Holiday,
  type Leave,
  type PayrollRow,
  type Punch,
  type ReportRow,
  type Site,
} from '../../lib/api'

function PageHead({
  title,
  sub,
  actions,
}: {
  title: string
  sub?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="top-actions">{actions}</div>}
    </div>
  )
}

type ProfileForm = {
  name: string
  email: string
  password: string
  designation: string
  nationality: string
  gender: string
  dob: string
  doj: string
  marital_status: string
  guardian_name: string
  mobile: string
  ctc: string
}

const emptyProfile = (): ProfileForm => ({
  name: '',
  email: '',
  password: '',
  designation: '',
  nationality: 'Indian',
  gender: '',
  dob: '',
  doj: '',
  marital_status: '',
  guardian_name: '',
  mobile: '',
  ctc: '',
})

function profileFromEmployee(r: Employee): ProfileForm {
  return {
    name: r.name || '',
    email: r.email || '',
    password: '',
    designation: r.designation || r.dept || '',
    nationality: r.nationality || '',
    gender: r.gender || '',
    dob: r.dob || '',
    doj: r.doj || '',
    marital_status: r.marital_status || '',
    guardian_name: r.guardian_name || '',
    mobile: r.mobile || '',
    ctc: String(r.ctc ?? 0),
  }
}

export function PeopleModule({
  token,
  onError,
}: {
  token: string
  onError: (m: string) => void
}) {
  const [rows, setRows] = useState<Employee[]>([])
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState<Employee | null>(null)
  const [busy, setBusy] = useState('')
  const [form, setForm] = useState<ProfileForm>(emptyProfile())

  const load = useCallback(async () => {
    try {
      setRows(await api.employees(token))
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load people')
    }
  }, [token, onError])

  useEffect(() => {
    void load()
  }, [load])

  const openEdit = (r: Employee) => {
    setEditing(r)
    setForm(profileFromEmployee(r))
  }

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setBusy('add')
    try {
      await api.createEmployee(token, {
        name: form.name,
        email: form.email,
        password: form.password,
        dept: form.designation,
        ctc: Number(form.ctc) || 0,
      })
      setShowAdd(false)
      setForm(emptyProfile())
      await load()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add')
    } finally {
      setBusy('')
    }
  }

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setBusy('edit')
    try {
      await api.updateEmployee(token, editing.id, {
        name: form.name,
        email: form.email,
        designation: form.designation,
        nationality: form.nationality,
        gender: form.gender,
        dob: form.dob || null,
        doj: form.doj || null,
        marital_status: form.marital_status,
        guardian_name: form.guardian_name,
        mobile: form.mobile,
        ctc: Number(form.ctc) || 0,
        ...(form.password.length >= 8 ? { password: form.password } : {}),
      })
      setEditing(null)
      setForm(emptyProfile())
      await load()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update')
    } finally {
      setBusy('')
    }
  }

  const deactivate = async (id: number) => {
    setBusy(`d-${id}`)
    try {
      await api.deactivateEmployee(token, id)
      await load()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not deactivate')
    } finally {
      setBusy('')
    }
  }

  const profileFields: { key: keyof ProfileForm; label: string; type?: string; required?: boolean }[] = [
    { key: 'name', label: 'Full name', required: true },
    { key: 'email', label: 'Email / login', type: 'email', required: true },
    { key: 'designation', label: 'Designation' },
    { key: 'nationality', label: 'Nationality' },
    { key: 'gender', label: 'Gender' },
    { key: 'dob', label: 'Date of birth', type: 'date' },
    { key: 'doj', label: 'Date of joining', type: 'date' },
    { key: 'marital_status', label: 'Marital status' },
    { key: 'guardian_name', label: "Father's / husband's name" },
    { key: 'mobile', label: 'Mobile number' },
    { key: 'ctc', label: 'Monthly CTC', type: 'number' },
    { key: 'password', label: editing ? 'Reset password (optional, 8+)' : 'Password (8+)', type: 'password', required: !editing },
  ]

  return (
    <div className="module">
      <PageHead
        title="People"
        sub="Create, edit, and deactivate staff profiles"
        actions={
          <button
            type="button"
            className="btn-solid"
            onClick={() => {
              setForm(emptyProfile())
              setShowAdd(true)
            }}
          >
            Add employee
          </button>
        }
      />
      <div className="panel table-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Designation</th>
              <th>Gender</th>
              <th>DOJ</th>
              <th>Mobile</th>
              <th>Email / Login</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={!r.active ? 'row-muted' : undefined}>
                <td>
                  <div>{r.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--mist)' }}>
                    {[r.nationality, r.marital_status].filter(Boolean).join(' · ') || '—'}
                  </div>
                </td>
                <td>{r.designation || r.dept || '—'}</td>
                <td>{r.gender || '—'}</td>
                <td>{r.doj || '—'}</td>
                <td>{r.mobile || '—'}</td>
                <td>{r.email}</td>
                <td>
                  <span className={`pill ${r.active ? 'pill-ok' : 'pill-amber'}`}>
                    {r.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                      onClick={() => openEdit(r)}
                    >
                      Edit
                    </button>
                    {r.active === 1 && r.role !== 'admin' && (
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: '6px 10px', fontSize: 11 }}
                        disabled={busy === `d-${r.id}`}
                        onClick={() => void deactivate(r.id)}
                      >
                        Deactivate
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <form
            className="modal-card"
            style={{ maxWidth: 520, maxHeight: '90vh', overflow: 'auto' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={add}
          >
            <h3>Add employee</h3>
            <p className="sub">Creates a login with the details below</p>
            {profileFields
              .filter((f) => ['name', 'email', 'password', 'designation', 'ctc'].includes(f.key))
              .map((f) => (
                <div className="field" key={f.key}>
                  <label>{f.label}</label>
                  <input
                    required={!!f.required}
                    type={f.type || 'text'}
                    minLength={f.key === 'password' ? 8 : undefined}
                    value={form[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  />
                </div>
              ))}
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowAdd(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" style={{ flex: 1 }} disabled={busy === 'add'}>
                {busy === 'add' ? 'Saving…' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <form
            className="modal-card"
            style={{ maxWidth: 560, maxHeight: '90vh', overflow: 'auto' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void saveEdit(e)}
          >
            <h3>Edit profile</h3>
            <p className="sub">{editing.name} · update any field below</p>
            {profileFields.map((f) => (
              <div className="field" key={f.key}>
                <label>{f.label}</label>
                <input
                  required={f.key === 'name' || f.key === 'email'}
                  type={f.type || 'text'}
                  minLength={f.key === 'password' && form.password ? 8 : undefined}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  placeholder={f.key === 'password' ? 'Leave blank to keep current' : undefined}
                />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" style={{ flex: 1 }} disabled={busy === 'edit'}>
                {busy === 'edit' ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export function AttendanceModule({
  token,
  onError,
}: {
  token: string
  onError: (m: string) => void
}) {
  const [date, setDate] = useState(todayISO())
  const [rows, setRows] = useState<Punch[]>([])

  const load = useCallback(async () => {
    try {
      setRows(await api.punchesToday(token, date))
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load punches')
    }
  }, [token, date, onError])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="module">
      <PageHead
        title="Attendance"
        sub="Today’s punches with mode, site, notes"
        actions={
          <>
            <input
              className="inline-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <button type="button" className="btn-ghost" onClick={() => void load()}>
              Refresh
            </button>
          </>
        }
      />
      <div className="panel table-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Name</th>
              <th>Type</th>
              <th>Mode</th>
              <th>Site</th>
              <th>Note</th>
              <th>Offline</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} style={{ color: 'var(--mist)' }}>
                  No punches for this date.
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={`${r.ts}-${i}`}>
                <td>{formatTime(r.ts)}</td>
                <td>{r.name}</td>
                <td>
                  <span className={`pill ${r.type === 'in' ? 'pill-ok' : 'pill-teal'}`}>{r.type}</span>
                </td>
                <td>{r.mode || '—'}</td>
                <td>{r.site || '—'}</td>
                <td>{r.note || '—'}</td>
                <td>{r.offline ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function LeaveModule({
  token,
  onError,
}: {
  token: string
  onError: (m: string) => void
}) {
  const [rows, setRows] = useState<Leave[]>([])
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      setRows(await api.leaves(token))
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load leaves')
    }
  }, [token, onError])

  useEffect(() => {
    void load()
  }, [load])

  const decide = async (id: number, status: 'Approved' | 'Rejected') => {
    setBusy(`${id}`)
    try {
      await api.decideLeave(token, id, status)
      await load()
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Update failed')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="module">
      <PageHead title="Leave" sub="Approve or reject leave requests" />
      <div className="panel table-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Type</th>
              <th>From</th>
              <th>To</th>
              <th>Reason</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id}>
                <td>{l.name}</td>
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
                <td>
                  {l.status === 'Pending' && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-solid"
                        style={{ padding: '6px 10px', fontSize: 11 }}
                        disabled={busy === `${l.id}`}
                        onClick={() => void decide(l.id, 'Approved')}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: '6px 10px', fontSize: 11 }}
                        disabled={busy === `${l.id}`}
                        onClick={() => void decide(l.id, 'Rejected')}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function PayrollModule({
  token,
  onError,
}: {
  token: string
  onError: (m: string) => void
}) {
  const [month, setMonth] = useState(monthISO())
  const [rows, setRows] = useState<PayrollRow[]>([])
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      setRows(await api.payroll(token, month))
    } catch {
      setRows([])
    }
  }, [token, month])

  useEffect(() => {
    void load()
  }, [load])

  const run = async () => {
    setBusy('run')
    try {
      await api.runPayroll(token, month)
      await load()
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Payroll run failed')
    } finally {
      setBusy('')
    }
  }

  const finalize = async () => {
    setBusy('fin')
    try {
      await api.finalizePayroll(token, month)
      await load()
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Finalize failed')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="module">
      <PageHead
        title="Payroll"
        sub="Calculate, adjust, and finalize monthly payroll"
        actions={
          <>
            <input
              className="inline-input"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
            <button type="button" className="btn-ghost" disabled={!!busy} onClick={() => void run()}>
              {busy === 'run' ? 'Running…' : 'Calculate'}
            </button>
            <button type="button" className="btn-solid" disabled={!!busy} onClick={() => void finalize()}>
              {busy === 'fin' ? '…' : 'Finalize'}
            </button>
          </>
        }
      />
      <div className="panel table-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Gross</th>
              <th>Net</th>
              <th>LOP</th>
              <th>Bonus</th>
              <th>Other</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} style={{ color: 'var(--mist)' }}>
                  No payroll rows. Click Calculate (employees need CTC &gt; 0).
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.user_id}>
                <td>{r.name}</td>
                <td>{formatInr(r.data.gross)}</td>
                <td>{formatInr(r.net)}</td>
                <td>{r.data.lop}</td>
                <td>{r.bonus}</td>
                <td>{r.other}</td>
                <td>
                  <span className={`pill ${r.status === 'Final' ? 'pill-ok' : 'pill-amber'}`}>
                    {r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function SitesModule({
  token,
  onError,
}: {
  token: string
  onError: (m: string) => void
}) {
  const [rows, setRows] = useState<Site[]>([])
  const [form, setForm] = useState({ name: '', lat: '', lng: '', radius: '200' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setRows(await api.sites(token))
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load sites')
    }
  }, [token, onError])

  useEffect(() => {
    void load()
  }, [load])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.createSite(token, {
        name: form.name,
        lat: Number(form.lat),
        lng: Number(form.lng),
        radius: Number(form.radius) || 200,
      })
      setForm({ name: '', lat: '', lng: '', radius: '200' })
      await load()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add site')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: number) => {
    try {
      await api.deleteSite(token, id)
      await load()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete site')
    }
  }

  return (
    <div className="module">
      <PageHead title="Sites" sub="Client geofences for site-mode punches" />
      <div className="panel" style={{ marginBottom: 16 }}>
        <form
          onSubmit={add}
          style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 0.8fr auto', gap: 10 }}
        >
          <input
            className="inline-input"
            required
            placeholder="Site name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="inline-input"
            required
            placeholder="Lat"
            value={form.lat}
            onChange={(e) => setForm({ ...form, lat: e.target.value })}
          />
          <input
            className="inline-input"
            required
            placeholder="Lng"
            value={form.lng}
            onChange={(e) => setForm({ ...form, lng: e.target.value })}
          />
          <input
            className="inline-input"
            placeholder="Radius m"
            value={form.radius}
            onChange={(e) => setForm({ ...form, radius: e.target.value })}
          />
          <button type="submit" className="btn-solid" disabled={busy}>
            Add
          </button>
        </form>
      </div>
      <div className="panel table-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Lat</th>
              <th>Lng</th>
              <th>Radius</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} style={{ color: 'var(--mist)' }}>
                  No client sites yet.
                </td>
              </tr>
            )}
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{s.lat}</td>
                <td>{s.lng}</td>
                <td>{s.radius}m</td>
                <td>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: '6px 10px', fontSize: 11 }}
                    onClick={() => void remove(s.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function HolidaysModule({
  token,
  onError,
  canEdit = true,
}: {
  token: string
  onError: (m: string) => void
  canEdit?: boolean
}) {
  const [year, setYear] = useState(todayISO().slice(0, 4))
  const [rows, setRows] = useState<Holiday[]>([])
  const [form, setForm] = useState({ date: '', name: '', optional: false })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setRows(await api.holidays(token, year))
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load holidays')
    }
  }, [token, year, onError])

  useEffect(() => {
    void load()
  }, [load])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.createHoliday(token, {
        date: form.date,
        name: form.name,
        optional: form.optional,
      })
      setForm({ date: '', name: '', optional: false })
      await load()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add holiday')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: number) => {
    try {
      await api.deleteHoliday(token, id)
      await load()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete holiday')
    }
  }

  return (
    <div className="module">
      <PageHead
        title="Holidays"
        sub="Company holidays are excluded from leave day counts and payroll LOP"
        actions={
          <input
            className="inline-input"
            type="number"
            min={2020}
            max={2100}
            value={year}
            onChange={(e) => setYear(e.target.value)}
            style={{ maxWidth: 100 }}
          />
        }
      />

      {canEdit && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <form
            onSubmit={add}
            style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr auto auto', gap: 10, alignItems: 'end' }}
          >
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Date</label>
              <input
                className="inline-input"
                style={{ maxWidth: 'none', width: '100%' }}
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Name</label>
              <input
                className="inline-input"
                style={{ maxWidth: 'none', width: '100%' }}
                required
                placeholder="Republic Day"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <label className="check" style={{ paddingBottom: 10 }}>
              <input
                type="checkbox"
                checked={form.optional}
                onChange={(e) => setForm({ ...form, optional: e.target.checked })}
              />
              Optional
            </label>
            <button type="submit" className="btn-solid" disabled={busy}>
              Add
            </button>
          </form>
        </div>
      )}

      <div className="panel table-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Name</th>
              <th>Type</th>
              {canEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 4 : 3} style={{ color: 'var(--mist)' }}>
                  No holidays for {year}.
                </td>
              </tr>
            )}
            {rows.map((h) => (
              <tr key={h.id}>
                <td>{h.date}</td>
                <td>{h.name}</td>
                <td>
                  <span className={`pill ${h.optional ? 'pill-amber' : 'pill-teal'}`}>
                    {h.optional ? 'Optional' : 'Mandatory'}
                  </span>
                </td>
                {canEdit && (
                  <td>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                      onClick={() => void remove(h.id)}
                    >
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ReportsModule({
  token,
  onError,
}: {
  token: string
  onError: (m: string) => void
}) {
  const [month, setMonth] = useState(monthISO())
  const [rows, setRows] = useState<ReportRow[]>([])

  const load = useCallback(async () => {
    try {
      setRows(await api.report(token, month))
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load report')
    }
  }, [token, month, onError])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="module">
      <PageHead
        title="Reports"
        sub="Monthly presence and field days"
        actions={
          <input
            className="inline-input"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        }
      />
      <div className="panel table-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Dept</th>
              <th>Days present</th>
              <th>Field days</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} style={{ color: 'var(--mist)' }}>
                  No report data for this month.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.dept || '—'}</td>
                <td>{r.days_present}</td>
                <td>{r.field_days}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
