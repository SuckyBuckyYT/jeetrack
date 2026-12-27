import physics from './physics'
import chemistry from './chemistry'
import maths from './maths'

export const subjects = ['Physics','Chemistry','Maths'] as const
export type Subject = typeof subjects[number]
export type Grade = 11|12
export type Chapter = {id:string; name:string; subject:Subject; grade:Grade; topics:string[]; branch?:string; custom?:boolean}
export type Progress = {
  done:Record<string,boolean>
  custom:Chapter[]
  extras:Record<string,string[]>
  grades:Record<string,Grade>
  pins:string[]
  recent:string[]
}
export const empty=():Progress=>({done:{},custom:[],extras:{},grades:{},pins:[],recent:[]})
export const base:Chapter[]=[physics,chemistry,maths].flatMap((lines,index)=>{
  const subject=subjects[index]
  return lines.trim().split('\n').map(line=>{
    const [id,grade,branch,name,...topics]=line.trim().split('|')
    return {id,grade:Number(grade) as Grade,branch,subject,name,topics}
  })
})
export function chapters(p:Progress):Chapter[]{
  return base.concat(p.custom).map(c=>({...c,grade:p.grades[c.id]||c.grade,topics:c.topics.concat(p.extras[c.id]||[])}))
}
export const key=(c:Chapter,i:number)=>c.id+'-'+i
export function stats(list:Chapter[],p:Progress){
  let complete=0, total=0, done=0
  for(const c of list){
    let n=0
    for(let i=0;i<c.topics.length;i++) if (p.done[key(c,i)]) n++
    if(n===c.topics.length)complete++
    total+=c.topics.length
    done+=n
  }
  const raw=total?done/total*100:0
  const percent=raw===0||raw===100?raw:Math.min(99.9,Math.max(.1,Math.round(raw*10)/10))
  return {complete,count:list.length,total,done,percent}
}
