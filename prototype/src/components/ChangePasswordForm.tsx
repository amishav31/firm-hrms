import { FormEvent, useState } from 'react'
import { ApiError, api } from '../lib/api'

export function ChangePasswordForm({
  token,
  forced,
  onDone,
}: {
  token: string
  forced?: boolean
  onDone?: () => void
}) {
  const [currentPassword, setCurrent] = useState('')
  const [newPassword, setNew] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setOk('')
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters')
      return
    }
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match')
      return
    }
    setBusy(true)
    try {
      await api.changePassword(token, { currentPassword, newPassword })
      setOk('Password updated. Use it next time you sign in.')
      setCurrent('')
      setNew('')
      setConfirm('')
      onDone?.()
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not update password',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={forced ? 'modal-card' : 'panel'} onSubmit={(e) => void submit(e)}>
      <h3>{forced ? 'Set your password' : 'Change password'}</h3>
      <p className="sub">
        {forced
          ? 'For security, choose a new password before continuing.'
          : 'Choose a password only you know (8+ characters).'}
      </p>
      {error && (
        <div className="form-error" style={{ marginBottom: 12 }} role="alert">
          {error}
        </div>
      )}
      {ok && (
        <div className="form-ok" style={{ marginBottom: 12 }} role="status">
          {ok}
        </div>
      )}
      <div className="field">
        <label htmlFor="cur-pw">Current password</label>
        <input
          id="cur-pw"
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
          placeholder="Current password"
        />
      </div>
      <div className="field">
        <label htmlFor="new-pw">New password</label>
        <input
          id="new-pw"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNew(e.target.value)}
          placeholder="At least 8 characters"
        />
      </div>
      <div className="field">
        <label htmlFor="confirm-pw">Confirm new password</label>
        <input
          id="confirm-pw"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      <button type="submit" className="btn-primary" disabled={busy}>
        {busy ? 'Saving…' : forced ? 'Save & continue' : 'Update password'}
      </button>
    </form>
  )
}
