/** Lightweight production-safe logger (no secrets / PII dumps). */
function ts() {
  return new Date().toISOString()
}

function line(level, msg, meta) {
  const base = `[${ts()}] ${level.toUpperCase()} ${msg}`
  if (meta == null) {
    console[level === 'error' ? 'error' : 'log'](base)
    return
  }
  // Never log password/token/hash fields if someone passes a body-like object
  const safe = { ...meta }
  for (const k of Object.keys(safe)) {
    if (/password|token|secret|authorization|hash|aadhaar|pan/i.test(k)) {
      safe[k] = '[redacted]'
    }
  }
  console[level === 'error' ? 'error' : 'log'](base, safe)
}

module.exports = {
  info: (msg, meta) => line('info', msg, meta),
  warn: (msg, meta) => line('warn', msg, meta),
  error: (msg, meta) => line('error', msg, meta),
}
