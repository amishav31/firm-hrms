import { motion } from 'framer-motion'

/** Floating glass cards — placed inside .login-art-zone only (below headline) */
export function LoginArtwork() {
  return (
    <div className="gfx-login" aria-hidden>
      <svg className="gfx-rings" viewBox="0 0 640 640" fill="none">
        <motion.circle
          cx="320"
          cy="320"
          r="210"
          stroke="url(#ringGrad)"
          strokeWidth="1.2"
          strokeDasharray="8 14"
          initial={{ rotate: 0 }}
          animate={{ rotate: 360 }}
          transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '320px 320px' }}
        />
        <motion.circle
          cx="320"
          cy="320"
          r="160"
          stroke="rgba(58,212,195,0.25)"
          strokeWidth="1"
          initial={{ rotate: 0 }}
          animate={{ rotate: -360 }}
          transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '320px 320px' }}
        />
        <circle cx="320" cy="320" r="110" stroke="rgba(226,184,109,0.2)" strokeWidth="1" />
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#3ad4c3" stopOpacity="0.7" />
            <stop offset="1" stopColor="#e2b86d" stopOpacity="0.2" />
          </linearGradient>
        </defs>
      </svg>

      <motion.div
        className="gfx-card gfx-card-a"
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <div className="gfx-card-top">
          <span className="gfx-dot teal" />
          <span>Live presence</span>
        </div>
        <div className="gfx-big">
          47<span>/50</span>
        </div>
        <svg viewBox="0 0 180 48" className="gfx-spark">
          <path
            d="M2 36 C20 34 28 18 45 22 C62 26 70 40 90 28 C110 16 120 10 140 18 C155 24 168 12 178 8"
            stroke="#3ad4c3"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M2 36 C20 34 28 18 45 22 C62 26 70 40 90 28 C110 16 120 10 140 18 C155 24 168 12 178 8 V48 H2 Z"
            fill="url(#sparkFill)"
            opacity="0.35"
          />
          <defs>
            <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#3ad4c3" />
              <stop offset="1" stopColor="#3ad4c3" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </motion.div>

      <motion.div
        className="gfx-card gfx-card-b"
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 6.2, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
      >
        <div className="gfx-icon-row">
          <div className="gfx-icon-tile">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="12" cy="12" r="8" />
              <circle cx="12" cy="12" r="3" />
              <path d="M12 4v2M12 18v2M4 12h2M18 12h2" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <div className="gfx-label">GPS lock</div>
            <div className="gfx-value">±12m</div>
          </div>
        </div>
        <div className="gfx-chip">Office geofence</div>
      </motion.div>

      <motion.div
        className="gfx-float-badge"
        animate={{ scale: [1, 1.04, 1] }}
        transition={{ duration: 3.2, repeat: Infinity }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Verified punch
      </motion.div>

      <motion.div
        className="gfx-card gfx-card-c"
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
      >
        <div className="gfx-avatar-stack">
          <span>RK</span>
          <span>AM</span>
          <span>NS</span>
          <span>+8</span>
        </div>
        <div className="gfx-label">Field team online</div>
      </motion.div>

      <svg className="gfx-people" viewBox="0 0 280 160" fill="none">
        <ellipse cx="140" cy="148" rx="110" ry="12" fill="rgba(58,212,195,0.22)" />
        <circle cx="70" cy="58" r="20" fill="#243652" stroke="#3ad4c3" strokeWidth="2.2" />
        <path
          d="M40 132c4-30 15-44 30-44s26 14 30 44"
          fill="#1a2b42"
          stroke="#3ad4c3"
          strokeWidth="2.2"
        />
        <circle cx="140" cy="46" r="22" fill="#3a2f22" stroke="#efc07a" strokeWidth="2.2" />
        <path
          d="M105 132c5-34 17-50 35-50s30 16 35 50"
          fill="#2a2318"
          stroke="#efc07a"
          strokeWidth="2.2"
        />
        <circle cx="210" cy="58" r="19" fill="#243652" stroke="#7eb6ff" strokeWidth="2.2" />
        <path
          d="M182 132c3-28 13-42 28-42s25 14 28 42"
          fill="#1a2b42"
          stroke="#7eb6ff"
          strokeWidth="2.2"
        />
        <circle cx="70" cy="54" r="6" fill="#3ad4c3" opacity="0.85" />
        <circle cx="140" cy="42" r="6" fill="#efc07a" opacity="0.85" />
        <circle cx="210" cy="54" r="6" fill="#7eb6ff" opacity="0.85" />
      </svg>
    </div>
  )
}

