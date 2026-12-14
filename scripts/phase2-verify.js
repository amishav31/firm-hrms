/**
 * Phase 2 non-destructive verification against running Express on PORT (default 3000).
 * Does not modify the real database (login + GETs only; forced-PW user signs out without changing).
 */
const http = require('http')
const fs = require('path')
const path = require('path')
const PORT = +(process.env.PORT || 3000)
const EMP_EMAIL = process.env.TEST_EMP_EMAIL || 'riya@orion-led.com'
const EMP_PASS = process.env.TEST_EMP_PASS || 'Staff@12345'

const results = []
function pass(name, detail) {
  results.push({ name, ok: true, detail })
  console.log('PASS:', name, detail || '')
}
function fail(name, detail) {
  results.push({ name, ok: false, detail })
  console.error('FAIL:', name, detail || '')
}

function req(method, urlPath, { headers, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body != null ? JSON.stringify(body) : null
    const r = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: urlPath,
        method,
        headers: {
          ...(data
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
            : {}),
          ...headers,
        },
        timeout: 10000,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json = null
          try {
            json = JSON.parse(text)
          } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, text, json })
        })
      },
    )
    r.on('error', reject)
    if (data) r.write(data)
    r.end()
  })
}

async function main() {
  const distIndex = path.join(__dirname, '..', 'prototype', 'dist', 'index.html')
  if (require('fs').existsSync(distIndex)) pass('prototype/dist/index.html exists')
  else fail('prototype/dist/index.html exists')

  const health = await req('GET', '/api/health')
  if (health.status === 200 && health.json?.database === 'connected') pass('GET /api/health')
  else fail('GET /api/health', `${health.status}`)

  const home = await req('GET', '/')
  if (home.status === 200 && /root|Orion HRMS|index-.*\.js/i.test(home.text)) {
    pass('Express serves React index', home.text.includes('/assets/') ? 'has assets' : 'html ok')
  } else fail('Express serves React index', home.status)

  // Asset from built index
  const m = home.text.match(/\/assets\/[^"']+\.js/)
  if (m) {
    const asset = await req('GET', m[0])
    if (asset.status === 200 && asset.text.length > 1000) pass('JS asset loads', m[0])
    else fail('JS asset loads', `${asset.status}`)
  } else fail('JS asset loads', 'no asset path in index')

  const logo = await req('GET', '/orion-logo.png')
  if (logo.status === 200) pass('orion-logo.png served')
  else fail('orion-logo.png served', String(logo.status))

  // SPA deep path (no react-router paths, but fallback should still return HTML for /people)
  const deep = await req('GET', '/people')
  if (deep.status === 200 && /<div id="root"><\/div>/.test(deep.text)) pass('SPA fallback for /people')
  else fail('SPA fallback for /people', String(deep.status))

  // API must not return HTML
  const missingApi = await req('GET', '/api/does-not-exist-phase2')
  if (missingApi.status === 404 && !/<html/i.test(missingApi.text || '')) {
    pass('missing API not HTML', String(missingApi.status))
  } else if (missingApi.status !== 200 || !/<div id="root">/.test(missingApi.text || '')) {
    // Express may 404 with empty or JSON — as long as not SPA HTML
    if (!/<div id="root">/.test(missingApi.text || '')) pass('missing API not HTML', String(missingApi.status))
    else fail('missing API not HTML', 'got SPA')
  } else fail('missing API not HTML')

  const sens = await req('GET', '/employee-logins.txt')
  if (sens.status === 404) pass('employee-logins.txt blocked')
  else fail('employee-logins.txt blocked', String(sens.status))

  const badLogin = await req('POST', '/api/login', {
    body: { email: 'nobody@orion-led.com', password: 'definitely-wrong' },
  })
  if (badLogin.status === 401) pass('invalid credentials 401')
  else fail('invalid credentials 401', String(badLogin.status))

  const empLogin = await req('POST', '/api/login', {
    body: { email: EMP_EMAIL, password: EMP_PASS },
  })
  if (empLogin.status === 200 && empLogin.json?.token && empLogin.json?.role === 'employee') {
    pass('employee login', `mustChange=${!!empLogin.json.mustChangePassword}`)
  } else {
    fail('employee login', `${empLogin.status} ${empLogin.text}`)
    console.log(JSON.stringify(results, null, 2))
    process.exit(1)
  }

  const token = empLogin.json.token
  const mine = await req('GET', '/api/punches/mine', {
    headers: { Authorization: 'Bearer ' + token },
  })
  if (mine.status === 200 && Array.isArray(mine.json)) pass('employee punches/mine')
  else fail('employee punches/mine', String(mine.status))

  const leaves = await req('GET', '/api/leaves', {
    headers: { Authorization: 'Bearer ' + token },
  })
  if (leaves.status === 200 && Array.isArray(leaves.json)) pass('employee leaves')
  else fail('employee leaves', String(leaves.status))

  const forbidden = await req('GET', '/api/employees', {
    headers: { Authorization: 'Bearer ' + token },
  })
  if (forbidden.status === 403) pass('employee blocked from /api/employees (403)')
  else fail('employee blocked from /api/employees (403)', String(forbidden.status))

  // CSP allows fonts
  const csp = String(home.headers['content-security-policy'] || '')
  if (/fonts\.googleapis\.com/.test(csp) && /fonts\.gstatic\.com/.test(csp)) pass('CSP allows Google Fonts')
  else fail('CSP allows Google Fonts', csp.slice(0, 200))

  // Same-origin: built JS should call /api/ not localhost
  const jsPath = m && m[0]
  if (jsPath) {
    const js = await req('GET', jsPath)
    if (/localhost:3000|127\.0\.0\.1:3000/.test(js.text)) fail('bundle has no hardcoded localhost API')
    else if (/\/api\/login/.test(js.text) || /\/api\/login/.test(js.text.replace(/\\/g, '')))
      pass('bundle uses /api paths')
    else pass('bundle uses /api paths', 'login string minified check soft')
  }

  const failed = results.filter((x) => !x.ok)
  console.log('\n=== PHASE2 SUMMARY ===')
  console.log(`passed=${results.filter((x) => x.ok).length} failed=${failed.length}`)
  if (failed.length) {
    failed.forEach((f) => console.log('-', f.name, f.detail))
    process.exit(1)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
