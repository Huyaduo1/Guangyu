const MiB = 1024 * 1024
const MAX_UPLOAD = 30 * MiB
const USER_STORAGE = 300 * MiB
const VIDEO_MISSING = '作品不存在或已删除'

function positiveInt(value, fail, limit = Number.MAX_SAFE_INTEGER) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > limit) fail(400, '数字参数无效')
  return Number(value)
}

function videoText(value, max, fail, required = false) {
  const text = value ?? ''
  if (typeof text !== 'string') fail(400, '作品资料无效')
  const stripped = text.trim()
  if (required && !stripped) fail(400, '必填内容不能为空')
  if (stripped.length > max) fail(400, '内容长度超过 ' + max)
  return stripped
}

async function findVideos(db, me, q, fail, id) {
  const constraints = ['v.deleted_at IS NULL']
  const params = [me?.id ?? null, me?.id ?? null]
  const page = positiveInt(q.get('page') || '1', fail, 1000000)
  const size = positiveInt(q.get('size') || '12', fail, 100)
  const sort = q.get('sort') ?? 'desc'
  if (!['asc', 'desc'].includes(sort)) fail(400, '排序参数无效')
  const direction = sort === 'asc' ? 'ASC' : 'DESC'
  if (id) {
    constraints.push('v.id = ?')
    params.push(id)
  }
  if (q.get('keyword')) {
    constraints.push('instr(lower(v.title), lower(?)) > 0')
    params.push(q.get('keyword'))
  }
  for (const [key, column] of [['authorId', 'author_id'], ['categoryId', 'category_id']]) {
    if (q.get(key)) {
      constraints.push('v.' + column + ' = ?')
      params.push(positiveInt(q.get(key), fail))
    }
  }
  if (q.has('filter')) {
    const filter = q.get('filter')
    if (!['following', 'liked', 'saved'].includes(filter)) fail(400, '筛选类型无效')
    if (!me) fail(401, '请先登录')
    params.push(me.id)
    if (filter === 'following') {
      constraints.push('EXISTS (SELECT 1 FROM follows WHERE actor_id=? AND target_id=v.author_id AND ended_at IS NULL)')
    } else {
      constraints.push('EXISTS (SELECT 1 FROM reactions WHERE actor_id=? AND video_id=v.id AND kind=?)')
      params.push(filter === 'liked' ? 'LIKE' : 'SAVE')
    }
  }
  const { results } = await db.prepare(`
    SELECT v.id, v.title, v.intro, v.published_at AS publishedAt, v.author_id AS authorId,
           u.nickname AS author, v.category_id AS categoryId, k.name AS category,
           s.likes, s.saves, s.plays, s.viewers, s.comments, s.shares,
           EXISTS (SELECT 1 FROM reactions WHERE actor_id=? AND video_id=v.id AND kind='LIKE') AS liked,
           EXISTS (SELECT 1 FROM reactions WHERE actor_id=? AND video_id=v.id AND kind='SAVE') AS saved
    FROM videos v JOIN users u ON u.id=v.author_id JOIN categories k ON k.id=v.category_id
         JOIN video_stats s ON s.video_id=v.id
    WHERE ${constraints.join(' AND ')}
    ORDER BY v.published_at ${direction}, v.id ${direction}
    LIMIT ? OFFSET ?`).bind(...params, size + 1, (page - 1) * size).all()
  if (id) return results[0] ?? fail(404, VIDEO_MISSING)
  return { page, size, hasNext: results.length > size, items: results.slice(0, size) }
}

// R2 keys are immutable. Imported rows without a known length need one metadata lookup.
async function readVideo(db, bucket, request, id, fail) {
  const video = await db.prepare('SELECT filename, bytes FROM videos WHERE id=? AND deleted_at IS NULL').bind(id).first()
  if (!video) fail(404, VIDEO_MISSING)
  const key = video.filename
  const size = video.bytes || (await bucket.head(key))?.size
  if (!size) fail(404, '媒体文件不存在')
  const headers = new Headers({
    'Content-Type': key.endsWith('.webm') ? 'video/webm' : 'video/mp4',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'Content-Length': String(size)
  })
  if (request.method === 'HEAD') return new Response(null, { headers })
  const raw = request.headers.get('Range')
  let range
  if (raw && !request.headers.has('If-Range')) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(raw.trim())
    const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2] || 0))
    const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
    if (start > end) {
      headers.set('Content-Range', 'bytes */' + size)
      headers.set('Content-Length', '0')
      return new Response(null, { status: 416, headers })
    }
    range = { offset: start, length: end - start + 1 }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
    headers.set('Content-Length', String(range.length))
  }
  const object = await bucket.get(key, range ? { range } : {})
  if (!object) fail(404, '媒体文件不存在')
  return new Response(object.body, { status: range ? 206 : 200, headers })
}

