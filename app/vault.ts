import {empty,type Progress} from './syllabus'
import {getBrowserKey,setBrowserKey,clearBrowserKey,clearBrowserKeyIfMatches,refreshBrowserKey,type BrowserKey} from './remembered-browser'
const enc=new TextEncoder()
const hex=(arr:Uint8Array)=>Array.from(arr,b=>b.toString(16).padStart(2,'0')).join('')
const bytes=(s:string)=>Uint8Array.from(s.match(/../g)!,b=>parseInt(b,16))
const rand=(n:number)=>crypto.getRandomValues(new Uint8Array(n))
const encode=(arr:Uint8Array)=>{
  let s=''
  for(let i=0;i<arr.length;i+=8192)s+=String.fromCharCode(...arr.subarray(i,i+8192))
  return btoa(s)
}
async function keys(password:string,salt:string){
  const input=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
  const base=await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes(salt),iterations:600000,hash:'SHA-256'},input,256)
  const master=await crypto.subtle.importKey('raw',base,'HKDF',false,['deriveBits'])
  const derive=async(label:string)=>hex(new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:bytes(salt),info:enc.encode('jeetrack/v1/'+label)},master,256)))
  return {proof:await derive('authentication'),key:await derive('encryption')}
}
type TabSession={uid:string;token:string;key:string;revision:number}
type RememberedSession=BrowserKey&{revision:number}
type Session=TabSession|RememberedSession
const isTab=(s:Session):s is TabSession=>'token' in s
const credentials=(s:Session)=>isTab(s)?{token:s.token}:{uid:s.uid,browserSessionId:s.browserSessionId}
async function aes(key:string|CryptoKey){
  return typeof key==='string'?crypto.subtle.importKey('raw',bytes(key),'AES-GCM',false,['encrypt','decrypt']):key
}
async function encrypt(p:Progress,key:string|CryptoKey){
  const iv=rand(12)
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(key),enc.encode(JSON.stringify(p)))
  return encode(new Uint8Array([...iv,...new Uint8Array(data)]))
}
async function decrypt(payload:string,key:string|CryptoKey):Promise<Progress>{
  const data=Uint8Array.from(atob(payload),v=>v.charCodeAt(0))
  const buffer=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},await aes(key),data.slice(12))
  return JSON.parse(new TextDecoder().decode(buffer))
}
export class ApiError extends Error{
  constructor(message:string,public code:number){super(message)}
}
async function api(action:string,fields:object){
  const response=await fetch('/api/vault',{method:'POST',headers:{'Content-Type':'application/json','X-Jee-Track':'1'},body:JSON.stringify({action,...fields}),credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(20000)})
  const data=await response.json() as {token:string;revision:number;salt:string;payload:string;error:string;expires:number;browserSessionId:string}
  if(!response.ok)throw new ApiError(data.error,response.status)
  return data
}
const sessionName='jeetrack.session.v1'
const guestName='jeetrack.guest.v1'
let current:Session|null=null
function remember(s:Session){
  current=s
  if(isTab(s))sessionStorage.setItem(sessionName,JSON.stringify(s))
  else sessionStorage.removeItem(sessionName)
}
export async function restore(){
  const stored=sessionStorage.getItem(sessionName)
  if(stored){
    const s=JSON.parse(stored) as TabSession
    const data=await api('read',credentials(s))
    const p=await decrypt(data.payload,s.key)
    remember({...s,revision:data.revision})
    return {uid:s.uid,p}
  }
  // Read failure (disabled IndexedDB) must not prevent guest use or normal login.
  const saved=await getBrowserKey().catch(()=>undefined)
  if(saved){
    // The server and its cookie decide whether a remembered session is valid.
    // A local timestamp may be stale if another tab renewed it.
    try{
      const data=await api('read',{uid:saved.uid,browserSessionId:saved.browserSessionId})
      const p=await decrypt(data.payload,saved.key)
      await refreshBrowserKey(saved,data.expires).catch(()=>{})
      remember({...saved,expires:Math.max(saved.expires,data.expires||0),revision:data.revision})
      return {uid:saved.uid,p}
    }catch(e){
      if(e instanceof ApiError&&e.code===401)await clearBrowserKeyIfMatches(saved).catch(()=>{})
      else if(e instanceof DOMException&&e.name==='OperationError'){
        await clearBrowserKeyIfMatches(saved).catch(()=>{})
        await api('logout',{uid:saved.uid,browserSessionId:saved.browserSessionId}).catch(()=>{})
        throw new ApiError('Could not unlock your remembered checklist. Sign in again to load your progress.',401)
      }
      throw e
    }
  }
  const guest=sessionStorage.getItem(guestName)
  if(guest){
    const {key,payload}=JSON.parse(guest)
    return {uid:'',p:await decrypt(payload,key)}
  }
  return {uid:'',p:empty()}
}
export async function authenticate(create:boolean,id:string,password:string,guest:Progress,rememberBrowser=false){
  const uid=id.trim().toLowerCase()
  const salt:string=create?hex(rand(16)):(await api('salt',{uid})).salt
  const {proof,key}=await keys(password,salt)
  const data=create?await api('create',{uid,salt,proof,payload:await encrypt(guest,key),remember:rememberBrowser}):await api('login',{uid,proof,remember:rememberBrowser})
  const p=create?guest:await decrypt(data.payload,key)
  let remembered=false
  if(rememberBrowser){
    const saved:BrowserKey={uid,key:await aes(key),expires:data.expires,browserSessionId:data.browserSessionId}
    try{
      if(!Number.isFinite(saved.expires)||!saved.browserSessionId)throw new Error('Remembered sign-in is unavailable.')
      await setBrowserKey(saved)
      // Verify the browser accepted the cookie before claiming it will remember.
      const verified=await api('read',{uid,browserSessionId:saved.browserSessionId})
      const fresh=await decrypt(verified.payload,saved.key)
      await refreshBrowserKey(saved,verified.expires).catch(()=>{})
      remember({...saved,expires:Math.max(saved.expires,verified.expires||0),revision:verified.revision})
      remembered=true
      if(create)sessionStorage.removeItem(guestName)
      return {uid,p:fresh,remembered}
    }catch{
      await clearBrowserKeyIfMatches(saved).catch(()=>{})
      // If a browser blocks storage/cookies, keep the ordinary tab-only experience.
      // The successful account creation is not repeated.
      const fallback=await api('login',{uid,proof,remember:false})
      const fresh=await decrypt(fallback.payload,key)
      remember({uid,key,token:fallback.token,revision:fallback.revision})
      if(create)sessionStorage.removeItem(guestName)
      return {uid,p:fresh,remembered}
    }
  }
  await clearBrowserKey().catch(()=>{})
  remember({uid,key,token:data.token,revision:data.revision})
  if(create)sessionStorage.removeItem(guestName)
  return {uid,p,remembered}
}
export async function logout(){
  const s=current
  current=null
  sessionStorage.removeItem(sessionName)
  if(s&&!isTab(s)){
    const localCleared=await clearBrowserKeyIfMatches(s).then(()=>true,()=>false)
    const revoked=await api('logout',credentials(s)).then(()=>true,e=>e instanceof ApiError&&e.code===401)
    return {confirmed:localCleared||revoked,revoked}
  }
  if(s)void api('logout',credentials(s)).catch(()=>{})
  return {confirmed:true,revoked:true}
}
export async function persist(p:Progress){
  const s=current
  if(!s){
    const key=hex(rand(32))
    const payload=await encrypt(p,key)
    sessionStorage.setItem(guestName,JSON.stringify({key,payload}))
    return
  }
  const payload=await encrypt(p,s.key)
  const send=()=>api('write',{...credentials(s),revision:s.revision,payload})
  let data
  try{data=await send()}catch(e){if(e instanceof ApiError)throw e;data=await send()}
  if(current===s){
    if(isTab(s))remember({...s,revision:data.revision})
    else{
      await refreshBrowserKey(s,data.expires).catch(()=>{})
      if(current===s)remember({...s,expires:Math.max(s.expires,data.expires||0),revision:data.revision})
    }
  }
}