export function AdminArtwork() {
  return (
    <div className="gfx-admin" aria-hidden>
      <svg className="gfx-admin-bg" viewBox="0 0 520 280" fill="none">
        <defs>
          <linearGradient id="adminWash" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#3ad4c3" stopOpacity="0.2" />
            <stop offset="0.55" stopColor="#7eb6ff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#e2b86d" stopOpacity="0.16" />
          </linearGradient>
          <radialGradient id="adminGlow" cx="0.3" cy="0.3" r="0.7">
            <stop stopColor="#3ad4c3" stopOpacity="0.35" />
            <stop offset="1" stopColor="#3ad4c3" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="520" height="280" rx="28" fill="url(#adminWash)" />
        <circle cx="120" cy="90" r="90" fill="url(#adminGlow)" />
        <g opacity="0.9">
          <rect x="48" y="150" width="28" height="70" rx="8" fill="#3ad4c3" opacity="0.35" />
          <rect x="86" y="120" width="28" height="100" rx="8" fill="#3ad4c3" opacity="0.55" />
          <rect x="124" y="96" width="28" height="124" rx="8" fill="#3ad4c3" opacity="0.8" />
          <rect x="162" y="132" width="28" height="88" rx="8" fill="#e2b86d" opacity="0.55" />
          <rect x="200" y="110" width="28" height="110" rx="8" fill="#7eb6ff" opacity="0.45" />
        </g>
        <motion.circle cx="360" cy="90" r="46" stroke="rgba(232,236,242,0.15)" strokeWidth="1" />
        <motion.g
          animate={{ rotate: 360 }}
          transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '360px 90px' }}
        >
          <circle cx="360" cy="44" r="6" fill="#3ad4c3" />
          <circle cx="406" cy="90" r="4" fill="#e2b86d" />
          <circle cx="360" cy="136" r="5" fill="#7eb6ff" />
        </motion.g>
        <g transform="translate(300,140)">
          <circle cx="30" cy="24" r="14" fill="#1c2738" stroke="#3ad4c3" />
          <circle cx="58" cy="22" r="14" fill="#1c2738" stroke="#e2b86d" />
          <circle cx="86" cy="24" r="14" fill="#1c2738" stroke="#7eb6ff" />
          <path d="M8 78c3-22 12-34 22-34s19 12 22 34" fill="#152033" stroke="#3ad4c3" />
          <path d="M36 78c3-24 13-36 22-36s19 12 22 36" fill="#152033" stroke="#e2b86d" />
          <path d="M64 78c3-22 12-34 22-34s19 12 22 34" fill="#152033" stroke="#7eb6ff" />
        </g>
        <g transform="translate(390,168)">
          <rect
            width="96"
            height="40"
            rx="12"
            fill="rgba(10,14,22,0.75)"
            stroke="rgba(58,212,195,0.35)"
          />
          <circle cx="22" cy="20" r="7" fill="#3ad4c3" />
          <path d="M19 20l2 2 4-4" stroke="#041310" strokeWidth="1.6" strokeLinecap="round" />
          <text x="36" y="24" fill="#e8ecf2" fontSize="11" fontFamily="Sora, sans-serif">
            On track
          </text>
        </g>
      </svg>
    </div>
  )
}

export function PunchArtwork() {
  return (
    <div className="gfx-punch" aria-hidden>
      <motion.div
        className="gfx-phone"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <div className="gfx-phone-notch" />
        <div className="gfx-phone-screen">
          <div className="gfx-radar">
            <span />
            <span />
            <span />
            <i />
          </div>
          <div className="gfx-phone-meta">
            <strong>Office</strong>
            <em>Verified · 09:04</em>
          </div>
        </div>
      </motion.div>

      <motion.div
        className="gfx-orbit-chip chip-cam"
        animate={{ y: [0, 6, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="7" width="14" height="11" rx="2" />
          <path d="M17 10l4-2v8l-4-2" strokeLinejoin="round" />
          <circle cx="10" cy="12.5" r="2.2" />
        </svg>
        Selfie
      </motion.div>

      <motion.div
        className="gfx-orbit-chip chip-pin"
        animate={{ y: [0, -7, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M12 21s6-5.2 6-10a6 6 0 10-12 0c0 4.8 6 10 6 10z" />
          <circle cx="12" cy="11" r="2.2" />
        </svg>
        GPS
      </motion.div>

      <div className="gfx-ring-pulse" />
    </div>
  )
}

export function MetricSpark({ tone = 'teal' }: { tone?: 'teal' | 'amber' | 'blue' }) {
  const stroke = tone === 'amber' ? '#e2b86d' : tone === 'blue' ? '#7eb6ff' : '#3ad4c3'
  return (
    <svg className="metric-spark" viewBox="0 0 120 36" fill="none" aria-hidden>
      <path
        d="M2 26 C14 24 18 10 30 14 C42 18 46 28 60 18 C74 8 82 6 96 12 C106 16 112 10 118 8"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="118" cy="8" r="3" fill={stroke} />
    </svg>
  )
}
