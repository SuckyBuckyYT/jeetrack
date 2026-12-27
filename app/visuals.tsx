import {useEffect, useRef} from 'react'
import type {Subject} from './syllabus'

export function Mark(){
  return <svg aria-hidden="true" width="36" height="34" viewBox="0 0 38 32"><path fill="currentColor" d="M0 29 6 15h7L7 29zm10 0L19 8h7l-9 21zm10 0L32 1h7L27 29z"/></svg>
}
export function Gauge({value}:{value:number}){
  return <div className="gauge">
    <svg viewBox="0 0 180 180" aria-hidden="true">
      <circle cx="90" cy="90" r="84" fill="none" stroke="#526050" strokeWidth="4" pathLength="100" strokeDasharray=".21 .79"/>
      <circle cx="90" cy="90" r="70" fill="none" stroke="#30362f" strokeWidth="12"/>
      <circle cx="90" cy="90" r="70" fill="none" stroke="var(--lime)" strokeWidth="12" strokeLinecap="round" pathLength="100" strokeDasharray={value+' 100'} transform="rotate(-90 90 90)" style={{transition:'stroke-dasharray .35s'}}/>
      <circle cx="90" cy="20" r="6" fill="var(--lime)"/>
    </svg>
    <strong className={String(value).length>3?'smallnum':''}>{value}<span>%</span></strong>
  </div>
}

// A family of curves across a height field, projected into the progress panel.
export function Terrain({value}:{value:number}){
  const canvas=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const el=canvas.current!
    const ctx=el.getContext('2d')!
    let seed=927811
    function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
    const draw=()=>{
      seed=927811
      const dpr=Math.min(window.devicePixelRatio||1,2.5)
      const w=el.clientWidth,h=el.clientHeight
      if(!w||!h)return
      el.width=w*dpr; el.height=h*dpr
      ctx.setTransform(w*dpr/660,0,0,h*dpr/225,0,0)
      const point=(u:number,t:number)=>{
        const x=u+85*t
        const y=125+103*t - (96+value*.14)*Math.exp(-(((u-438+120*t)/94)**2))*(.84+.26*Math.cos(t*5))
          - 46*Math.exp(-(((u-192-62*t)/96)**2))*(.42+.7*Math.sin(t*5.4))
          - 104*Math.exp(-(((u-680+32*t)/111)**2))*(.8-.29*Math.sin(t*5))
          + 18*Math.sin(u/57+t*4.5)
        return [x,y]
      }
      const grad=ctx.createLinearGradient(0,0,660,0)
      grad.addColorStop(0,'#a7fa4e00');grad.addColorStop(.4,'#96f651');grad.addColorStop(.76,'#c0ff61');grad.addColorStop(1,'#8bfc45')
      ctx.strokeStyle=grad
      ctx.lineWidth=.48
      for(let i=0;i<21;i++){
        ctx.globalAlpha=.12
        ctx.beginPath();ctx.moveTo(0,12+i*36);ctx.lineTo(660,12+i*36);ctx.stroke()
        ctx.beginPath();ctx.moveTo(20+i*36,0);ctx.lineTo(20+i*36,225);ctx.stroke()
      }
      for(let i=0;i<320;i++){
        const x=random()*660,y=random()*210,r=random()**3*1.35+.25
        ctx.globalAlpha=random()*.68;ctx.fillStyle=grad
        ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
      }
      ctx.globalCompositeOperation='lighter'
      for(let j=0;j<=57;j++){
        ctx.beginPath()
        for(let i=-100;i<=680;i+=4){
          const [x,y]=point(i,j/57)
          ctx.lineTo(x,y)
        }
        ctx.globalAlpha=.24+.39*(1-j/57)+.09*Math.sin(j/5)
        ctx.lineWidth=j%7===0?1.05:.66;ctx.stroke()
      }
      for(let i=-100;i<690;i+=12){
        ctx.beginPath()
        for(let j=0;j<=57;j++){
          const [x,y]=point(i,j/57)
          ctx.lineTo(x,y)
        }
        ctx.lineWidth=.6;ctx.globalAlpha=.29;ctx.stroke()
      }
      for(let i=0;i<170;i++){
        const [x,y]=point(Math.floor(random()*47)*12+44,Math.floor(random()*58)/57)
        const r=random()**4*2.1+.45
        ctx.fillStyle=grad;ctx.globalAlpha=.85
        ctx.shadowBlur=r>1.5?10:0;ctx.shadowColor='#abff47'
        ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
      }
    }
    const observer=new ResizeObserver(draw);observer.observe(el);draw()
    return ()=>observer.disconnect()
  },[value])
  return <canvas aria-hidden="true" ref={canvas} className="terrain"/>
}

