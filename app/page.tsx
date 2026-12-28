'use client'
import {useEffect,useState,useRef} from 'react'
import {Atom,FlaskConical,Radical,House,UserRound,Plus,Bookmark,Search,SlidersHorizontal,ListOrdered,ChevronDown,Check,Minus,BookOpen,Layers,CloudCheck,X,Ellipsis,CheckCircle2,LoaderCircle} from 'lucide-react'
import {subjects,base,chapters,stats,key,empty,type Chapter,type Subject,type Grade,type Progress} from './syllabus'
import {Mark,Gauge,SubjectArt,Terrain} from './visuals'
import {Account,Auth,Dialog,Editor,Select} from './dialogs'
import {persist,restore,logout,ApiError} from './vault'
import {chapterList,groupChapters,sorts,generalSorts,filters,type Sort,type Status} from './chapter-list'

const icons={Home:House,Physics:Atom,Chemistry:FlaskConical,Maths:Radical,Completed:CheckCircle2}
type Section='Home'|Subject|'Completed'
type Modal='login'|'create'|'account'|'add'|'edit'|'discard'|null
const sectionList:Section[]=['Home',...subjects,'Completed']
function Bar({percent}:{percent:number}){
  return <div className="track" aria-hidden="true"><span style={{width:percent+'%'}}/></div>
}
function Tick({label,done,some=false,toggle}:{label:string;done:boolean;some?:boolean;toggle:()=>void}){
  return <button className={'tick'+(done?' checked':some?' partial':'')} role="checkbox" aria-label={label} aria-checked={done||(!some?false:'mixed')} onClick={toggle}>{done?<Check/>:some?<Minus/>:null}</button>
}

