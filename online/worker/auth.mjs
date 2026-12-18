const bytes = s => new TextEncoder().encode(s)
const hex = a => Array.from(new Uint8Array(a), x=>x.toString(16).padStart(2,'0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(24)))
export const sha = async a => hex(await crypto.subtle.digest('SHA-256',typeof a === 'string' ? bytes(a) : a))
export function equal(a,b) {
  if (!a || !b || a.length !== b.length) return false
  let d = 0
  for (let i=0; i<a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d===0
}

const now = () => Math.floor(Date.now()/1000)
const month = 30*86400
export function cookie(req,name) {
  return (req.headers.get('cookie') || '').split(';').map(s=>s.trim())
    .find(s=>s.startsWith('__Host-gy_'+name+'='))?.split('=')[1] || ''
}
function issue(name,value,ttl) {
  return '__Host-gy_'+name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+ttl
}
async function sign(secret,message) {
  const key = await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  return hex(await crypto.subtle.sign('HMAC',key,bytes(message)))
}

// The invitation stays out of HTTP URLs. Each browser gets a time-limited pass.
export async function invited(req,env) {
  const [tag,expiry,nonce,signature] = cookie(req,'gate').split('.')
  if (!['member','owner'].includes(tag) || !/^\d+$/.test(expiry) || +expiry<=now() || !nonce || !signature) return null
  const key = tag==='owner' ? env.OWNER_KEY : env.GATE_KEY
  if (!key || !equal(signature,await sign(key,[tag,expiry,nonce].join('.')))) return null
  return tag
}

export async function enter(ctx) {
  const {env,db,body,fail,reply}=ctx
  const code = (await body()).code
  if (typeof code !== 'string' || !env.GATE_KEY || env.GATE_KEY.length<32) fail(403,'邀请无效')
  const owner = equal(code,env.OWNER_KEY)
  if (!owner && !equal(code,env.GATE_KEY)) fail(403,'邀请无效，请检查邀请链接')
  if (owner && await db.prepare('SELECT 1 FROM users WHERE is_admin=1').first()) fail(409,'站长已注册，请使用普通邀请链接登录')
  const ttl = owner ? 1200 : month
  const pass = [owner?'owner':'member',now()+ttl,random()].join('.')
  const sig = await sign(owner ? env.OWNER_KEY : env.GATE_KEY,pass)
  return reply({owner},issue('gate',pass+'.'+sig,ttl))
}

export async function actor(db,req) {
  const sid = cookie(req,'sid')
  if (!/^[a-f0-9]{48}$/.test(sid)) return null
  const user = await db.prepare('SELECT u.id,u.account,u.nickname,u.bio,u.is_admin AS admin FROM sessions s JOIN users u ON s.actor_id=u.id WHERE s.digest=? AND s.expires>?')
    .bind(await sha(sid),now()).first()
  return user && {...user,admin:!!user.admin}
}

async function passwordHash(password,salt,pepper) {
  // Use a per-account salt and keep the server-side pepper separate from D1.
  const key = await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits'])
  const hash=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256)
  return salt+':'+await sign(pepper,'credential:'+hex(hash))
}
function text(v,n,fail,optional=false) {
  if (typeof v!=='string'||(!optional&&!v.trim())||v.trim().length>n) fail(400,'请检查输入内容及长度')
  return v.trim()
}
export async function accounts(ctx) {
  const {db,body,method,path,me,request,fail,env,tag,reply}=ctx
  if (method==='POST' && path==='/users/logout') {
    await db.prepare('DELETE FROM sessions WHERE digest=?').bind(await sha(cookie(request,'sid'))).run()
    return reply(null,issue('sid','',0))
  }
  if (path==='/users/me') {
    if (!me) fail(401,'请先登录')
    if (method==='GET') return me
    if (method==='PUT') {
      const {nickname,bio} = await body()
      await db.prepare('UPDATE users SET nickname=?,bio=? WHERE id=?')
        .bind(text(nickname,32,fail),text(bio??'',240,fail,true),me.id).run()
      return null
    }
  }
  if (method!=='POST' || !['/users/register','/users/login'].includes(path)) return
  const data=await body(),account=text(data.account,32,fail)
  if(!/^[a-zA-Z0-9_]{3,32}$/.test(account)) fail(400,'账号需为 3 至 32 位字母、数字或下划线')
  if(typeof data.password!=='string'||!data.password.trim()||data.password.length<8||data.password.length>128) fail(400,'密码长度为 8 至 128 位')
  const registration = path==='/users/register'
  const subject=await sha((registration?'join:':'login:') + (request.headers.get('CF-Connecting-IP') || 'group') + (registration?'':':'+account.toLowerCase()))
  const attempt=await db.prepare('INSERT INTO attempts(subject,count,expires) VALUES (?,1,?) ON CONFLICT(subject) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING count')
    .bind(subject,now()+600,now(),now()).first()
  if (attempt.count>16) fail(429,'操作过于频繁，请稍后再试')
  const pepper=env.PASSWORD_PEPPER
  if (!pepper) fail(503,'正在初始化登录服务')
  if (registration) {
    const nickname=text(data.nickname,32,fail)
    const hash=await passwordHash(data.password,random(),pepper)
    const registered=await db.prepare('INSERT INTO users(account,pass_hash,nickname,is_admin) VALUES (?,?,?,?) ON CONFLICT DO NOTHING RETURNING id')
      .bind(account,hash,nickname,tag==='owner'?1:0).first()
    if (!registered) fail(409,'账号已注册或站长邀请已使用')
    return null
  }
  const found=await db.prepare('SELECT id,pass_hash,is_admin FROM users WHERE account=?').bind(account).first()
  const hash=await passwordHash(data.password,found?.pass_hash?.split(':')[0] || random(),pepper)
  if(!found?.pass_hash || !equal(hash,found.pass_hash)) fail(401,'账号或密码错误')
  const sid=random()
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires<=? OR digest=?').bind(now(),await sha(cookie(request,'sid'))),
    db.prepare('DELETE FROM attempts WHERE subject=? OR expires<=?').bind(subject,now()),
    db.prepare('INSERT INTO sessions(digest,actor_id,expires) VALUES (?,?,?)').bind(await sha(sid),found.id,now()+month)
  ])
  return reply({id:found.id,admin:!!found.is_admin},issue('sid',sid,month))
}