export function SubjectArt({subject}:{subject:Subject}){
  const id=subject+'-light'
  return <svg aria-hidden="true" className="subject-art" viewBox="0 0 154 124" fill="none" stroke="currentColor" strokeWidth="1.45">
    <defs><radialGradient id={id} cx=".32" cy=".25" r=".8">
      <stop stopColor="#fff"/><stop offset=".36" stopColor="currentColor"/><stop offset="1" stopColor="currentColor" stopOpacity=".24"/>
    </radialGradient></defs>
    <g strokeWidth="1.3" opacity=".65"><path d="M22 25h8m-4-4v8m91 74h7m-3.5-3.5v7M124 15h5m-2.5-2.5v5"/></g>
    <g fill="currentColor" stroke="none"><circle cx="41" cy="101" r="1"/><circle cx="133" cy="44" r="1.6"/><circle cx="22" cy="79" r="1.1"/></g>
    {subject==='Physics'?<g transform="translate(77 62) rotate(-18)">
      {[0,60,120].map((a,i)=><g key={a} transform={'rotate('+a+')'}>
        <ellipse rx="56" ry="19.6" strokeWidth="1.65" opacity=".95"/>
        <ellipse rx="53" ry="16.6" strokeWidth=".6" opacity=".26"/>
        <circle cx={i===1?-43:43} cy={i===2?12.55:-12.55} r="4.4" fill={'url(#'+id+')'}/>
      </g>)}
      <circle r="10.5" fill={'url(#'+id+')'} strokeWidth=".8"/>
    </g>:subject==='Chemistry'?<g transform="rotate(13 77 64)" strokeLinejoin="round">
      <path opacity=".09" fill="currentColor" d="M61 21h32v6h-5v26l30 41q5 10-8 10H44q-13 0-8-10l30-41V27h-5z"/>
      <path d="M65 26v27L36 93q-6 11 7 11h68q13 0 7-11L89 53V26" strokeWidth="2"/>
      <rect x="60" y="19" width="34" height="7" rx="3.5" strokeWidth="2"/>
      <path d="M43 94l14-20q10-4 22 0t19 0l14 20q3 5-4 5H47q-7 0-4-5Z" fill="currentColor" fillOpacity=".3"/>
      <path d="M70 30v24l-9 13M80 37h8m-8 8h8m-8 8h8M50 93h12m-8-6h8" strokeLinecap="round"/>
      <g fill="currentColor" fillOpacity=".25"><circle cx="72" cy="85" r="3.5"/><circle cx="92" cy="91" r="2.5"/><circle cx="84" cy="66" r="3"/><circle cx="69" cy="12" r="3"/><circle cx="87" cy="5" r="2"/><circle cx="78" cy="48" r="1.5"/></g>
    </g>:<g transform="translate(78 63) rotate(-31)">
      {Array.from({length:36},(_,i)=>{
        const a=i*Math.PI/18
        const pts=Array.from({length:49},(_,j)=>{
          const b=j*Math.PI/24
          const r=38+17*Math.cos(b)
          const x=r*Math.cos(a),y=.56*r*Math.sin(a)+14*Math.sin(b)
          return x.toFixed(2)+','+y.toFixed(2)
        })
        return <polyline key={i} points={pts.join(' ')} opacity={.52+.36*Math.sin(a)} strokeWidth="1.12"/>
      })}
      <ellipse rx="55" ry="32" opacity=".65" strokeWidth="1"/>
    </g>}
  </svg>
}
