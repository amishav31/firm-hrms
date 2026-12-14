/**
 * Attendance selfie storage — AWS S3 in production; local disk fallback in development
 * when S3_BUCKET is unset.
 */
const fs = require('fs')
const path = require('path')
const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3')
const log = require('./logger')

let client = null
let bucket = null
let localDir = null
let mode = 'none'

function initStorage(cfg) {
  bucket = (cfg.s3Bucket || '').trim() || null
  if (bucket) {
    client = new S3Client({
      region: cfg.awsRegion || 'ap-south-1',
      credentials:
        cfg.awsAccessKeyId && cfg.awsSecretAccessKey
          ? {
              accessKeyId: cfg.awsAccessKeyId,
              secretAccessKey: cfg.awsSecretAccessKey,
            }
          : undefined,
    })
    mode = 's3'
    log.info('Photo storage: AWS S3', { bucket })
    return
  }
  if (cfg.isProduction) {
    throw new Error('FATAL: S3_BUCKET is required when NODE_ENV=production')
  }
  localDir = cfg.photosDir
  fs.mkdirSync(localDir, { recursive: true })
  mode = 'local'
  log.warn('Photo storage: local disk (dev only)', { photosDir: localDir })
}

function objectKey(userId, filename) {
  return `punches/${userId}/${filename}`
}

async function saveSelfie(userId, filename, buffer) {
  if (mode === 's3') {
    const key = objectKey(userId, filename)
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: 'image/jpeg',
      }),
    )
    return key
  }
  if (mode === 'local') {
    const full = path.join(localDir, filename)
    fs.writeFileSync(full, buffer)
    return filename
  }
  throw new Error('Photo storage not initialized')
}

async function getSelfieStream(photoKey) {
  if (!photoKey) return null
  if (mode === 's3') {
    const key = photoKey.includes('/') ? photoKey : objectKey('unknown', path.basename(photoKey))
    const out = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    )
    return { stream: out.Body, contentType: out.ContentType || 'image/jpeg' }
  }
  if (mode === 'local') {
    const full = path.join(localDir, path.basename(photoKey))
    if (!fs.existsSync(full)) return null
    return { stream: fs.createReadStream(full), contentType: 'image/jpeg' }
  }
  return null
}

async function uploadFileToS3(localPath, key) {
  if (mode !== 's3') throw new Error('S3 not configured')
  const body = fs.readFileSync(localPath)
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: 'image/jpeg',
    }),
  )
  return key
}

module.exports = {
  initStorage,
  saveSelfie,
  getSelfieStream,
  uploadFileToS3,
  objectKey,
}
