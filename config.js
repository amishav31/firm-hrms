/**
 * Orion HRMS runtime configuration.
 * Loads optional .env for local/dev; production must supply real env vars.
 */
const path = require('path')
const log = require('./logger')

try {
  require('dotenv').config({ path: path.join(__dirname, '.env') })
} catch (_) {
  // dotenv optional if not installed yet during bootstrap
}

const PLACEHOLDER_SECRETS = new Set(
  [
    'secret',
    'your-secret',
    'your_secret',
    'change-me',
    'changeme',
    'jwt-secret',
    'jwt_secret',
    'orion-hrms-dev-secret-change-me',
    'dev-secret',
    'password',
    'admin',
    'test',
    'example',
  ].map((s) => s.toLowerCase()),
)

const DEV_FALLBACK_SECRET = 'orion-hrms-dev-secret-change-me'

function isProduction() {
  return String(process.env.NODE_ENV || '').toLowerCase() === 'production'
}

function assertJwtSecret(raw) {
  const secret = String(raw || '').trim()
  if (isProduction()) {
    if (!secret) {
      throw new Error('FATAL: JWT_SECRET is required when NODE_ENV=production')
    }
    if (secret.length < 64) {
      throw new Error(
        'FATAL: JWT_SECRET must be at least 64 characters in production (e.g. crypto.randomBytes(32).toString("hex"))',
      )
    }
    if (PLACEHOLDER_SECRETS.has(secret.toLowerCase()) || /change.?me|your.?secret|replace/i.test(secret)) {
      throw new Error('FATAL: JWT_SECRET looks like a placeholder — set a unique production secret')
    }
  } else if (!secret) {
    log.warn('JWT_SECRET unset — using insecure development fallback (never use in production)')
    return DEV_FALLBACK_SECRET
  } else if (secret.length < 32 || PLACEHOLDER_SECRETS.has(secret.toLowerCase())) {
    log.warn('JWT_SECRET is weak or a known placeholder — acceptable only for local development')
  }
  return secret || DEV_FALLBACK_SECRET
}

function resolvePath(envVal, fallbackRelative) {
  const raw = String(envVal || '').trim()
  if (!raw) return path.resolve(__dirname, fallbackRelative)
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw)
}

function loadConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development'
  const port = Number(process.env.PORT || 3000)
  if (!Number.isFinite(port) || port < 1 || port > 65535) {
    throw new Error(`FATAL: Invalid PORT: ${process.env.PORT}`)
  }

  const jwtSecret = assertJwtSecret(process.env.JWT_SECRET)

  const databaseUrl = String(process.env.DATABASE_URL || '').trim()
  if (!databaseUrl) {
    throw new Error(
      'FATAL: DATABASE_URL is required (e.g. postgres://orion:orion@localhost:5432/orion_hrms)',
    )
  }

  const s3Bucket = String(process.env.S3_BUCKET || '').trim()
  const awsRegion = String(process.env.AWS_REGION || 'ap-south-1').trim()
  const awsAccessKeyId = String(process.env.AWS_ACCESS_KEY_ID || '').trim()
  const awsSecretAccessKey = String(process.env.AWS_SECRET_ACCESS_KEY || '').trim()

  if (isProduction() && !s3Bucket) {
    throw new Error('FATAL: S3_BUCKET is required when NODE_ENV=production')
  }
  if (s3Bucket && (!awsAccessKeyId || !awsSecretAccessKey)) {
    log.warn('S3_BUCKET set but AWS keys missing — relying on default credential chain if available')
  }

  // Local photo fallback for development when S3 is not configured
  const photosDir = resolvePath(process.env.PHOTOS_DIR, 'photos')

  const corsOrigin = String(process.env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const tzName = process.env.TZ_NAME || 'Asia/Kolkata'
  try {
    new Date().toLocaleString('en-US', { timeZone: tzName })
  } catch (_) {
    throw new Error(`FATAL: Invalid TZ_NAME timezone: ${tzName}`)
  }

  const officeLat = process.env.OFFICE_LAT != null && process.env.OFFICE_LAT !== '' ? +process.env.OFFICE_LAT : 0
  const officeLng = process.env.OFFICE_LNG != null && process.env.OFFICE_LNG !== '' ? +process.env.OFFICE_LNG : 0
  const officeRadius =
    process.env.OFFICE_RADIUS != null && process.env.OFFICE_RADIUS !== '' ? +process.env.OFFICE_RADIUS : 200
  if (![officeLat, officeLng, officeRadius].every(Number.isFinite)) {
    throw new Error('FATAL: OFFICE_LAT, OFFICE_LNG and OFFICE_RADIUS must be numbers when set')
  }
  if (officeLat < -90 || officeLat > 90 || officeLng < -180 || officeLng > 180) {
    throw new Error('FATAL: OFFICE_LAT/OFFICE_LNG out of valid geographic range')
  }

  return {
    nodeEnv,
    isProduction: isProduction(),
    port,
    jwtSecret,
    databaseUrl,
    photosDir,
    s3Bucket,
    awsRegion,
    awsAccessKeyId,
    awsSecretAccessKey,
    corsOrigin,
    tzName,
    adminPassword: process.env.ADMIN_PASSWORD || null,
    office: { lat: officeLat, lng: officeLng, r: officeRadius },
    maxGeoAcc: +(process.env.MAX_GEO_ACC || 5000),
  }
}

module.exports = { loadConfig, isProduction, DEV_FALLBACK_SECRET }
