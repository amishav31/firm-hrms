export type Role = 'admin' | 'employee'

export type SessionUser = {
  name: string
  role: Role
  token: string
  mustChangePassword?: boolean
}

export type Employee = {
  id: number
  name: string
  email: string
  role: Role
  dept: string
  designation?: string | null
  nationality?: string | null
  gender?: string | null
  dob?: string | null
  doj?: string | null
  marital_status?: string | null
  guardian_name?: string | null
  mobile?: string | null
  ctc: number
  active: number
}

export type Punch = {
  id?: number
  type: 'in' | 'out'
  ts: string
  mode?: string
  site?: string | null
  lat?: number
  lng?: number
  acc?: number | null
  note?: string | null
  offline?: number
  name?: string
}

export type Leave = {
  id: number
  user_id: number
  name: string
  type: string
  from_d: string
  to_d: string
  reason: string
  status: 'Pending' | 'Approved' | 'Rejected'
}

export type LeaveBalance = Record<
  string,
  { total: number; used: number; pending: number }
>

export type ReportRow = {
  name: string
  dept: string
  days_present: number
  field_days: number
}

export type PayrollRow = {
  user_id: number
  name: string
  month: string
  net: number
  status: string
  bonus: number
  other: number
  data: {
    days: number
    lop: number
    basic: number
    hra: number
    spl: number
    gross: number
    pf: number
    esi: number
    pt: number
    bonus: number
    other: number
    net: number
  }
}

export type Payslip = {
  name: string
  month: string
  data: PayrollRow['data']
}

export type Site = {
  id: number
  name: string
  lat: number
  lng: number
  radius: number
}

export type Holiday = {
  id: number
  date: string
  name: string
  optional: number
}

const TOKEN_KEY = 'orion_hrms_token'
const USER_KEY = 'orion_hrms_user'

export function loadSession(): SessionUser | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY)
    const raw = localStorage.getItem(USER_KEY)
    if (!token || !raw) return null
    const u = JSON.parse(raw) as { name: string; role: Role; mustChangePassword?: boolean }
    return {
      token,
      name: u.name,
      role: u.role,
      mustChangePassword: !!u.mustChangePassword,
    }
  } catch {
    return null
  }
}

export function saveSession(session: SessionUser) {
  localStorage.setItem(TOKEN_KEY, session.token)
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      name: session.name,
      role: session.role,
      mustChangePassword: !!session.mustChangePassword,
    }),
  )
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/**
 * Same-origin API base. Production is served by Express at `/api`.
 * Dev uses the Vite proxy (`/api` → backend). Optional override: VITE_API_BASE.
 */
export function apiUrl(path: string): string {
  const base = String(import.meta.env.VITE_API_BASE || '')
    .trim()
    .replace(/\/$/, '')
  const p = path.startsWith('/') ? path : `/${path}`
  return `${base}${p}`
}

function defaultErrorMessage(status: number): string {
  if (status === 401) return 'Session expired. Please sign in again.'
  if (status === 403) return 'You do not have permission for this action.'
  if (status === 429) return 'Too many attempts. Please wait and try again.'
  if (status >= 500) return 'Server error. Please try again later.'
  if (status === 0) return 'Network error. Check your connection and try again.'
  return 'Request failed'
}

async function request<T>(
  path: string,
  opts: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = opts
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    })
  } catch {
    throw new ApiError(0, defaultErrorMessage(0))
  }
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (!res.ok) {
    const fromBody =
      data && typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: string }).error)
        : ''
    const msg = fromBody || defaultErrorMessage(res.status) || res.statusText || 'Request failed'
    // Expired / invalid token on authenticated calls — drop local session
    if (res.status === 401 && token) {
      clearSession()
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('orion:session-expired'))
      }
    }
    throw new ApiError(res.status, msg)
  }
  return data as T
}

