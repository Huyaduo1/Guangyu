import { accounts, actor, enter, invited } from './auth.mjs'
import { ingest } from './import.mjs'
import { social } from './social.mjs'
import { media } from './media.mjs'
import welcome from './welcome.html'
import assets from 'gallery:assets'

function fail(status,message) { throw Object.assign(new Error(message),{clientStatus:status}) }
function reply(data,cookie) {
  const headers={'Cache-Control':'private, no-store'}
  if (cookie) headers['Set-Cookie']=cookie
  return Response.json({code:200,data},{headers})
}
async function json(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type')||'')) fail(400,'需要 JSON 数据')
  if (Number(request.headers.get('content-length'))>16384) fail(413,'内容过长')
  const bytes = await request.arrayBuffer()
  if(bytes.byteLength>16384) fail(413,'内容过长')
  let v
  try { v=JSON.parse(new TextDecoder().decode(bytes)) } catch {fail(400,'请求数据无效')}
  if (!v || typeof v!=='object' || Array.isArray(v)) fail(400,'请求数据无效')
  return v
}

async function dispatch(request,env) {
  const url=new URL(request.url), {pathname}=url, method=request.method
  const db=env.DB,bucket=env.BUCKET
  if (!pathname.startsWith('/api/')) {
    if (!['GET','HEAD'].includes(method)) fail(405,'请求方式不支持')
    const home=pathname==='/'||pathname==='/index.html'
    if(pathname==='/invite' || (home && !await invited(request,env)))
      return new Response(welcome,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private, no-store'}})
    const key=home?'/index.html':pathname
    if(!Object.hasOwn(assets,key)) fail(404,'未找到')
    const [type,data,binary]=assets[key]
    return new Response(method==='HEAD'?null:binary?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):data,
      {headers:{'Content-Type':type,'Cache-Control':home?'private, no-store':'public, max-age=86400'}})
  }
  const path=pathname.slice(4)
  const ctx={env,request,method,path,db,bucket,q:url.searchParams,fail,reply,body:()=>json(request)}
  if(path==='/import'||path.startsWith('/import/')) return ingest(ctx)
  const origin=request.headers.get('Origin')
  if (!['GET','HEAD'].includes(method) && (!origin || origin!==url.origin)) fail(403,'仅支持同站提交')
  if (method==='POST' && path==='/enter') return enter(ctx)
  ctx.tag=await invited(request,env)
  if(!ctx.tag) return Response.json({code:403,message:'请重新打开邀请链接',expired:true},{status:403})
  ctx.me=await actor(db,request)
  for (const handle of [accounts,media,social]) {
    const response=await handle(ctx)
    if (response!==undefined) return response instanceof Response?response:reply(response)
  }
  fail(404,'未找到')
}

export default {
  async fetch(request,env) {
    let response
    try { response=await dispatch(request,env) }
    catch(e) {
      const code=e.clientStatus||500
      if(code===500) console.error('Gallery request failed',e.name, String(e.message).slice(0,120))
      response=Response.json({code,message:code===500?'服务繁忙，请稍后重试':e.message},{status:code})
    }
    const headers = response.headers
    if(!headers.has('Cache-Control')) headers.set('Cache-Control','private, no-store')
    headers.set('X-Content-Type-Options','nosniff')
    headers.set('Referrer-Policy','no-referrer')
    headers.set('X-Robots-Tag','noindex, nofollow, noarchive')
    headers.set('Content-Security-Policy',"default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'")
    return response
  }
}