export default function Tracker(){
  const [section,setSection]=useState<Section>('Home'),[grade,setGrade]=useState<Grade|0>(0)
  const [p,setP]=useState<Progress>(empty),[uid,setUid]=useState('')
  const [dialog,modal]=useState<Modal>(null),[editing,edit]=useState<Chapter>()
  const [ready,setReady]=useState(false),[saving,setSaving]=useState(false),[failure,fail]=useState('')
  const [query,search]=useState(''),[status,filter]=useState<Status>('All chapters'),[pins,onlyPins]=useState(false)
  const [order,setOrder]=useState<Sort>('Completed first')
  const [finishedSubject,chooseSubject]=useState<Subject|null>(null)
  const [collapsed,collapse]=useState<string[]>([])
  const [expanded,expand]=useState<string[]>([]),[limit,setLimit]=useState(8)
  const [notice,notify]=useState(''),[branch,setBranch]=useState('All branches')
  const queue=useRef<Progress|null>(null),working=useRef(false),dirty=useRef(false)
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  const list=chapters(p),isHome=section==='Home',isCompleted=section==='Completed'
  const isSubject=!isHome&&!isCompleted
  function flash(message:string){
    notify(message);clearTimeout(timer.current);timer.current=setTimeout(()=>notify(''),4200)
  }
  function resetList(){setLimit(8);collapse([])}
  function resetFilters(){
    filter('All chapters');search('');onlyPins(false);resetList()
    setBranch('All branches');expand([]);chooseSubject(null)
  }
  function navigate(s:Section){
    setSection(s);resetFilters()
    setOrder(s==='Completed'?'Recently updated':'Completed first')
    if(s==='Home'||s==='Completed')setGrade(0)
    window.scrollTo({top:0,behavior:'instant'})
  }
  async function load(){
    try{const state=await restore();setP(state.p);setUid(state.uid);setReady(true);fail('')}
    catch(e){
      if(e instanceof ApiError&&e.code===401){await logout();setReady(true);flash(e.message);modal('login')}
      else fail('Could not load your saved checklist. Please retry.')
    }
  }
  useEffect(()=>{
    void load()
    const stop=(e:BeforeUnloadEvent)=>{if(dirty.current){e.preventDefault();e.returnValue=true}}
    window.addEventListener('beforeunload',stop)
    return ()=>{window.removeEventListener('beforeunload',stop);clearTimeout(timer.current)}
  },[])
  async function flush(){
    if(working.current)return
    working.current=true
    setSaving(true);fail('')
    while(queue.current){
      const next:Progress=queue.current
      queue.current=null
      try{await persist(next)}
      catch(e){
        if(!queue.current)queue.current=next
        fail(e instanceof ApiError?e.message:'Changes are still on this page. Reconnect and retry to save.')
        break
      }
    }
    dirty.current=Boolean(queue.current)
    working.current=false
    setSaving(false)
  }
  function change(next:Progress){
    if(!ready)return
    const first=!uid&&!sessionStorage.getItem('jeetrack.guest.v1')&&!working.current
    setP(next)
    queue.current=next;dirty.current=true
    void flush()
    if(first)flash('Guest progress lasts for this tab. Create an account to keep it.')
  }
  function tick(c:Chapter,i?:number){
    const done={...p.done}
    const complete=stats([c],p).complete>0
    c.topics.forEach((_,n)=>{
      if(i!==undefined&&n!==i)return
      const k=key(c,n)
      if(i===undefined?!complete:!done[k])done[k]=true
      else delete done[k]
    })
    change({...p,done,recent:[c.id,...p.recent.filter(id=>id!==c.id)].slice(0,12)})
    if(isCompleted&&ready)flash(c.name+' moved to Uncompleted.')
  }
  function saveChapter(c:Chapter){
    const original=base.concat(p.custom).find(item=>item.id===c.id)
    const next={...p,grades:{...p.grades,[c.id]:c.grade}}
    if(original)next.extras={...p.extras,[c.id]:c.topics.slice(original.topics.length)}
    else next.custom=[...p.custom,c]
    change(next);modal(null)
    if(!original||editing?.grade!==c.grade||(isCompleted&&!stats([c],next).complete)){
      setSection(c.subject);setGrade(c.grade)
      resetFilters();setOrder('Completed first')
    }
    collapse([])
    expand([...new Set([...expanded,c.id])])
    flash(original?'Chapter updated':'Chapter added')
    setTimeout(()=>document.getElementById('row-'+c.id)?.scrollIntoView({block:'center',behavior:'smooth'}),70)
  }
  function remove(c:Chapter){
    const next=structuredClone(p)
    next.custom=next.custom.filter(item=>item.id!==c.id)
    next.pins=next.pins.filter(id=>id!==c.id)
    next.recent=next.recent.filter(id=>id!==c.id)
    delete next.grades[c.id];delete next.extras[c.id]
    c.topics.forEach((_,i)=>delete next.done[key(c,i)])
    change(next);modal(null);flash('Chapter deleted')
  }
  const scoped=list.filter(c=>(!isSubject||c.subject===section)&&(!grade||grade===c.grade))
  const overall=stats(scoped,p)
  const q=query.toLowerCase().trim()
  const matches=scoped.filter(c=>{
    if(isCompleted&&finishedSubject&&c.subject!==finishedSubject)return false
    if(pins&&!p.pins.includes(c.id))return false
    if(branch!=='All branches'&&c.branch!==branch)return false
    return !q||[c.name,c.subject,c.branch||'',...c.topics].some(v=>v.toLowerCase().includes(q))
  })
  const filtered=chapterList(matches,p,isCompleted?'Completed':status,order)
  const visible=isHome?filtered.slice(0,limit):filtered
  const groups=groupChapters(visible,order,isSubject)
  const firstCompletion=isCompleted&&!stats(list,p).complete
  const selector=<div className="segments" role="group" aria-label="Class filter">{([0,11,12] as const).map(n=><button key={n} aria-pressed={grade===n} onClick={()=>{setGrade(n);resetList()}}>{n?'Class '+n:'All classes'}</button>)}</div>
  const toolbar=<div className={'tools'+(section==='Chemistry'?' chemistry-tools':'')}>
    <div className="find"><Search/><input aria-label="Search chapters or topics" placeholder="Search chapters or topics" value={query} onChange={e=>{search(e.target.value);resetList()}}/>{query&&<button className="icon" aria-label="Clear search" onClick={()=>{search('');resetList()}}><X/></button>}</div>
    {section==='Chemistry'&&<Select aria-label="Chemistry branch" value={branch} onChange={e=>{setBranch(e.target.value);resetList()}}>{['All branches','Physical','Organic','Inorganic'].map(b=><option key={b}>{b}</option>)}</Select>}
    {!isCompleted&&<div className="filter"><SlidersHorizontal/><Select aria-label="Filter chapters" title="Filter by status" value={status} onChange={e=>{
      const next=e.target.value as Status
      filter(next);resetList()
      if(next==='Recent')setOrder('Recently updated')
    }}>{filters.map(st=><option key={st}>{st}</option>)}</Select></div>}
    <div className="filter sort"><ListOrdered/><Select aria-label="Sort chapters" title="Sort chapters" value={order} onChange={e=>{setOrder(e.target.value as Sort);resetList()}}>
      {(isCompleted?generalSorts:sorts).map(s=><option key={s}>{s}</option>)}
    </Select></div>
    <button className="square" title="Bookmarked chapters" aria-label="Bookmarked chapters" aria-pressed={pins} onClick={()=>{onlyPins(!pins);resetList()}}><Bookmark fill={pins?'currentColor':'none'}/></button>
  </div>
  const close=()=>modal(null)
  const authDisabled=!ready||saving||!!failure
  const locked=!ready
  return <>
    <header>
      <div className="wrap topbar">
        <button className="brand" onClick={()=>navigate('Home')} aria-label="JEETrack home"><Mark/><span>JEE<span>Track</span></span></button>
        <nav>{sectionList.map(item=>{const Icon=icons[item];return <button key={item} aria-current={item===section?'page':undefined} onClick={()=>navigate(item)}><Icon/>{item}</button>})}</nav>
        <div className="user">
          {uid&&<span className="sync" title={failure?'Unsaved changes':saving?'Saving':'Saved'}>{saving?<LoaderCircle className="spin"/>:failure?<CloudCheck color="orange"/>:<CloudCheck/>}</span>}
          <button disabled={authDisabled} className="secondary signin" onClick={()=>modal(uid?'account':'login')}><UserRound/><span>{uid||'Sign in'}</span></button>
        </div>
      </div>
    </header>
    <main className="wrap">
      {failure&&<div className="failure" role="alert">{failure}<button className="link" onClick={()=>{if(failure.includes('another device')||failure.includes('expired'))modal('discard');else if(!ready)void load();else void flush()}}>{failure.includes('another device')||failure.includes('expired')?'Reload':'Retry'}</button></div>}
      {isCompleted?<div className="intro between completed-intro">
        <div><h1>Completed chapters <span className="count-badge">{overall.complete}</span></h1>
        <p>Chapters appear here when every topic is ticked. Select a subject to narrow the list.</p></div>
        {selector}
      </div>:<div className="intro between">
        <div><h1>{isHome?'Syllabus overview':section}</h1><p>{isHome?'Track your JEE preparation by checking off chapters and topics as you go.':'Expand a chapter to track individual topics, or tick it to complete them all.'}</p></div>
        <button className="primary add" disabled={locked} onClick={()=>{edit(undefined);modal('add')}}><Plus/>Add chapter</button>
      </div>}
      {!isCompleted&&<section className="hero" aria-label="Progress summary">
        <Terrain value={overall.percent}/>
        <Gauge value={overall.percent}/>
        <div className="metrics">
          <h2>{grade?'Class '+grade+' progress':isHome?'Overall progress':section+' progress'}</h2>
          <div className="counts">
            <div><span><BookOpen/>Chapters</span><b>{overall.complete}<em> / {overall.count}</em></b></div>
            <div><span><Layers/>Topics</span><b>{overall.done}<em> / {overall.total}</em></b></div>
          </div>
        </div>
      </section>}
      {(isHome||isCompleted)&&<section className="subjects" aria-label={isCompleted?'Filter completed chapters by subject':'Subjects'}>
        {isHome&&<div className="between caption"><h2>Subjects</h2>{selector}</div>}
        <div className="cards">
          {subjects.map(subject=>{
            const s=stats(scoped.filter(c=>c.subject===subject),p)
            return <button key={subject} className={'card '+subject} aria-pressed={isCompleted?finishedSubject===subject:undefined} onClick={()=>{
              if(isCompleted){chooseSubject(finishedSubject===subject?null:subject);resetList()}
              else navigate(subject)
            }}>
              <SubjectArt subject={subject}/>
              <div className="cardinfo"><h3>{subject}</h3><span>{s.complete} / {s.count} chapters</span></div>
              <div className="barline"><Bar percent={s.percent}/><b>{s.percent}%</b></div>
            </button>
          })}
        </div>
      </section>}
      <section className="checklist">
        <div className="between caption">
          <h2>{isHome?'Chapter checklist':isCompleted?(finishedSubject||'All subjects'):'Chapters'}{isCompleted&&<span className="shown-count"> ({filtered.length})</span>}</h2>
          {isSubject?selector:toolbar}
        </div>
        {isSubject&&toolbar}
        {groups.map(group=>{
          const hidden=!!group.title&&collapsed.includes(group.title)
          return <div className="chapter-group" key={group.title}>
          {group.title&&<button className="group-title" aria-expanded={!hidden} onClick={()=>collapse(hidden?collapsed.filter(t=>t!==group.title):[...collapsed,group.title])}>
            {group.title==='Completed'?<CheckCircle2/>:<span className="open-ring"/>}
            {group.title}<span className="group-count">{group.rows.length}</span><ChevronDown/>
          </button>}
          {!hidden&&<div className="rows">
          {group.rows.map(({c,s})=>{
            const Icon=icons[c.subject]
            const isPin=p.pins.includes(c.id)
            const matchesTopic=!!q&&c.topics.some(t=>t.toLowerCase().includes(q))&&!c.name.toLowerCase().includes(q)
            const show=matchesTopic?!expanded.includes('hide-'+c.id):expanded.includes(c.id)
            const toggleId=matchesTopic?'hide-'+c.id:c.id
            return <article key={c.id} id={'row-'+c.id} className={c.subject+(show?' open':'')}>
              <div className="row">
                <Tick label={c.name+' · Class '+c.grade+' '+c.subject} done={!!s.complete} some={s.done>0} toggle={()=>tick(c)}/>
                <button className="details" aria-expanded={show} onClick={()=>expand(expanded.includes(toggleId)?expanded.filter(id=>id!==toggleId):[...expanded,toggleId])}>
                  <span className="name">{c.name}</span>
                  <span className="discipline"><Icon/>{c.subject}</span>
                  <span className="grade">Class {c.grade}</span>
                  <span className="topic-count">{s.complete?<CheckCircle2/>:null}{s.done} / {s.total} topics</span>
                  <ChevronDown className="expand"/>
                </button>
                <button className="icon bookmark" aria-label={'Bookmark '+c.name} aria-pressed={isPin} onClick={()=>change({...p,pins:isPin?p.pins.filter(id=>id!==c.id):[...p.pins,c.id]})}><Bookmark fill={isPin?'currentColor':'none'}/></button>
              </div>
              {show&&<div className="topics">
                <div className="between">
                  <b>{c.branch?c.branch+' chemistry · ':c.custom?'Custom chapter · ':''}{s.percent}% complete</b>
                  <button className="link manage" onClick={()=>{edit(c);modal('edit')}}><Ellipsis/>Manage chapter</button>
                </div>
                <Bar percent={s.percent}/>
                {c.topics.map((topic,i)=>{
                  const done=!!p.done[key(c,i)]
                  return <button key={i} role="checkbox" aria-checked={done} onClick={()=>tick(c,i)} className={'topic'+(done?' done':'')+(q&&topic.toLowerCase().includes(q)?' matched':'')}><span className={'tick'+(done?' checked':'')}>{done&&<Check/>}</span>{topic}</button>
                })}
              </div>}
            </article>
          })}
          {!filtered.length&&(firstCompletion?<div className="empty first-finish">
            <CheckCircle2/><b>No completed chapters yet</b>
            <p>Tick a chapter or finish its last topic to see it here.</p>
            <button className="secondary" onClick={()=>navigate('Home')}>Browse syllabus</button>
          </div>:<div className="empty"><b>{pins?'No bookmarks in this view':isCompleted?'No completed chapters match these filters':'No matching chapters'}</b><p>{pins?'Use the bookmark beside a chapter to save it here.':'Try another search or change your filters.'}</p><button className="link" onClick={()=>{resetFilters();setGrade(0)}}>Clear filters</button></div>)}
          </div>}
          </div>
        })}
        {isHome&&<div className="between results"><span>{visible.length} of {filtered.length} chapters</span>{limit<filtered.length&&<button onClick={()=>setLimit(limit+12)} className="secondary">Show more<ChevronDown/></button>}</div>}
      </section>
      <footer>{uid?<span><CloudCheck/>{failure?'Changes pending':saving?'Saving…':'Progress saved'}</span>:<span>Guest progress lasts for this tab. <button className="link" disabled={authDisabled} onClick={()=>modal('create')}>Create an account</button> to save across devices.</span>}</footer>
    </main>
    {notice&&<div className="toast" role="status">{notice}{!uid&&notice.includes('Guest')&&<button disabled={authDisabled} className="link" onClick={()=>{notify('');modal('create')}}>Sign up</button>}<button aria-label="Dismiss" className="icon" onClick={()=>notify('')}><X/></button></div>}
    {(dialog==='login'||dialog==='create')&&<Auth create={dialog==='create'} guest={p} close={close} onDone={(id,data,notice)=>{setP(data);setUid(id);close();resetFilters();flash(notice||'Signed in as '+id)}}/>}
    {dialog==='account'&&<Account uid={uid} close={close} leave={async()=>{setReady(false);const result=await logout();setP(empty());setUid('');navigate('Home');close();if(result.confirmed)await load();else setReady(true);flash(result.revoked?'Signed out':result.confirmed?'Signed out locally. Server sign-out could not be confirmed.':'Could not clear remembered sign-in. Clear site data in your browser.')}}/>}
    {(dialog==='add'||dialog==='edit')&&<Editor c={editing} list={list} subject={isSubject?section:'Physics'} grade={grade||11} close={close} remove={remove} save={saveChapter}/>}
    {dialog==='discard'&&<Dialog title="Reload saved progress?" close={close}><p>Changes on this page that haven’t synced will be lost.</p><div className="actions"><button className="secondary" onClick={close}>Cancel</button><button className="primary" onClick={()=>{dirty.current=false;location.reload()}}>Reload</button></div></Dialog>}
  </>
}