export const api = {
  login(email: string, password: string) {
    return request<{
      token: string
      name: string
      role: Role
      mustChangePassword?: boolean
    }>('/api/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },
  changePassword(
    token: string,
    body: { currentPassword: string; newPassword: string },
  ) {
    return request<{ ok: boolean }>('/api/me/password', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    })
  },
  employees(token: string) {
    return request<Employee[]>('/api/employees', { token })
  },
  punchesToday(token: string, date?: string) {
    const q = date ? `?date=${encodeURIComponent(date)}` : ''
    return request<Punch[]>(`/api/punches2${q}`, { token })
  },
  punchesMine(token: string) {
    return request<Punch[]>('/api/punches/mine', { token })
  },
  report(token: string, month: string) {
    return request<ReportRow[]>(`/api/report?month=${encodeURIComponent(month)}`, { token })
  },
  leaves(token: string) {
    return request<Leave[]>('/api/leaves', { token })
  },
  decideLeave(token: string, id: number, status: 'Approved' | 'Rejected') {
    return request<{ ok: boolean }>(`/api/leaves/${id}`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ status }),
    })
  },
  requestLeave(
    token: string,
    body: { type: string; from: string; to: string; reason: string },
  ) {
    return request<{ ok: boolean }>('/api/leaves', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    })
  },
  leaveBalance(token: string, year?: string) {
    const q = year ? `?year=${encodeURIComponent(year)}` : ''
    return request<LeaveBalance>(`/api/leave-balance${q}`, { token })
  },
  payroll(token: string, month: string) {
    return request<PayrollRow[]>(`/api/payroll?month=${encodeURIComponent(month)}`, { token })
  },
  runPayroll(token: string, month: string) {
    return request<{ ok: boolean }>('/api/payroll/run', {
      method: 'POST',
      token,
      body: JSON.stringify({ month }),
    })
  },
  payslip(token: string, month: string) {
    return request<Payslip>(`/api/payslip?month=${encodeURIComponent(month)}`, { token })
  },
  sites(token: string) {
    return request<Site[]>('/api/sites', { token })
  },
  punch(
    token: string,
    body: {
      type: 'in' | 'out'
      lat: number
      lng: number
      acc?: number
      selfie: string
      note?: string
      clientTs?: string
    },
  ) {
    return request<{ ok: boolean; mode: string; site: string | null }>('/api/punch', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    })
  },
  createEmployee(
    token: string,
    body: {
      name: string
      email: string
      password: string
      dept?: string
      ctc?: number
      role?: string
    },
  ) {
    return request<{ ok: boolean }>('/api/employees', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    })
  },
  deactivateEmployee(token: string, id: number) {
    return request<{ ok: boolean }>(`/api/employees/${id}`, {
      method: 'DELETE',
      token,
    })
  },
  updateEmployee(
    token: string,
    id: number,
    body: {
      name?: string
      email?: string
      designation?: string
      dept?: string
      nationality?: string
      gender?: string
      dob?: string | null
      doj?: string | null
      marital_status?: string
      guardian_name?: string
      mobile?: string
      ctc?: number
      password?: string
      active?: number | boolean
    },
  ) {
    return request<{ ok: boolean }>(`/api/employees/${id}`, {
      method: 'PUT',
      token,
      body: JSON.stringify(body),
    })
  },
  setCtc(token: string, id: number, ctc: number) {
    return request<{ ok: boolean }>(`/api/employees/${id}/ctc`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ ctc }),
    })
  },
  finalizePayroll(token: string, month: string) {
    return request<{ ok: boolean }>('/api/payroll/finalize', {
      method: 'POST',
      token,
      body: JSON.stringify({ month }),
    })
  },
  adjustPayroll(
    token: string,
    body: { user_id: number; month: string; bonus: number; other: number },
  ) {
    return request<{ ok: boolean }>('/api/payroll/adjust', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    })
  },
  createSite(
    token: string,
    body: { name: string; lat: number; lng: number; radius?: number },
  ) {
    return request<{ ok: boolean }>('/api/sites', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    })
  },
  deleteSite(token: string, id: number) {
    return request<{ ok: boolean }>(`/api/sites/${id}`, {
      method: 'DELETE',
      token,
    })
  },
  holidays(token: string, year?: string) {
    const q = year ? `?year=${encodeURIComponent(year)}` : ''
    return request<Holiday[]>(`/api/holidays${q}`, { token })
  },
  createHoliday(
    token: string,
    body: { date: string; name: string; optional?: boolean },
  ) {
    return request<{ ok: boolean }>('/api/holidays', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    })
  },
  deleteHoliday(token: string, id: number) {
    return request<{ ok: boolean }>(`/api/holidays/${id}`, {
      method: 'DELETE',
      token,
    })
  },
  reverseGeo(token: string, lat: number, lng: number) {
    const q = `?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`
    return request<{ label: string; display?: string }>(`/api/geo/reverse${q}`, { token })
  },
}

