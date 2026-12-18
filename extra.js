// Extension: selfie + GPS + client sites + offline sync, leave balances, payroll.
const crypto = require('crypto')
const { saveSelfie, getSelfieStream } = require('./storage')

module.exports = function (app, db, auth, today, dist, OFF, opts) {
  opts = opts || {}
  const TZ = opts.tzName || process.env.TZ_NAME || 'Asia/Kolkata'
  const r2 = (x) => Math.round(x * 100) / 100
  const ENT = {
    Casual: +process.env.LV_CASUAL || 12,
    Sick: +process.env.LV_SICK || 8,
    Earned: +process.env.LV_EARNED || 15,
  }
  const D = (s) => new Date(s + 'T00:00:00Z')
  const span = (a, b) => {
    const o = []
    for (let d = D(a); d <= D(b); d = new Date(d.getTime() + 864e5)) o.push(d.toISOString().slice(0, 10))
    return o
  }
  const holidaySet = async (from, to) => {
    const rows = await db.all('select date from holidays where date>=? and date<=?', [from, to])
    return new Set(rows.map((r) => r.date))
  }
  const ldays = async (a, b) => {
    const hol = await holidaySet(a, b)
    return span(a, b).filter((x) => D(x).getUTCDay() !== 0 && !hol.has(x)).length
  }

  const okDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '')

  app.get('/api/holidays', auth(), async (req, res) => {
    try {
      const y = String(req.query.year || today().slice(0, 4))
      res.json(await db.all('select * from holidays where substr(date,1,4)=? order by date', [y]))
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.post('/api/holidays', auth('admin'), async (req, res) => {
    const { date, name, optional } = req.body
    if (!okDate(date) || !name || !String(name).trim())
      return res.status(400).json({ error: 'Date (YYYY-MM-DD) and name required' })
    try {
      await db.run('insert into holidays(date,name,optional) values(?,?,?)', [
        date,
        String(name).trim().slice(0, 120),
        optional ? 1 : 0,
      ])
      res.json({ ok: true })
    } catch (e) {
      res.status(400).json({ error: 'Holiday already exists for this date' })
    }
  })

  app.delete('/api/holidays/:id', auth('admin'), async (req, res) => {
    try {
      await db.run('delete from holidays where id=?', [req.params.id])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/geo', auth(), async (req, res) => {
    async function fromIpapi() {
      const r = await fetch('https://ipapi.co/json/', { headers: { 'User-Agent': 'orion-hrms' } })
      if (!r.ok) throw new Error('ipapi failed')
      const j = await r.json()
      if (j.error || j.latitude == null || j.longitude == null) throw new Error(j.reason || 'no coords')
      return {
        lat: +j.latitude,
        lng: +j.longitude,
        acc: 5000,
        city: j.city || '',
        region: j.region || '',
        country: j.country_name || '',
        source: 'ip',
      }
    }
    async function fromGeojs() {
      const r = await fetch('https://get.geojs.io/v1/ip/geo.json')
      if (!r.ok) throw new Error('geojs failed')
      const j = await r.json()
      if (j.latitude == null || j.longitude == null) throw new Error('no coords')
      return {
        lat: +j.latitude,
        lng: +j.longitude,
        acc: 5000,
        city: j.city || '',
        region: j.region || '',
        country: j.country || '',
        source: 'ip',
      }
    }
    try {
      res.json(await fromIpapi())
    } catch (e1) {
      try {
        res.json(await fromGeojs())
      } catch (e2) {
        res.status(502).json({ error: 'Could not resolve network location' })
      }
    }
  })

  app.get('/api/geo/reverse', auth(), async (req, res) => {
    const lat = +req.query.lat
    const lng = +req.query.lng
    if (!Number.isFinite(lat) || !Number.isFinite(lng))
      return res.status(400).json({ error: 'lat and lng required' })
    const join = (parts) => [...new Set(parts.filter(Boolean))].slice(0, 3).join(', ')
    const isVague = (s) => {
      if (!s) return true
      const parts = String(s)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
      const weak = /^(gomti nagar|lucknow|uttar pradesh|india|nearby area)$/i
      return parts.length > 0 && parts.every((p) => weak.test(p))
    }
    async function fetchJson(url, headers) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 6500)
      try {
        const r = await fetch(url, {
          signal: ctrl.signal,
          headers: headers || { 'User-Agent': 'orion-hrms/1.0 (attendance)' },
        })
        if (!r.ok) throw new Error('fetch failed')
        return await r.json()
      } finally {
        clearTimeout(timer)
      }
    }
    async function fromPhoton() {
      const j = await fetchJson(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`)
      const p = j.features && j.features[0] && j.features[0].properties
      if (!p) throw new Error('photon empty')
      const label = join([
        p.name,
        p.street || p.housenumber,
        p.district || p.suburb || p.neighbourhood,
        p.city,
      ])
      if (!label || isVague(label)) throw new Error('photon too vague')
      return { label, display: label }
    }
    async function fromNominatim() {
      const j = await fetchJson(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=18&addressdetails=1`,
        { 'User-Agent': 'orion-hrms/1.0 (attendance)' },
      )
      const a = j.address || {}
      const street = [a.house_number, a.road || a.pedestrian || a.footway].filter(Boolean).join(' ').trim()
      const micro = a.amenity || a.building || a.office || a.shop || a.leisure || a.name
      const label = join([micro || j.name, street, a.neighbourhood || a.suburb, a.city || a.town])
      if (!label || isVague(label)) throw new Error('nominatim too vague')
      return { label, display: j.display_name || label }
    }
    async function fromBigData() {
      const j = await fetchJson(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
      )
      const informative = (j.localityInfo && j.localityInfo.informative) || []
      const admin = (j.localityInfo && j.localityInfo.administrative) || []
      const area =
        informative.find((x) => x && x.name && !/^\d+$/.test(x.name) && !/asia|time zone|railway|council/i.test(x.name))
          ?.name || admin.find((x) => x && x.adminLevel >= 8)?.name
      const label = join([area, j.locality !== j.city ? j.locality : null, j.city]) || 'Nearby area'
      return { label, display: label }
    }
    try {
      res.json(await fromPhoton())
    } catch (e1) {
      try {
        res.json(await fromNominatim())
      } catch (e2) {
        try {
          res.json(await fromBigData())
        } catch (e3) {
          res.status(502).json({ error: 'Could not resolve place name' })
        }
      }
    }
  })

  async function balance(uid, year) {
    const out = {}
    for (const t in ENT) out[t] = { total: ENT[t], used: 0, pending: 0 }
    const leaves = await db.all(
      "select * from leaves where user_id=? and status!='Rejected' and substr(from_d,1,4)=?",
      [uid, String(year)],
    )
    for (const l of leaves) {
      if (out[l.type]) out[l.type][l.status === 'Approved' ? 'used' : 'pending'] += await ldays(l.from_d, l.to_d)
    }
    return out
  }

  app.post('/api/leaves', auth(), async (req, res) => {
    try {
      const { type = 'Casual', from, to, reason } = req.body
      if (!from || !to || to < from || from.slice(0, 4) !== to.slice(0, 4))
        return res.status(400).json({ error: 'Invalid dates (cannot span two years)' })
      const n = await ldays(from, to)
      if (!n) return res.status(400).json({ error: 'No working days in range (Sundays/holidays only)' })
      if (type !== 'Unpaid') {
        const b = (await balance(req.user.id, from.slice(0, 4)))[type]
        if (!b) return res.status(400).json({ error: 'Unknown leave type' })
        if (b.used + b.pending + n > b.total)
          return res
            .status(400)
            .json({ error: `Insufficient ${type} balance (${b.total - b.used - b.pending} left)` })
      }
      await db.run('insert into leaves(user_id,type,from_d,to_d,reason) values(?,?,?,?,?)', [
        req.user.id,
        type,
        from,
        to,
        String(reason || '').slice(0, 300),
      ])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/leave-balance', auth(), async (req, res) => {
    try {
      const uid = req.user.role === 'admin' && req.query.user ? +req.query.user : req.user.id
      res.json(await balance(uid, req.query.year || today().slice(0, 4)))
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.post('/api/punch', auth(), async (req, res) => {
    try {
      const { type, lat, lng, acc, selfie, note, clientTs } = req.body
      if (!['in', 'out'].includes(type) || typeof lat !== 'number' || typeof lng !== 'number')
        return res.status(400).json({ error: 'Location and type required' })
      const MAX_ACC = +(opts.maxGeoAcc != null ? opts.maxGeoAcc : process.env.MAX_GEO_ACC || 5000)
      if (acc == null || !Number.isFinite(+acc) || +acc > MAX_ACC)
        return res
          .status(400)
          .json({
            error: `Location accuracy must be within ${MAX_ACC}m (got ${acc == null ? '?' : Math.round(+acc)}m).`,
          })
      if (typeof selfie !== 'string' || selfie.length > 400000 || !/^data:image\/jpeg;base64,/.test(selfie))
        return res.status(400).json({ error: 'Selfie required' })
      let ts = new Date()
      let off = 0
      if (clientTs) {
        const c = new Date(clientTs)
        if (c < ts && ts - c < 864e5) {
          ts = c
          off = 1
        }
      }
      const date = ts.toLocaleDateString('en-CA', { timeZone: TZ })
      const last = await db.get(
        'select type from punches where user_id=? and date=? order by ts desc limit 1',
        [req.user.id, date],
      )
      if ((last ? last.type : 'out') === type) return res.status(400).json({ error: 'Already punched ' + type })
      let mode = 'field'
      let site = null
      if (OFF.lat && dist(lat, lng, OFF.lat, OFF.lng) <= OFF.r) mode = 'office'
      else {
        for (const s of await db.all('select * from sites')) {
          if (dist(lat, lng, s.lat, s.lng) <= s.radius) {
            mode = 'site'
            site = s.name
            break
          }
        }
      }
      const fn = `${Date.now()}-${req.user.id}-${crypto.randomBytes(3).toString('hex')}.jpg`
      const buf = Buffer.from(selfie.split(',')[1], 'base64')
      const photoKey = await saveSelfie(req.user.id, fn, buf)
      await db.run(
        'insert into punches(user_id,type,ts,date,lat,lng,mode,photo,acc,note,offline,site) values(?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          req.user.id,
          type,
          ts.toISOString(),
          date,
          lat,
          lng,
          mode,
          photoKey,
          +acc || null,
          String(note || '').slice(0, 200),
          off,
          site,
        ],
      )
      res.json({ ok: true, mode, site })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/punches2', auth('admin'), async (req, res) => {
    try {
      res.json(
        await db.all(
          'select p.id,p.type,p.ts,p.mode,p.site,p.lat,p.lng,p.acc,p.note,p.offline,u.name from punches p join users u on u.id=p.user_id where p.date=? order by p.ts desc',
          [req.query.date || today()],
        ),
      )
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/photo/:id', auth('admin'), async (req, res) => {
    try {
      const p = await db.get('select photo from punches where id=?', [req.params.id])
      if (!p || !p.photo) return res.sendStatus(404)
      const file = await getSelfieStream(p.photo)
      if (!file) return res.sendStatus(404)
      res.setHeader('Content-Type', file.contentType)
      if (typeof file.stream.pipe === 'function') file.stream.pipe(res)
      else {
        const chunks = []
        for await (const chunk of file.stream) chunks.push(chunk)
        res.send(Buffer.concat(chunks))
      }
    } catch (e) {
      res.sendStatus(404)
    }
  })

  app.get('/api/sites', auth('admin'), async (req, res) => {
    try {
      res.json(await db.all('select * from sites'))
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.post('/api/sites', auth('admin'), async (req, res) => {
    try {
      const { name, lat, lng, radius } = req.body
      if (!name || isNaN(lat) || isNaN(lng)) return res.status(400).json({ error: 'Name, lat, lng required' })
      await db.run('insert into sites(name,lat,lng,radius) values(?,?,?,?)', [
        name,
        +lat,
        +lng,
        +radius || 200,
      ])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.delete('/api/sites/:id', auth('admin'), async (req, res) => {
    try {
      await db.run('delete from sites where id=?', [req.params.id])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.put('/api/employees/:id/ctc', auth('admin'), async (req, res) => {
    try {
      await db.run('update users set ctc=? where id=?', [+req.body.ctc || 0, req.params.id])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  async function calc(u, month, bonus, other) {
    const [y, m] = month.split('-').map(Number)
    const dim = new Date(y, m, 0).getDate()
    const first = month + '-01'
    const last = month + '-' + String(dim).padStart(2, '0')
    const t = today()
    const present = new Set(
      (
        await db.all("select distinct date from punches where user_id=? and type='in' and substr(date,1,7)=?", [
          u.id,
          month,
        ])
      ).map((r) => r.date),
    )
    const lv = {}
    for (const l of await db.all(
      "select * from leaves where user_id=? and status='Approved' and from_d<=? and to_d>=?",
      [u.id, last, first],
    )) {
      for (const d of span(l.from_d, l.to_d)) lv[d] = l.type
    }
    const hol = await holidaySet(first, last)
    let lop = 0
    for (const d of span(first, last)) {
      if (D(d).getUTCDay() === 0 || hol.has(d) || d > t || present.has(d)) continue
      if (lv[d] && lv[d] !== 'Unpaid') continue
      lop++
    }
    const f = (dim - lop) / dim
    const basic = u.ctc * 0.5 * f
    const hra = u.ctc * 0.2 * f
    const spl = u.ctc * 0.3 * f
    const gross = basic + hra + spl
    const pf = Math.min(basic, 15000) * 0.12
    const esi = gross <= 21000 ? gross * 0.0075 : 0
    const pt = gross > 0 ? +process.env.PT || 200 : 0
    const net = gross - pf - esi - pt + bonus - other
    return Object.fromEntries(
      Object.entries({ days: dim, lop, basic, hra, spl, gross, pf, esi, pt, bonus, other, net }).map(([k, v]) => [
        k,
        r2(v),
      ]),
    )
  }

  async function upsertPayroll(userId, month, data, net, bonus, other) {
    await db.run(
      `insert into payroll(user_id,month,data,net,bonus,other) values(?,?,?,?,?,?)
       on conflict(user_id,month) do update set data=EXCLUDED.data,net=EXCLUDED.net,bonus=EXCLUDED.bonus,other=EXCLUDED.other`,
      [userId, month, JSON.stringify(data), net, bonus, other],
    )
  }

  const okM = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '')

  app.post('/api/payroll/run', auth('admin'), async (req, res) => {
    try {
      const m = req.body.month
      if (!okM(m)) return res.status(400).json({ error: 'Bad month' })
      for (const u of await db.all('select * from users where active=1 and ctc>0')) {
        const ex = await db.get('select * from payroll where user_id=? and month=?', [u.id, m])
        if (ex && ex.status === 'Final') continue
        const d = await calc(u, m, ex ? ex.bonus : 0, ex ? ex.other : 0)
        await upsertPayroll(u.id, m, d, d.net, d.bonus, d.other)
      }
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.post('/api/payroll/adjust', auth('admin'), async (req, res) => {
    try {
      const { user_id, month, bonus, other } = req.body
      const u = await db.get('select * from users where id=?', [user_id])
      const ex = await db.get('select status from payroll where user_id=? and month=?', [user_id, month])
      if (!u || !okM(month) || (ex && ex.status === 'Final'))
        return res.status(400).json({ error: 'Cannot adjust' })
      const d = await calc(u, month, +bonus || 0, +other || 0)
      await upsertPayroll(u.id, month, d, d.net, d.bonus, d.other)
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.post('/api/payroll/finalize', auth('admin'), async (req, res) => {
    try {
      await db.run("update payroll set status='Final' where month=?", [req.body.month])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/payroll', auth('admin'), async (req, res) => {
    try {
      const rows = await db.all(
        'select p.*,u.name from payroll p join users u on u.id=p.user_id where p.month=?',
        [req.query.month],
      )
      res.json(rows.map((r) => ({ ...r, data: JSON.parse(r.data) })))
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/payslip', auth(), async (req, res) => {
    try {
      const r = await db.get(
        "select p.*,u.name from payroll p join users u on u.id=p.user_id where p.user_id=? and p.month=? and p.status='Final'",
        [req.user.id, req.query.month],
      )
      if (!r) return res.status(404).json({ error: 'Payslip not published for this month' })
      res.json({ name: r.name, month: r.month, data: JSON.parse(r.data) })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })
}
