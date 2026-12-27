import {empty,type Progress} from './syllabus'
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
type Session={uid:string;token:string;key:string;revision:number}
async function aes(key:string){
  return crypto.subtle.importKey('raw',bytes(key),'AES-GCM',false,['encrypt','decrypt'])
}
async function encrypt(p:Progress,key:string){
  const iv=rand(12)
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(key),enc.encode(JSON.stringify(p)))
  return encode(new Uint8Array([...iv,...new Uint8Array(data)]))
}
async function decrypt(payload:string,key:string):Promise<Progress>{
  const data=Uint8Array.from(atob(payload),v=>v.charCodeAt(0))
  const buffer=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},await aes(key),data.slice(12))
  return JSON.parse(new TextDecoder().decode(buffer))
}
export class ApiError extends Error{
  constructor(message:string,public code:number){super(message)}
}
async function api(action:string,fields:object){
  const response=await fetch('/api/vault',{method:'POST',headers:{'Content-Type':'application/json','X-Jee-Track':'1'},body:JSON.stringify({action,...fields}),cache:'no-store',signal:AbortSignal.timeout(20000)})
  const data=await response.json() as {token:string;revision:number;salt:string;payload:string;error:string}
  if(!response.ok)throw new ApiError(data.error,response.status)
  return data
}
const sessionName='jeetrack.session.v1'
const guestName='jeetrack.guest.v1'
let current:Session|null=null
function remember(s:Session){
  current=s
  sessionStorage.setItem(sessionName,JSON.stringify(s))
}
export async function restore(){
  const stored=sessionStorage.getItem(sessionName)
  if(stored){
    const s=JSON.parse(stored) as Session
    const data=await api('read',{token:s.token})
    const p=await decrypt(data.payload,s.key)
    remember({...s,revision:data.revision})
    return {uid:s.uid,p}
  }
  const guest=sessionStorage.getItem(guestName)
  if(guest){
    const {key,payload}=JSON.parse(guest)
    return {uid:'',p:await decrypt(payload,key)}
  }
  return {uid:'',p:empty()}
}
export async function authenticate(create:boolean,id:string,password:string,guest:Progress){
  const uid=id.trim().toLowerCase()
  const salt:string=create?hex(rand(16)):(await api('salt',{uid})).salt
  const {proof,key}=await keys(password,salt)
  const data=create?await api('create',{uid,salt,proof,payload:await encrypt(guest,key)}):await api('login',{uid,proof})
  const p=create?guest:await decrypt(data.payload,key)
  remember({uid,key,token:data.token,revision:data.revision})
  if(create)sessionStorage.removeItem(guestName)
  return {uid,p}
}
export async function logout(){
  const token=current?.token
  current=null
  sessionStorage.removeItem(sessionName)
  if(token)void api('logout',{token}).catch(()=>{})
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
  const send=()=>api('write',{token:s.token,revision:s.revision,payload})
  let data
  try{data=await send()}catch(e){if(e instanceof ApiError)throw e;data=await send()}
  if(current===s)remember({...s,revision:data.revision})
}