/** City/state-only labels are not useful for attendance verification. */
export function isVaguePlaceLabel(label?: string | null) {
  if (!label) return true
  const parts = String(label)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  const weak = /^(gomti nagar|lucknow|uttar pradesh|india|nearby area)$/i
  return parts.length > 0 && parts.every((p) => weak.test(p))
}

/** Phone-side reverse geocode (Photon). Used when the API only returns a city name. */
export async function reverseGeoOnDevice(lat: number, lng: number): Promise<string | null> {
  try {
    const r = await fetch(`https://photon.komoot.io/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}`)
    if (!r.ok) return null
    const j = (await r.json()) as {
      features?: { properties?: Record<string, string | undefined> }[]
    }
    const p = j.features?.[0]?.properties
    if (!p) return null
    const parts = [p.name, p.street || p.housenumber, p.district || p.suburb || p.neighbourhood, p.city]
    const label = [...new Set(parts.filter(Boolean))].slice(0, 3).join(', ')
    return label && !isVaguePlaceLabel(label) ? label : null
  } catch {
    return null
  }
}

export function todayISO(tz = 'Asia/Kolkata') {
  return new Date().toLocaleDateString('en-CA', { timeZone: tz })
}

export function monthISO(tz = 'Asia/Kolkata') {
  return todayISO(tz).slice(0, 7)
}

export function prevMonthISO(tz = 'Asia/Kolkata') {
  const [y, m] = monthISO(tz).split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 2, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function formatTime(ts: string) {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ts
  }
}

export function formatInr(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n)
}

/** Capture a JPEG selfie data URL from a live video frame. */
export function videoFrameToSelfieJpeg(
  video: HTMLVideoElement,
  maxEdge = 720,
  quality = 0.72,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const vw = video.videoWidth
    const vh = video.videoHeight
    if (!vw || !vh) {
      reject(new Error('Camera not ready'))
      return
    }
    const scale = Math.min(1, maxEdge / Math.max(vw, vh))
    const w = Math.round(vw * scale)
    const h = Math.round(vh * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      reject(new Error('Canvas unavailable'))
      return
    }
    // Mirror selfie to match preview
    ctx.translate(w, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, w, h)
    resolve(canvas.toDataURL('image/jpeg', quality))
  })
}

export type GeoResult = {
  lat: number
  lng: number
  acc: number
  source: 'gps' | 'network' | 'ip'
  label?: string
}

/** Nearby is enough — accept browser fixes up to this (meters). */
export const GEO_ACCEPT_ACC_M = 2000
/** Prefer finishing early when we reach this. */
export const GEO_TARGET_ACC_M = 200
/** Hard deadline for browser fix before IP nearby fallback. */
export const GEO_WATCH_MS = 5000
/** How long a prefetched fix stays usable. */
export const GEO_CACHE_MS = 60000
/** IP / network-API nearby fallback accuracy (city / area level). */
export const GEO_IP_ACC_M = 5000

function geoErrorMessage(err: GeolocationPositionError) {
  // 1 PERMISSION_DENIED, 2 POSITION_UNAVAILABLE, 3 TIMEOUT
  if (err.code === 1) {
    return 'Location blocked. Turn on Windows Location, then allow Location for this site in the browser address bar.'
  }
  if (err.code === 2) {
    return 'Location unavailable. Enable Windows Location Services and try again.'
  }
  if (err.code === 3) {
    return 'GPS timed out. Move near a window or outdoors and retry.'
  }
  return err.message || 'Could not get location'
}