async function publishVideo(db, bucket, request, actor, fail) {
  if (!/^multipart\/form-data\s*;/i.test(request.headers.get('Content-Type') || '')) fail(400, '请上传视频文件')
  const length = Number(request.headers.get('Content-Length'))
  if (!Number.isSafeInteger(length) || length <= 0) fail(411, '上传时需要提供文件长度')
  if (length > MAX_UPLOAD + MiB) fail(413, '视频不能超过 30 MiB')
  const form = await request.formData().catch(() => fail(400, '上传格式无效'))
  const title = videoText(form.get('title'), 100, fail, true)
  const intro = videoText(form.get('intro'), 600, fail)
  const categoryId = positiveInt(form.get('categoryId'), fail)
  const file = form.get('file')
  if (!file || typeof file === 'string' || file.size < 12) fail(400, '文件不完整')
  if (file.size > MAX_UPLOAD) fail(413, '视频不能超过 30 MiB')
  const header = new DataView(await file.slice(0, 12).arrayBuffer())
  const mp4 = header.getUint32(4) === 0x66747970
  if (!mp4 && header.getUint32(0) !== 0x1a45dfa3) fail(400, '需要 MP4 或 WebM 文件')
  const category = await db.prepare('SELECT id FROM categories WHERE id=?').bind(categoryId).first()
  if (!category) fail(400, '无效的分类')
  const key = crypto.randomUUID() + (mp4 ? '.mp4' : '.webm')
  const remaining = USER_STORAGE - file.size
  const usage = 'SELECT COALESCE(SUM(bytes),0) AS used FROM videos WHERE author_id=?'
  const quotaMessage = '累计发布容量不能超过 300 MiB，包含已删除作品'
  if ((await db.prepare(usage).bind(actor).first()).used > remaining) fail(413, quotaMessage)
  await bucket.put(key, file, { httpMetadata: { contentType: mp4 ? 'video/mp4' : 'video/webm' } })
  // The second check and insert are one statement to enforce the limit even under concurrent uploads.
  let row
  try {
    row = await db.prepare(`INSERT INTO videos(author_id,category_id,title,intro,filename,bytes)
      SELECT ?,?,?,?,?,? WHERE (${usage}) <= ? RETURNING id`)
      .bind(actor, categoryId, title, intro, key, file.size, actor, remaining).first()
  } catch (err) {
    // A transient failure can occur after a successful commit.
    row = await db.prepare('SELECT id FROM videos WHERE author_id=? AND filename=?').bind(actor, key).first()
    if (!row) {
      await bucket.delete(key)
      throw err
    }
  }
  if (!row) {
    await bucket.delete(key)
    fail(413, quotaMessage)
  }
  return row.id
}

export async function media({ db, bucket, me, path, method, q, request, body, fail }) {
  if (path === '/categories' && method === 'GET') {
    return (await db.prepare('SELECT id,name FROM categories ORDER BY id').all()).results
  }
  if (path === '/videos') {
    if (method === 'GET') return findVideos(db, me, q, fail)
    if (method === 'POST') {
      if (!me) fail(401, '请先登录')
      return publishVideo(db, bucket, request, me.id, fail)
    }
    return
  }
  const match = /^\/videos\/(\d+)(\/media)?$/.exec(path)
  if (!match) return
  const id = positiveInt(match[1], fail)
  if (match[2]) {
    if (method === 'GET' || method === 'HEAD') return readVideo(db, bucket, request, id, fail)
    return
  }
  if (method === 'GET') return findVideos(db, me, new URLSearchParams(), fail, id)
  if (method !== 'PUT' && method !== 'DELETE') return
  if (!me) fail(401, '请先登录')
  const record = await db.prepare('SELECT author_id FROM videos WHERE id=? AND deleted_at IS NULL').bind(id).first()
  if (!record) fail(404, VIDEO_MISSING)
  if (record.author_id !== me.id) fail(403, '只能管理自己的作品')
  let update
  if (method === 'PUT') {
    const input = await body()
    const title = videoText(input?.title, 100, fail, true)
    const intro = videoText(input?.intro, 600, fail)
    update = db.prepare('UPDATE videos SET title=?,intro=? WHERE id=? AND author_id=? AND deleted_at IS NULL')
      .bind(title, intro, id, me.id)
  } else {
    update = db.prepare(`UPDATE videos SET deleted_at=strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours')
      WHERE id=? AND author_id=? AND deleted_at IS NULL`).bind(id, me.id)
  }
  if (!(await update.run()).meta.changes) fail(404, VIDEO_MISSING)
  return null
}
