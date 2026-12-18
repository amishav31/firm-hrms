import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  api,
  getGeo,
  isVaguePlaceLabel,
  openCameraStream,
  reverseGeoOnDevice,
  videoFrameToSelfieJpeg,
} from '../lib/api'

type GeoState =
  | { status: 'loading'; lat?: number; lng?: number; acc?: number }
  | {
      status: 'ready'
      lat: number
      lng: number
      acc: number
      source: 'gps' | 'network' | 'ip'
      label?: string
    }
  | { status: 'error'; message: string }

function isAbortError(e: unknown) {
  return (
    (e instanceof DOMException && e.name === 'AbortError') ||
    (e instanceof Error && /interrupted by a new load request/i.test(e.message))
  )
}

export function PunchCaptureModal({
  type,
  note,
  busy,
  token,
  onCancel,
  onConfirm,
}: {
  type: 'in' | 'out'
  note?: string
  busy: boolean
  token?: string
  onCancel: () => void
  onConfirm: (payload: {
    selfie: string
    lat: number
    lng: number
    acc?: number
  }) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const camGenRef = useRef(0)
  const geoGenRef = useRef(0)
  const [camError, setCamError] = useState('')
  const [camReady, setCamReady] = useState(false)
  const [geo, setGeo] = useState<GeoState>({ status: 'loading' })
  const [preview, setPreview] = useState<string | null>(null)

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    const video = videoRef.current
    if (video) {
      video.pause()
      video.srcObject = null
    }
  }

  const startCamera = async () => {
    const gen = ++camGenRef.current
    setCamError('')
    setCamReady(false)
    stopCamera()
    try {
      const stream = await openCameraStream()
      if (gen !== camGenRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      const video = videoRef.current
      if (!video) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      video.srcObject = stream
      if (video.readyState < 1) {
        await new Promise<void>((resolve, reject) => {
          const onMeta = () => {
            cleanup()
            resolve()
          }
          const onErr = () => {
            cleanup()
            reject(new Error('Camera stream failed to load'))
          }
          const cleanup = () => {
            video.removeEventListener('loadedmetadata', onMeta)
            video.removeEventListener('error', onErr)
          }
          video.addEventListener('loadedmetadata', onMeta)
          video.addEventListener('error', onErr)
        })
      }
      if (gen !== camGenRef.current) return
      try {
        await video.play()
      } catch (e) {
        // StrictMode remount / rapid retry can abort play — ignore if superseded
        if (isAbortError(e) && gen !== camGenRef.current) return
        if (isAbortError(e)) {
          await new Promise((r) => setTimeout(r, 120))
          if (gen !== camGenRef.current) return
          await video.play()
        } else {
          throw e
        }
      }
      if (gen !== camGenRef.current) return
      setCamReady(true)
    } catch (e) {
      if (gen !== camGenRef.current) return
      if (isAbortError(e)) {
        // One more quiet retry after StrictMode double-invoke
        setTimeout(() => {
          if (camGenRef.current === gen) void startCamera()
        }, 150)
        return
      }
      setCamError(e instanceof Error ? e.message : 'Could not start camera')
    }
  }

  const startGeo = () => {
    const gen = ++geoGenRef.current
    setGeo({ status: 'loading' })
    void getGeo(token, (p) => {
      if (gen !== geoGenRef.current) return
      if (!Number.isFinite(p.acc) || p.acc === Infinity) return
      setGeo({ status: 'loading', lat: p.lat, lng: p.lng, acc: p.acc })
    })
      .then(async (g) => {
        if (gen !== geoGenRef.current) return
        // Prefer street / locality, not city-only labels like "Lucknow, Uttar Pradesh"
        let label = g.label
        if (token) {
          try {
            const place = await api.reverseGeo(token, g.lat, g.lng)
            if (gen !== geoGenRef.current) return
            if (place.label) label = place.label
          } catch {
            // keep existing / coords-only if reverse geocode fails
          }
        }
        if (isVaguePlaceLabel(label)) {
          const local = await reverseGeoOnDevice(g.lat, g.lng)
          if (gen !== geoGenRef.current) return
          if (local) label = local
        }
        if (gen !== geoGenRef.current) return
        setGeo({
          status: 'ready',
          lat: g.lat,
          lng: g.lng,
          acc: g.acc,
          source: g.source,
          label,
        })
      })
      .catch((e) => {
        if (gen !== geoGenRef.current) return
        setGeo({
          status: 'error',
          message: e instanceof Error ? e.message : 'Location unavailable',
        })
      })
  }

  useEffect(() => {
    void startCamera()
    startGeo()
    return () => {
      camGenRef.current += 1
      geoGenRef.current += 1
      stopCamera()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const capture = async () => {
    if (!videoRef.current) return
    try {
      const selfie = await videoFrameToSelfieJpeg(videoRef.current)
      setPreview(selfie)
      stopCamera()
    } catch (e) {
      setCamError(e instanceof Error ? e.message : 'Could not capture photo')
    }
  }

  const retake = async () => {
    setPreview(null)
    await startCamera()
  }

  const submit = () => {
    if (!preview || geo.status !== 'ready') return
    onConfirm({
      selfie: preview,
      lat: geo.lat,
      lng: geo.lng,
      acc: geo.acc,
    })
  }

  const close = () => {
    camGenRef.current += 1
    geoGenRef.current += 1
    stopCamera()
    onCancel()
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <motion.div
        className="modal-card punch-capture"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
      >
        <h3>Punch {type}</h3>
        <p className="sub">Live selfie + nearby location required to verify attendance</p>

        <div className="punch-cam-stage">
          {!preview ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className="punch-cam-video"
            />
          ) : (
            <img src={preview} alt="Captured selfie" className="punch-cam-video" />
          )}
          {!preview && !camReady && !camError && (
            <div className="punch-cam-overlay">Starting camera…</div>
          )}
          {camError && (
            <div className="punch-cam-overlay error">
              <div>{camError}</div>
              <button
                type="button"
                className="btn-solid"
                style={{ marginTop: 12, width: 'auto' }}
                onClick={() => void startCamera()}
              >
                Retry camera
              </button>
            </div>
          )}
        </div>

        <div className="punch-geo-row">
          {geo.status === 'loading' && (
            <span className="pill pill-amber">
              {geo.acc != null
                ? `Finding nearby… ±${Math.round(geo.acc)}m`
                : 'Getting nearby location…'}
            </span>
          )}
          {geo.status === 'ready' && (
            <span className="pill pill-ok" title={`${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)}`}>
              {geo.label && !isVaguePlaceLabel(geo.label)
                ? `${geo.label} · ±${Math.round(geo.acc)}m`
                : `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.acc)}m`}
            </span>
          )}
          {geo.status === 'error' && (
            <>
              <span className="pill pill-amber">{geo.message}</span>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '6px 10px', fontSize: 11 }}
                onClick={() => startGeo()}
              >
                Retry location
              </button>
            </>
          )}
          {note ? <span className="pill pill-teal">Note: {note}</span> : null}
        </div>

        <div className="punch-capture-actions">
          <button type="button" className="btn-ghost" onClick={close} disabled={busy}>
            Cancel
          </button>
          {!preview ? (
            <button
              type="button"
              className="btn-primary"
              style={{ width: 'auto', minWidth: 140 }}
              disabled={!camReady || busy}
              onClick={() => void capture()}
            >
              Capture selfie
            </button>
          ) : (
            <>
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => void retake()}>
                Retake
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ width: 'auto', minWidth: 140 }}
                disabled={busy || geo.status !== 'ready'}
                onClick={submit}
              >
                {busy ? 'Submitting…' : `Confirm punch ${type}`}
              </button>
            </>
          )}
        </div>
      </motion.div>
    </div>
  )
}