export type GeoWatchHandle = {
  promise: Promise<GeoResult>
  cancel: () => void
}

type CachedGeo = GeoResult & { at: number }

let geoCache: CachedGeo | null = null
let prefetchHandle: GeoWatchHandle | null = null

export function getCachedGeo(maxAgeMs = GEO_CACHE_MS): GeoResult | null {
  if (!geoCache) return null
  if (Date.now() - geoCache.at > maxAgeMs) return null
  if (geoCache.acc > GEO_IP_ACC_M) return null
  return {
    lat: geoCache.lat,
    lng: geoCache.lng,
    acc: geoCache.acc,
    source: geoCache.source,
    label: geoCache.label,
  }
}

function storeGeoCache(g: GeoResult) {
  if (g.acc > GEO_IP_ACC_M) return
  if (geoCache && geoCache.acc <= g.acc && Date.now() - geoCache.at < GEO_CACHE_MS) return
  geoCache = { ...g, at: Date.now() }
}

/**
 * Warm location in the background (call on employee dashboard load).
 * Makes punch feel instant when a fresh fix is already ready.
 */
export function prefetchGeo() {
  if (getCachedGeo()) return
  if (prefetchHandle) return
  prefetchHandle = watchAccurateGeo({
    timeoutMs: 12000,
    acceptAccM: GEO_ACCEPT_ACC_M,
    targetAccM: GEO_TARGET_ACC_M,
  })
  void prefetchHandle.promise
    .then((g) => storeGeoCache(g))
    .catch(() => {})
    .finally(() => {
      prefetchHandle = null
    })
}

/**
 * Browser geolocation aimed at <5s. Uses cache first; Wi‑Fi + GPS in parallel.
 * Note: true street-level GPS (<10m) still needs a GPS chip / outdoor signal — laptops mostly use Wi‑Fi.
 */
