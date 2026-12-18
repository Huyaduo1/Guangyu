// Node 24. All state is discarded on exit. No cloud SDK or network credentials.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import worker from './dist/server/index.js'

const root = fileURLToPath(new URL('./', import.meta.url))
const sqlite = new DatabaseSync(':memory:')
sqlite.exec('PRAGMA foreign_keys=ON')
sqlite.exec(readFileSync(join(root, 'drizzle/0001_schema.sql'), 'utf8'))

class Statement {
  constructor(text, args = []) {
    this.text = text
    this.args = args
  }
  bind(...args) { return new Statement(this.text, args) }
  execute() {
    const stmt = sqlite.prepare(this.text)
    const before = sqlite.prepare('SELECT total_changes() AS n').get().n
    const results = stmt.all(...this.args).map(row => ({ ...row }))
    const state = sqlite.prepare('SELECT total_changes() AS n, last_insert_rowid() AS id').get()
    return { success: true, results, meta: { changes: state.n - before, last_row_id: state.id } }
  }
  async first(column) {
    const row = this.execute().results[0]
    return column ? row?.[column] ?? null : row ?? null
  }
  async all() { return this.execute() }
  async run() { return this.execute() }
  async raw() { return this.execute().results.map(Object.values) }
}

const DB = {
  prepare: text => new Statement(text),
  async batch(statements) {
    sqlite.exec('BEGIN')
    try {
      const results = statements.map(stmt => stmt.execute())
      sqlite.exec('COMMIT')
      return results
    } catch (error) {
      sqlite.exec('ROLLBACK')
      throw error
    }
  }
}

const objects = new Map()
const BUCKET = {
  async put(key, input, options = {}) {
    const bytes = Buffer.from(await new Response(input).arrayBuffer())
    objects.set(key, { bytes, httpMetadata: options.httpMetadata })
    return this.head(key)
  },
  async head(key) {
    const item = objects.get(key)
    return item ? { key, size: item.bytes.length, httpMetadata: item.httpMetadata } : null
  },
  async get(key, { range } = {}) {
    const item = objects.get(key)
    if (!item) return null
    const start = range?.offset ?? 0
    const chunk = item.bytes.subarray(start, start + (range?.length ?? item.bytes.length))
    return { ...await this.head(key), body: new Blob([chunk]).stream(), arrayBuffer: () => new Blob([chunk]).arrayBuffer() }
  },
  async delete(keys) { for (const key of [keys].flat()) objects.delete(key) }
}
const env = { DB, BUCKET, GATE_KEY: 'a'.repeat(48), OWNER_KEY: 'b'.repeat(48), INGEST_KEY: 'c'.repeat(48),
  PASSWORD_PEPPER: 'd'.repeat(48) }
const preview = process.argv.includes('--preview')
// A short test pattern for preview. The API tests only need the container header.
const clip = preview ? spawnSync('ffmpeg', [
  '-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=12:duration=3',
  '-an', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p',
  '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1'
], { windowsHide: true, timeout: 15000 }).stdout : Buffer.from('000000186674797069736f6d0000020069736f6d69736f32', 'hex')
assert.ok(clip?.length > 12, 'Preview requires ffmpeg with libx264')
sqlite.exec(`
  INSERT OR IGNORE INTO categories(id,name) VALUES (1,'自然'),(2,'城市'),(3,'生活');
  INSERT INTO users(id,account,nickname,pass_hash,is_admin) VALUES (2,'qa_author','本地作者',NULL,0);
`)
sqlite.prepare(`INSERT INTO videos(id,author_id,category_id,title,intro,filename,bytes)
  VALUES (2,2,1,'本地测试片','仅用于浏览器测试','qa-test.mp4',?)`).run(clip.length)
await BUCKET.put('qa-test.mp4', clip, { httpMetadata: { contentType: 'video/mp4' } })

async function dispatch(request) {
  const waiting = []
  const response = await worker.fetch(request, env, { waitUntil(promise) { waiting.push(promise) } })
  await Promise.all(waiting)
  return response
}

