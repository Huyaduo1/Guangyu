import catalog from './catalog.json'
import { equal, sha } from './auth.mjs'

// No arbitrary writes. Only these immutable demo clips can be installed, once.
export async function ingest({db,bucket,env,request,path,method,fail,reply}) {
  if (!env.INGEST_KEY || !equal(request.headers.get('x-gallery-import'),env.INGEST_KEY)) fail(404,'未找到')
  const done = await db.prepare('SELECT ready FROM rollout WHERE id=1').first()
  if (path==='/import' && method==='GET') {
    const uploaded = (await db.prepare("SELECT id FROM videos WHERE filename LIKE 'gallery/%' ORDER BY id").all()).results
    return reply({ready:!!done?.ready,ids:uploaded.map(x=>x.id)})
  }
  if (done?.ready) fail(409,'导入已关闭')
  if (path==='/import' && method==='POST') {
    const sql = (s,...v)=>db.prepare(s).bind(...v)
    await db.batch([
      ...catalog.categories.map(c=>sql('INSERT INTO categories(id,name) VALUES(?,?) ON CONFLICT(id) DO NOTHING',c.id,c.name)),
      ...catalog.authors.map(a=>sql('INSERT INTO users(id,account,nickname) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',a.id,a.account,a.nickname)),
      db.prepare('INSERT INTO rollout(id,ready) VALUES(1,0) ON CONFLICT DO NOTHING')
    ])
    return reply({count:catalog.videos.length})
  }
  if (!done) fail(409,'请先初始化')
  if (path==='/import/finish' && method==='POST') {
    const count=await db.prepare("SELECT count(*) AS n FROM videos WHERE filename LIKE 'gallery/%'").first()
    if (count.n!==catalog.videos.length) fail(409,'作品尚未完全导入')
    await db.prepare('UPDATE rollout SET ready=1 WHERE id=1').run()
    return reply({ready:true,count:count.n})
  }
  const match=path.match(/^\/import\/(\d+)$/)
  const item=match && catalog.videos.find(v=>v.id===Number(match[1]))
  if (!item || method!=='PUT') fail(404,'未找到')
  const size=Number(request.headers.get('Content-Length'))
  if (size && size!==item.bytes) fail(400,'视频大小不匹配')
  const data=await request.arrayBuffer()
  if(data.byteLength!==item.bytes || await sha(data)!==item.sha256) fail(400,'校验未通过')
  const name='gallery/'+item.sha256+'.mp4'
  await bucket.put(name,data,{httpMetadata:{contentType:'video/mp4'}})
  const rows=catalog.videos.filter(v=>v.sha256===item.sha256)
  await db.batch(rows.map(v=>db.prepare('INSERT INTO videos(id,author_id,category_id,title,intro,filename,published_at,bytes) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
    .bind(v.id,v.authorId,v.categoryId,v.title,v.intro,name,v.publishedAt,v.bytes)))
  return reply({ids:rows.map(v=>v.id)})
}