export function watchAccurateGeo(opts?: {
  onUpdate?: (partial: { lat: number; lng: number; acc: number; refining: boolean }) => void
  targetAccM?: number
  acceptAccM?: number
  timeoutMs?: number
  useCache?: boolean
}): GeoWatchHandle {
  const targetAccM = opts?.targetAccM ?? GEO_TARGET_ACC_M
  const acceptAccM = opts?.acceptAccM ?? GEO_ACCEPT_ACC_M
  const timeoutMs = opts?.timeoutMs ?? GEO_WATCH_MS
  const useCache = opts?.useCache !== false

  const watchIds: number[] = []
  let timer: ReturnType<typeof setTimeout> | null = null
  let settled = false
  let best: GeoResult | null = null
  let lastErr: GeolocationPositionError | null = null

  const cleanup = () => {
    while (watchIds.length) {
      const id = watchIds.pop()
      if (id != null) navigator.geolocation.clearWatch(id)
    }
    if (timer != null) {
      clearTimeout(timer)
      timer = null
    }
  }

  let rejectFn: ((e: Error) => void) | null = null

  const promise = new Promise<GeoResult>((resolve, reject) => {
    rejectFn = reject
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported in this browser'))
      return
    }

    const finish = (result: GeoResult | null, err?: Error) => {
      if (settled) return
      settled = true
      cleanup()
      if (result) {
        storeGeoCache(result)
        resolve(result)
      } else reject(err || new Error('Could not get accurate GPS'))
    }

    // Instant path: recent prefetched / cached fix
    if (useCache) {
      const cached = getCachedGeo()
      if (cached) {
        opts?.onUpdate?.({ ...cached, refining: false })
        finish(cached)
        return
      }
    }

    const onPos = (pos: GeolocationPosition, source: 'gps' | 'network') => {
      const next: GeoResult = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        acc: pos.coords.accuracy,
        source,
      }
      if (!best || next.acc < best.acc) best = next
      opts?.onUpdate?.({
        lat: best.lat,
        lng: best.lng,
        acc: best.acc,
        refining: best.acc > targetAccM,
      })
      // Nearby is enough — take first usable fix
      if (best.acc <= acceptAccM) finish(best)
    }

    const onErr = (err: GeolocationPositionError) => {
      lastErr = err
      if (err.code === 1) finish(null, new Error(geoErrorMessage(err)))
    }

    // Wi‑Fi / network first (fast on Windows laptops) — “nearby” is fine
    navigator.geolocation.getCurrentPosition(
      (pos) => onPos(pos, 'network'),
      onErr,
      {
        enableHighAccuracy: false,
        maximumAge: 60000,
        timeout: Math.min(4000, timeoutMs),
      },
    )
    watchIds.push(
      navigator.geolocation.watchPosition(
        (pos) => onPos(pos, 'network'),
        onErr,
        {
          enableHighAccuracy: false,
          maximumAge: 30000,
          timeout: Math.min(4000, timeoutMs),
        },
      ),
    )

    // Parallel high-accuracy when available (phones / outdoor)
    navigator.geolocation.getCurrentPosition(
      (pos) => onPos(pos, 'gps'),
      () => {},
      {
        enableHighAccuracy: true,
        maximumAge: 15000,
        timeout: timeoutMs,
      },
    )
    watchIds.push(
      navigator.geolocation.watchPosition(
        (pos) => onPos(pos, 'gps'),
        () => {},
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: timeoutMs,
        },
      ),
    )

    timer = setTimeout(() => {
      if (best && best.acc <= acceptAccM) finish(best)
      else if (best) {
        finish(
          null,
          new Error(
            `GPS accuracy ±${Math.round(best.acc)}m is too low (need ≤${acceptAccM}m). Move outdoors or near a window and retry.`,
          ),
        )
      } else {
        finish(
          null,
          new Error(
            lastErr
              ? geoErrorMessage(lastErr)
              : 'Could not get GPS within 5s. Turn on Windows Location, allow this site, then retry.',
          ),
        )
      }
    }, timeoutMs)
  })

  return {
    promise,
    cancel: () => {
      if (settled) return
      settled = true
      cleanup()
      rejectFn?.(new Error('Location cancelled'))
    },
  }
}

/** Browser nearby location, then /api/geo IP fallback if needed. */
export async function getGeo(
  token?: string,
  onUpdate?: (partial: { lat: number; lng: number; acc: number; refining: boolean }) => void,
): Promise<GeoResult> {
  try {
    return await watchAccurateGeo({ onUpdate }).promise
  } catch (browserErr) {
    if (!token) throw browserErr
    onUpdate?.({ lat: 0, lng: 0, acc: Infinity, refining: true })
    try {
      const ip = await request<{
        lat: number
        lng: number
        acc?: number
        city?: string
        region?: string
        country?: string
      }>('/api/geo', { token })
      const label = [ip.city, ip.region].filter(Boolean).join(', ') || 'Nearby area'
      const result: GeoResult = {
        lat: ip.lat,
        lng: ip.lng,
        acc: ip.acc ?? GEO_IP_ACC_M,
        source: 'ip',
        label,
      }
      storeGeoCache(result)
      return result
    } catch {
      throw browserErr instanceof Error
        ? browserErr
        : new Error('Could not detect nearby location')
    }
  }
}

export async function openCameraStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera API not available in this browser')
  }
  const attempts: MediaStreamConstraints[] = [
    { audio: false, video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } } },
    { audio: false, video: { facingMode: 'user' } },
    { audio: false, video: true },
  ]
  let lastErr: unknown
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints)
    } catch (e) {
      lastErr = e
    }
  }
  const name = lastErr instanceof DOMException ? lastErr.name : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    throw new Error('Camera blocked. Allow Camera for this site in the browser address bar, then retry.')
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    throw new Error('No camera found. Connect a webcam and retry.')
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    throw new Error('Camera is in use by another app. Close it and retry.')
  }
  throw new Error('Could not start camera. Check Windows camera privacy settings.')
}
