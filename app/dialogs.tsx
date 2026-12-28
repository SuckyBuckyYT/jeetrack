import {useEffect,useRef,useState,type ReactNode,type FormEvent} from 'react'
import {X,Eye,EyeOff,LockKeyhole,Check,LogOut,ChevronDown,Trash2} from 'lucide-react'
import {subjects,type Chapter,type Grade,type Subject,type Progress} from './syllabus'
import {authenticate,ApiError} from './vault'

export function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    document.body.style.overflow='hidden'
    return ()=>{el.close();document.body.style.overflow=''}
  },[])
  return <dialog ref={ref} aria-labelledby="modal-heading" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="modal"><div className="between"><h2 id="modal-heading">{title}</h2><button className="icon" aria-label="Close" onClick={close}><X/></button></div>{children}</div>
  </dialog>
}
type AuthProps={create:boolean;guest:Progress;close:()=>void;onDone:(uid:string,p:Progress,notice?:string)=>void}
export function Auth(props:AuthProps){
  const [create,setCreate]=useState(props.create),[visible,show]=useState(false),[error,fail]=useState(''),[busy,wait]=useState(false)
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(busy)return
    const f=new FormData(e.currentTarget)
    const id=String(f.get('uid')).trim()
    const password=String(f.get('password'))
    if(!/^[a-zA-Z0-9_.-]{3,32}$/.test(id))return fail('Use 3–32 letters, numbers, dots, underscores or hyphens for your ID.')
    if(create&&password.length<8)return fail('Choose a password of at least 8 characters.')
    fail('');wait(true)
    try{
      const remember=f.get('remember')==='on'
      const account=await authenticate(create,id,password,props.guest,remember)
      props.onDone(account.uid,account.p,remember&&!account.remembered?'Signed in for this tab only. Browser storage is unavailable.':undefined)
    }catch(e){fail(e instanceof ApiError?e.message:'Could not connect. Check your internet connection and try again.');wait(false)}
  }
  return <Dialog title={create?'Create account':'Sign in'} close={()=>{if(!busy)props.close()}}>
    <p>{create?'Keep your progress across devices with just a user ID and password.':'Pick up where you left off on any device.'}</p>
    <form onSubmit={submit}>
      <label>User ID<input name="uid" required autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" maxLength={32} placeholder="Your user ID"/></label>
      <label>Password<span className="password"><input name="password" type={visible?'text':'password'} required autoComplete={create?'new-password':'current-password'} maxLength={256} placeholder={create?'At least 8 characters':'Your password'}/><button type="button" className="icon" aria-label={visible?'Hide password':'Show password'} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}</button></span></label>
      <label className="remember-browser"><input name="remember" type="checkbox" disabled={busy}/><span>Keep me signed in <small>Only on a device you trust. Renews automatically when you use JEETrack.</small></span></label>
      <div className="notice"><LockKeyhole size={17}/><span>{create?'Your current checklist will be encrypted and saved. Keep your password safe. There’s no email reset.':'Your progress is encrypted. Sign in to unlock it.'}</span></div>
      {error&&<div role="alert">{error}</div>}
      <button disabled={busy} className="primary wide">{busy?'Please wait…':create?'Create account':'Sign in'}</button>
    </form>
    <div className="switch">{create?'Already registered?':'New to JEETrack?'} <button disabled={busy} className="link" onClick={()=>{setCreate(!create);fail('')}}>{create?'Sign in':'Create account'}</button></div>
  </Dialog>
}
export function Account({uid,close,leave}:{uid:string;close:()=>void;leave:()=>void}){
  return <Dialog title="Your account" close={close}><p>Signed in as <strong>{uid}</strong></p><p>Progress saves automatically as you tick off topics. Sign out before leaving a shared device.</p><button className="secondary wide" onClick={leave}><LogOut/>Sign out</button></Dialog>
}
export function Select({children,...rest}:React.SelectHTMLAttributes<HTMLSelectElement>){
  return <span className="select"><select {...rest}>{children}</select><ChevronDown size={16}/></span>
}
type EditProps={
  c?:Chapter; subject:Subject; grade:Grade; close:()=>void
  save:(chapter:Chapter)=>void; remove:(c:Chapter)=>void; list:Chapter[]
}
export function Editor({c,subject,grade,close,save,remove,list}:EditProps){
  const [error,fail]=useState(''),[confirm,setConfirm]=useState(false)
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const f=new FormData(e.currentTarget)
    const name=c?.name||String(f.get('name')).trim()
    const sub=c?.subject||String(f.get('subject')) as Subject
    const g=Number(f.get('grade')) as Grade
    if(!name)return fail('Enter a chapter name.')
    if(list.some(item=>item.id!==c?.id&&item.grade===g&&item.subject===sub&&item.name.toLowerCase()===name.toLowerCase()))return fail('There is already a chapter with this name in that class.')
    const lines=String(f.get('topics')).split(/\r?\n/).map(t=>t.trim()).filter(Boolean)
    if(lines.length>100||lines.some(line=>line.length>150))return fail('Use up to 100 topics of 150 characters each.')
    const topics=[...(c?.topics||[]),...lines]
    if(new Set(topics.map(t=>t.toLowerCase())).size!==topics.length)return fail('Please remove duplicate topics.')
    if(!topics.length)topics.push('Complete '+name)
    save({id:c?.id||crypto.randomUUID(),name,subject:sub,grade:g,topics,custom:c?c.custom:true})
  }
  if(confirm&&c)return <Dialog title="Delete chapter?" close={close}><p>This removes “{c.name}” and all its topic progress from your checklist.</p><div className="actions"><button className="secondary" onClick={()=>setConfirm(false)}>Cancel</button><button className="danger" onClick={()=>remove(c)}>Delete chapter</button></div></Dialog>
  return <Dialog title={c?'Manage chapter':'Add chapter'} close={close}>
    {c&&<p>{c.name}</p>}
    <form onSubmit={submit}>
      {!c&&<label>Chapter name<input name="name" placeholder="e.g. Experimental Physics" maxLength={100} required/></label>}
      <div className="pair">
        <label>Subject<Select name="subject" disabled={!!c} defaultValue={c?.subject||subject}>{subjects.map(s=><option key={s}>{s}</option>)}</Select></label>
        <label>Class<Select name="grade" defaultValue={c?.grade||grade}><option value={11}>Class 11</option><option value={12}>Class 12</option></Select></label>
      </div>
      <label>{c?'Add topics':'Topics'} <span className="muted">(optional)</span><textarea name="topics" rows={4} placeholder="Enter one topic per line" maxLength={8000}/></label>
      {error&&<div role="alert">{error}</div>}
      <div className="actions">{c?.custom&&<button className="icon remove" aria-label="Delete chapter" onClick={()=>setConfirm(true)} type="button"><Trash2/></button>}<button className="secondary" type="button" onClick={close}>Cancel</button><button className="primary"><Check/>{c?'Save changes':'Add chapter'}</button></div>
    </form>
  </Dialog>
}
