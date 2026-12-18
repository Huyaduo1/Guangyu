const now = "strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours')"
const visible = 'SELECT id FROM videos WHERE id=? AND deleted_at IS NULL'
const eventKinds = ['PLAY', 'SHARE', 'LIKE', 'UNLIKE', 'SAVE', 'UNSAVE']
const allKinds = [...eventKinds, 'COMMENT', 'DELETE_COMMENT', 'FOLLOW', 'UNFOLLOW']

// The date inputs use local Beijing time. Normalise them to the database's fixed-width text.
function timestamp(value, fail) {
  if (!value) return null
  const parts = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)(?::(\d\d)(?:\.(\d{1,9}))?)?$/.exec(value)
  if (!parts) fail(400, '时间格式错误')
  const [, minute, second = '00', fraction = ''] = parts
  const iso = `${minute}:${second}.${fraction.padEnd(3, '0').slice(0, 3)}`
  const ms = Date.parse(iso + 'Z')
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== iso + 'Z') fail(400, '时间格式错误')
  // Both lower-inclusive and upper-exclusive bounds round up for millisecond data.
  return /[1-9]/.test(fraction.slice(3)) ? new Date(ms + 1).toISOString().slice(0, -1) : iso
}

export async function social({ db, me, path, method, q, request, body, fail }) {
  const sql = (text, ...params) => params.length ? db.prepare(text).bind(...params) : db.prepare(text)
  const login = () => { if (!me) fail(401, '请先登录') }
  const idOf = raw => {
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(+raw) || +raw < 1) fail(400, '编号无效')
    return +raw
  }
  async function list(text, ...params) {
    const p = q.get('page') || '1', n = q.get('size') || '12'
    if (!/^\d+$/.test(p) || !/^\d+$/.test(n) || +p < 1 || +p > 1000000 || +n < 1 || +n > 100)
      fail(400, '分页参数无效')
    const page = +p, size = +n
    const { results } = await sql(text + ' LIMIT ? OFFSET ?', ...params, size + 1, (page - 1) * size).all()
    return { page, size, hasNext: results.length > size, items: results.slice(0, size) }
  }

  const get = method === 'GET', post = method === 'POST', del = method === 'DELETE'
  const profile = /^\/(statistics\/)?users\/(\d+)$/.exec(path)
  if (get && profile) {
    const id = idOf(profile[2])
    const user = await sql(`SELECT u.id,u.account,u.nickname,u.bio,u.created_at AS createdAt,
      (SELECT COUNT(*) FROM follows WHERE actor_id=u.id AND ended_at IS NULL) AS following,
      (SELECT COUNT(*) FROM follows WHERE target_id=u.id AND ended_at IS NULL) AS fans,
      EXISTS(SELECT 1 FROM follows WHERE actor_id=? AND target_id=u.id AND ended_at IS NULL) AS followed,
      COUNT(v.id) AS works,COALESCE(SUM(s.likes),0) AS likes,COALESCE(SUM(s.saves),0) AS saves,
      COALESCE(SUM(s.plays),0) AS plays,COALESCE(SUM(s.shares),0) AS shares,
      COALESCE(SUM(s.comments),0) AS comments
      FROM users u LEFT JOIN videos v ON v.author_id=u.id AND v.deleted_at IS NULL
      LEFT JOIN video_stats s ON s.video_id=v.id WHERE u.id=? GROUP BY u.id`, me?.id ?? null, id).first()
    if (!user) fail(404, '用户不存在')
    if (profile[1] && (me?.admin || me?.id === id))
      user.actions = (await sql('SELECT kind,COUNT(*) AS total FROM activity WHERE actor_id=? GROUP BY kind ORDER BY kind', id).all()).results
    return user
  }

  const people = /^\/users\/(\d+)\/(followers|following|follow)$/.exec(path)
  if (people) {
    const target = idOf(people[1])
    if (get && people[2] !== 'follow') {
      const [who, owner] = people[2] === 'followers' ? ['actor_id', 'target_id'] : ['target_id', 'actor_id']
      return list(`SELECT u.id,u.account,u.nickname,f.started_at AS startedAt FROM follows f
        JOIN users u ON u.id=f.${who} WHERE f.${owner}=? AND f.ended_at IS NULL
        ORDER BY f.started_at DESC,f.id DESC`, target)
    }
    if ((post || del) && people[2] === 'follow') {
      login()
      if (me.id === target) fail(400, '不能关注自己')
      const [found] = await db.batch([
        sql('SELECT id FROM users WHERE id=?', target),
        post ? sql(`INSERT INTO follows(actor_id,target_id)
          SELECT ?,id FROM users WHERE id=? AND NOT EXISTS (
            SELECT 1 FROM follows WHERE actor_id=? AND target_id=? AND ended_at IS NULL)`,
          me.id, target, me.id, target)
          : sql(`UPDATE follows SET ended_at=${now} WHERE actor_id=? AND target_id=? AND ended_at IS NULL`, me.id, target)
      ])
      if (!found.results.length) fail(404, '用户不存在')
      return null
    }
  }

  if (get && path === '/statistics/platform') {
    login()
    if (!me.admin) fail(403, '仅管理员可以查看全站统计')
    return sql(`SELECT (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM videos WHERE deleted_at IS NULL) AS videos,
      (SELECT COUNT(*) FROM events WHERE kind='PLAY') AS plays,
      (SELECT COUNT(DISTINCT actor_id) FROM events WHERE kind='PLAY') AS viewers,
      (SELECT COUNT(*) FROM events WHERE kind='SHARE') AS shares,
      (SELECT COUNT(*) FROM activity) AS actions`).first()
  }
  const stats = /^\/statistics\/videos\/(\d+)$/.exec(path)
  if (get && stats) {
    const row = await sql(`SELECT s.video_id AS videoId,s.likes,s.saves,s.shares,s.plays,s.viewers,s.comments
      FROM video_stats s JOIN videos v ON v.id=s.video_id WHERE v.id=? AND v.deleted_at IS NULL`, idOf(stats[1])).first()
    if (!row) fail(404, '作品不存在或已删除')
    return row
  }

  if (get && (path === '/activities' || path === '/users/me/history')) {
    login()
    const history = path === '/users/me/history'
    let user = history ? me.id : q.get('userId') ? idOf(q.get('userId')) : null
    if (!me.admin) {
      if (user !== null && user !== me.id) fail(403, '无权查询他人行为')
      user = me.id
    }
    const kind = history ? 'PLAY' : q.get('kind')
    if (kind && !allKinds.includes(kind)) fail(400, '行为类型无效')
    const from = timestamp(q.get('from'), fail), to = timestamp(q.get('to'), fail)
    if (from && to && from >= to) fail(400, '时间范围错误')
    const where = [], params = []
    function filter(expr, value) {
      if (value != null && value !== '') { where.push(expr); params.push(value) }
    }
    filter('a.actor_id=?', user)
    if (q.get('videoId')) filter('a.video_id=?', idOf(q.get('videoId')))
    filter('a.kind=?', kind)
    filter('a.happened_at>=?', from)
    filter('a.happened_at<?', to)
    const source = eventKinds.includes(kind)
      ? '(SELECT id AS ref_id,actor_id,video_id,NULL AS target_id,kind,happened_at,NULL AS body FROM events)'
      : 'activity'
    return list(`SELECT a.ref_id AS refId,a.actor_id AS userId,u.nickname,a.video_id AS videoId,v.title,
      v.deleted_at AS videoDeletedAt,v.author_id AS authorId,b.nickname AS author,
      a.target_id AS targetId,t.nickname AS target,a.kind,a.happened_at AS happenedAt,a.body
      FROM ${source} a JOIN users u ON u.id=a.actor_id LEFT JOIN videos v ON v.id=a.video_id
      LEFT JOIN users b ON b.id=v.author_id LEFT JOIN users t ON t.id=a.target_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY a.happened_at DESC,a.kind,a.ref_id DESC`, ...params)
  }

  const comment = /^\/comments\/(\d+)$/.exec(path)
  if (del && comment) {
    login()
    const result = await sql(`UPDATE comments SET deleted_at=${now}
      WHERE id=? AND actor_id=? AND deleted_at IS NULL`, idOf(comment[1]), me.id).run()
    if (!result.meta.changes) fail(403, '只能删除自己的有效评论')
    return null
  }

  const video = /^\/videos\/(\d+)\/(like|favorite|play|share|comments)$/.exec(path)
  if (!video) return
  const id = idOf(video[1]), action = video[2]
  if (action === 'comments') {
    if (get) return list(`SELECT c.id,c.actor_id AS actorId,u.nickname,c.body,c.created_at AS createdAt
      FROM comments c JOIN users u ON u.id=c.actor_id JOIN videos v ON c.video_id=v.id
      WHERE c.video_id=? AND v.deleted_at IS NULL AND c.deleted_at IS NULL
      ORDER BY c.created_at DESC,c.id DESC`, id)
    if (!post) return
    login()
    const text = (await body())?.body
    if (typeof text !== 'string' || !text.trim()) fail(400, '必填内容不能为空')
    if (text.trim().length > 500) fail(400, '内容长度超过 500')
    const row = await sql(`INSERT INTO comments(actor_id,video_id,body)
      SELECT ?,id,? FROM videos WHERE id=? AND deleted_at IS NULL RETURNING id`, me.id, text.trim(), id).first()
    if (!row) fail(404, '作品不存在或已删除')
    return row.id
  }

  if (post && (action === 'play' || action === 'share')) {
    login()
    const key = request.headers.get('Idempotency-Key'), kind = action.toUpperCase()
    if (!key || !/^[a-zA-Z0-9_-]{1,64}$/.test(key)) fail(400, '请求编号格式错误')
    const [, record] = await db.batch([
      sql(`INSERT INTO events(actor_id,video_id,kind,request_id)
        SELECT ?,id,?,? FROM videos WHERE id=? AND deleted_at IS NULL ON CONFLICT DO NOTHING`, me.id, kind, key, id),
      sql(`SELECT id,video_id AS videoId FROM events WHERE actor_id=? AND kind=? AND request_id=?
        AND EXISTS (${visible})`, me.id, kind, key, id)
    ])
    const row = record.results[0]
    if (!row) fail(404, '作品不存在或已删除')
    if (row.videoId !== id) fail(409, '请求编号已用于其他作品')
    return row
  }

  if ((post || del) && (action === 'like' || action === 'favorite')) {
    login()
    const kind = action === 'like' ? 'LIKE' : 'SAVE'
    const relation = 'actor_id=? AND video_id=? AND kind=?'
    // Test the old state and append its event in the same atomic batch as the mutation.
    const [found] = await db.batch([
      sql(visible, id),
      sql(`INSERT INTO events(actor_id,video_id,kind)
        SELECT ?,id,? FROM videos WHERE id=? AND deleted_at IS NULL
        AND ${post ? 'NOT' : ''} EXISTS (SELECT 1 FROM reactions WHERE ${relation})`,
        me.id, post ? kind : 'UN' + kind, id, me.id, id, kind),
      post ? sql(`INSERT INTO reactions(actor_id,video_id,kind)
        SELECT ?,id,? FROM videos WHERE id=? AND deleted_at IS NULL ON CONFLICT DO NOTHING`, me.id, kind, id)
        : sql(`DELETE FROM reactions WHERE ${relation} AND EXISTS (${visible})`, me.id, id, kind, id)
    ])
    if (!found.results.length) fail(404, '作品不存在或已删除')
    return null
  }
}