async function test() {
  const origin = 'https://qa.invalid'
  const jar = new Map()
  let calls = 0
  async function call(path, method = 'GET', data, status = 200, extra = {}) {
    const headers = new Headers(extra)
    if (jar.size) headers.set('Cookie', [...jar].map(([key, value]) => key + '=' + value).join('; '))
    if (method !== 'GET' && method !== 'HEAD' && !headers.has('Origin')) headers.set('Origin', origin)
    let body
    if (data instanceof FormData) {
      const encoded = new Response(data)
      body = await encoded.arrayBuffer()
      headers.set('Content-Type', encoded.headers.get('Content-Type'))
      headers.set('Content-Length', String(body.byteLength))
    } else if (data !== undefined) {
      body = JSON.stringify(data)
      headers.set('Content-Type', 'application/json')
      headers.set('Content-Length', String(Buffer.byteLength(body)))
    }
    const response = await dispatch(new Request(origin + '/api' + path, { method, headers, body }))
    ++calls
    const label = method + ' ' + path + ' returned ' + response.status
    assert.ok([status].flat().includes(response.status), label + ' expected ' + status)
    for (const cookie of response.headers.getSetCookie()) {
      const [name, ...parts] = cookie.split(';')[0].split('=')
      if (name.startsWith('__Host-')) {
        for (const attribute of ['Secure', 'HttpOnly', 'Path=/']) {
          assert.ok(cookie.split(';').some(v => v.trim().toLowerCase() === attribute.toLowerCase()), 'Missing ' + attribute)
        }
      }
      if (!parts.join('=') || /Max-Age=0/i.test(cookie)) jar.delete(name)
      else jar.set(name, parts.join('='))
    }
    if (!response.ok) return
    if (path.endsWith('/media')) return response
    const result = await response.json()
    assert.equal(result.code, 200, label + ' business code ' + result.code)
    return result.data
  }

  const denied = [401, 403]
  const account = { account: 'qa_guest', nickname: '测试观众', password: 'LocalOnly!A9245' }
  const gate = { code: env.GATE_KEY }
  const welcome = await dispatch(new Request(origin + '/invite'))
  assert.equal(welcome.status, 200)
  const landing = await welcome.text()
  assert.match(landing, /\/api\/enter/)
  assert.equal(await (await dispatch(new Request(origin + '/'))).text(), landing)
  await call('/videos', 'GET', undefined, denied)
  await call('/videos/2/media', 'GET', undefined, denied)
  await call('/users/register', 'POST', account, denied)
  await call('/enter', 'POST', { code: 'z'.repeat(48) }, denied)
  await call('/enter', 'POST', gate, 403, { Origin: 'https://other.invalid' })
  assert.equal((await call('/enter', 'POST', gate)).owner, false)
  assert.ok(jar.has('__Host-gy_gate'))
  const pass = jar.get('__Host-gy_gate')
  const home = await dispatch(new Request(origin + '/', { headers: { Cookie: '__Host-gy_gate=' + pass } }))
  assert.equal(home.status, 200)
  assert.match(await home.text(), /id=['"]app['"]/)
  jar.set('__Host-gy_gate', pass.replace(/^member\./, 'owner.'))
  await call('/videos', 'GET', undefined, denied)
  jar.set('__Host-gy_gate', pass)
  assert.ok((await call('/categories')).length >= 3)
  assert.equal((await call('/videos')).items[0].id, 2)
  await call('/users/me', 'GET', undefined, 401)
  await call('/users/login', 'POST', { ...account, account: 'qa_author' }, 401)
  await call('/users/register', 'POST', account)
  await call('/users/register', 'POST', { ...account, account: 'QA_GUEST' }, 409)
  await call('/users/login', 'POST', { ...account, password: 'Incorrect!123' }, 401)
  await call('/users/login', 'POST', account)
  assert.ok(jar.has('__Host-gy_sid'))
  const me = await call('/users/me')
  assert.ok(me.id > 2 && !me.admin)
  await call('/users/me', 'PUT', { nickname: '测试观众', bio: '本地测试' })
  assert.equal((await call('/users/me')).bio, '本地测试')
  await call('/statistics/platform', 'GET', undefined, 403)
  await call('/activities?userId=2', 'GET', undefined, 403)
  await call('/videos/2', 'DELETE', undefined, 403)
  await call('/videos/2/like', 'POST', undefined, 403, { Origin: 'https://other.invalid' })
  await call('/users/2/follow', 'POST')
  assert.equal((await call('/users/2/followers')).items[0].id, me.id)
  for (const action of ['like', 'favorite', 'play', 'share']) {
    const route = '/videos/2/' + action
    const headers = { 'Idempotency-Key': 'qa-' + action }
    await call(route, 'POST', undefined, 200, headers)
    await call(route, 'POST', undefined, 200, headers)
  }
  const comment = await call('/videos/2/comments', 'POST', { body: '测试评论' })
  assert.equal((await call('/videos/2/comments')).items[0].id, comment)
  const stat = await call('/statistics/videos/2')
  for (const field of ['likes', 'saves', 'plays', 'viewers', 'shares', 'comments']) assert.equal(stat[field], 1, field)
  assert.equal((await call('/users/me/history')).items.length, 1)
  await call('/comments/' + comment, 'DELETE')
  await call('/videos/2/like', 'DELETE')
  await call('/videos/2/favorite', 'DELETE')
  await call('/users/2/follow', 'DELETE')
  assert.equal((await call('/statistics/videos/2')).comments, 0)
  assert.equal((await call('/activities?kind=UNLIKE')).items.length, 1)
  const upload = new FormData()
  upload.set('categoryId', '1')
  upload.set('title', '上传测试')
  upload.set('intro', '纯内存测试')
  upload.set('file', new Blob([Buffer.alloc(30)]), 'invalid.mp4')
  await call('/videos', 'POST', upload, 400)
  upload.set('file', new Blob([clip], { type: 'video/mp4' }), 'sample.mp4')
  const id = await call('/videos', 'POST', upload)
  const route = '/videos/' + id
  assert.equal((await call(route)).authorId, me.id)
  await call(route + '/play', 'POST', undefined, 409, { 'Idempotency-Key': 'qa-play' })
  const media = route + '/media'
  assert.equal((await call(media, 'HEAD')).headers.get('Content-Length'), String(clip.length))
  const partial = await call(media, 'GET', undefined, 206, { Range: 'bytes=4-7' })
  assert.equal(await partial.text(), 'ftyp')
  assert.equal(partial.headers.get('Content-Range'), 'bytes 4-7/' + clip.length)
  await call(media, 'GET', undefined, 416, { Range: 'bytes=99999999-' })
  assert.deepEqual(Buffer.from(await (await call(media)).arrayBuffer()), clip)
  await call(route, 'PUT', { title: '新标题', intro: '' })
  assert.equal((await call(route)).title, '新标题')
  await call(route, 'DELETE')
  await call(media, 'GET', undefined, 404)
  const oldSid = jar.get('__Host-gy_sid')
  await call('/users/logout', 'POST')
  assert.ok(!jar.has('__Host-gy_sid'))
  jar.set('__Host-gy_sid', oldSid)
  await call('/users/me', 'GET', undefined, 401)
  jar.clear()
  const owner = { ...account, account: 'qa_owner', nickname: '测试站长' }
  assert.equal((await call('/enter', 'POST', { code: env.OWNER_KEY })).owner, true)
  await call('/users/register', 'POST', owner)
  await call('/enter', 'POST', { code: env.OWNER_KEY }, 409)
  await call('/enter', 'POST', gate)
  await call('/users/login', 'POST', owner)
  assert.equal((await call('/users/me')).admin, true)
  assert.equal((await call('/statistics/platform')).plays, 1)
  console.log('PASS: ' + calls + ' local Worker API requests and 3 page requests, in-memory SQLite and R2 only')
}

function serve() {
  const host = '127.0.0.1', port = 18744
  const base = 'http://' + host + ':' + port
  createServer(async (req, res) => {
    try {
      const url = new URL(req.url, base)
      if (req.headers.host !== host + ':' + port || url.origin !== base) { res.writeHead(403).end(); return }
      const headers = new Headers(req.headers)
      // Adapt secure production cookies to this HTTP-only loopback preview. Ignore unrelated local cookies.
      const cookies = (headers.get('Cookie') || '').split(/;\s*/).filter(c => c.startsWith('qa18744_'))
      headers.set('Cookie', cookies.map(c => c.replace(/^qa18744_/, '__Host-')).join('; '))
      const init = { method: req.method, headers }
      if (!['GET', 'HEAD'].includes(req.method)) Object.assign(init, { body: Readable.toWeb(req), duplex: 'half' })
      const response = await dispatch(new Request(url, init))
      res.statusCode = response.status
      for (const [key, value] of response.headers) if (key !== 'set-cookie') res.setHeader(key, value)
      const out = response.headers.getSetCookie().map(c => c.replace(/^__Host-/, 'qa18744_').replace(/;\s*Secure\b/ig, ''))
      if (out.length) res.setHeader('Set-Cookie', out)
      if (response.body) Readable.fromWeb(response.body).pipe(res)
      else res.end()
    } catch (error) {
      console.error(error.message)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  }).listen(port, host, () => console.log('Local QA ' + base))
}

if (preview) serve()
else await test()
