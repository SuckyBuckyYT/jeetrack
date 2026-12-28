import {env} from 'cloudflare:workers'

const headers={'cache-control':'no-store','X-Content-Type-Options':'nosniff'}
const cookieName='__Host-jeetrack-remember'
// Browsers such as Chrome cap cookie lifetimes at 400 days. Renew on use.
const rememberSeconds=400*24*60*60
const cookie=(token:string,maxAge:number)=>`${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`
const reply=(data:object,status=200,setCookie?:string)=>Response.json(data,{status,headers:setCookie?{...headers,'Set-Cookie':setCookie}:headers})
const error=(message:string,status=400)=>reply({error:message},status)
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
const random=(n:number)=>hex(crypto.getRandomValues(new Uint8Array(n)))
const hash=async(value:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))
const secret=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const cookieToken=(req:Request)=>{
  const value=req.headers.get('cookie')?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1)
  return secret(value)?value:null
}
const validPayload=(v:unknown)=>typeof v==='string'&&v.length>=40&&v.length<350000&&/^[A-Za-z0-9+/]+={0,2}$/.test(v)
const invalid='Incorrect user ID or password.'
const expired='Your session expired. Sign in again to load your progress.'
const conflict='Your progress changed on another device. Reload the saved version before editing.'

export async function POST(req:Request){
  if(!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('x-jee-track')!=='1')return error('Unsupported request',403)
  // The custom header requires a CORS preflight for cross-origin requests.
  // Reject browser cross-site requests too, even if a proxy changes the URL's origin.
  if(req.headers.get('sec-fetch-site')==='cross-site')return error('Unsupported request',403)
  if(Number(req.headers.get('content-length'))>360000)return error('Progress is too large to save.',413)
  const db=env.DB
  if(!db)return error('Account storage is temporarily unavailable.',503)
  const now=Date.now()
  try{
    const body=await req.text()
    if(body.length>360000)return error('Progress is too large to save.',413)
    const b=JSON.parse(body)
    const act=b.action
    const rememberedToken=cookieToken(req)
    if(['salt','create','login'].includes(act)){
      if(typeof b.uid!=='string'||!/^[a-z0-9_.-]{3,32}$/.test(b.uid))return error('Use 3–32 letters, numbers, dots, underscores or hyphens.')
      const ip=req.headers.get('cf-connecting-ip')||'local'
      const window=Math.floor(now/600000)
      const bucket=await hash([ip,act,window].join(':'))
      const rate=await db.prepare('INSERT INTO limits(bucket,count,expires) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count').bind(bucket,now+1200000).first<{count:number}>()
      if((rate?.count||0)>(act==='create'?12:60))return error('Too many attempts. Try again in 10 minutes.',429)
      if(act==='salt'){
        const user=await db.prepare('SELECT salt FROM users WHERE uid=?').bind(b.uid).first<{salt:string}>()
        return reply({salt:user?.salt||random(16)})
      }
      if(!secret(b.proof))return error(invalid,401)
      const verifier=await hash(b.proof)
      const token=random(32)
      const remember=b.remember===true
      const expires=now+(remember?rememberSeconds*1000:86400000*7)
      const session=db.prepare('INSERT INTO sessions(digest,uid,expires) VALUES(?,?,?)').bind(await hash(token),b.uid,expires)
      // Only replace/revoke the old remembered browser session after successful authentication.
      const replaceSession=async()=>{
        const statements=[session]
        if(rememberedToken)statements.push(db.prepare('DELETE FROM sessions WHERE digest=?').bind(await hash(rememberedToken)))
        await db.batch([...statements,db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),db.prepare('DELETE FROM limits WHERE expires<=?').bind(now)])
      }
      const browserSessionId=remember?await hash('jeetrack/browser-session/'+token):undefined
      const authenticated=(data:object)=>remember
        ?reply({...data,expires,browserSessionId},200,cookie(token,rememberSeconds))
        :reply({...data,token},200,rememberedToken?cookie('',0):undefined)
      if(act==='create'){
        if(typeof b.salt!=='string'||!/^[a-f0-9]{32}$/.test(b.salt)||!validPayload(b.payload))return error('Invalid account data.')
        const created=await db.prepare('INSERT INTO users(uid,salt,verifier,payload) VALUES(?,?,?,?) ON CONFLICT(uid) DO NOTHING').bind(b.uid,b.salt,verifier,b.payload).run()
        if(!created.meta.changes)return error('That user ID is taken. Choose another or sign in.',409)
        await replaceSession()
        return authenticated({revision:1})
      }
      const data=await db.prepare('SELECT payload,revision FROM users WHERE uid=? AND verifier=?').bind(b.uid,verifier).first()
      if(!data)return error(invalid,401)
      await replaceSession()
      return authenticated(data)
    }
    // Old clients retain their bearer-token path. Remembered clients use only
    // the HttpOnly cookie and their expected account, never a token in JS.
    const fromCookie=b.token===undefined
    const token=fromCookie?rememberedToken:b.token
    if(!secret(token))return error(expired,401)
    const digest=await hash(token)
    const user=await db.prepare('SELECT uid,expires FROM sessions WHERE digest=? AND expires>?').bind(digest,now).first<{uid:string;expires:number}>()
    if(!user){
      return fromCookie?reply({error:expired},401,cookie('',0)):error(expired,401)
    }
    if(fromCookie&&(b.uid!==user.uid||b.browserSessionId!==await hash('jeetrack/browser-session/'+token)))return error(expired,401)
    if(act==='logout'){
      await db.prepare('DELETE FROM sessions WHERE digest=?').bind(digest).run()
      return reply({ok:true},200,fromCookie?cookie('',0):undefined)
    }
    // Keep remembered sessions alive on use. Expiry is a rolling inactivity
    // limit, not a fixed deadline. Regular tab-only sessions are unchanged.
    const sessionReply=async(data:object)=>{
      if(!fromCookie)return reply(data)
      const nextExpiry=now+rememberSeconds*1000
      // Refresh on visits; throttle frequent autosaves to at most once a day.
      if(act==='read'||user.expires<nextExpiry-86400000){
        const updated=await db.prepare('UPDATE sessions SET expires=MAX(expires,?) WHERE digest=? AND expires>? RETURNING expires').bind(nextExpiry,digest,now).first<{expires:number}>()
        if(!updated)return error(expired,401)
        return reply({...data,expires:updated.expires},200,cookie(token,rememberSeconds))
      }
      return reply({...data,expires:user.expires})
    }
    if(act==='read'){
      const data=await db.prepare('SELECT payload,revision FROM users WHERE uid=?').bind(user.uid).first()
      return data?await sessionReply(data):error(expired,401)
    }
    if(act==='write'&&validPayload(b.payload)&&Number.isSafeInteger(b.revision)){
      const result=await db.prepare('UPDATE users SET payload=?,revision=revision+1 WHERE uid=? AND revision=? RETURNING revision').bind(b.payload,user.uid,b.revision).first()
      if(result)return await sessionReply(result)
      const prior=await db.prepare('SELECT revision FROM users WHERE uid=? AND payload=?').bind(user.uid,b.payload).first()
      return prior?await sessionReply(prior):error(conflict,409)
    }
    return error('Invalid request.')
  }catch{
    return error('Could not reach account storage. Please try again.',503)
  }
}
