import {stats, type Chapter, type Progress} from './syllabus'

export const filters=['All chapters','Completed','Uncompleted','In progress','Not started','Recent'] as const
export const generalSorts=['Syllabus order','Recently updated','Name (A–Z)'] as const
export const sorts=['Completed first','Uncompleted first','Most progress','Least progress',...generalSorts] as const
export type Sort=typeof sorts[number]
export type Status=typeof filters[number]

export function chapterList(list:Chapter[],p:Progress,status:Status,order:Sort){
  const recent=new Map(p.recent.map((id,i)=>[id,i]))
  const rows=list.map(c=>({c,s:stats([c],p)})).filter(({c,s})=>{
    switch(status){
      case 'Completed':return s.complete===1
      case 'Uncompleted':return s.complete===0
      case 'In progress':return s.done>0&&!s.complete
      case 'Not started':return s.done===0
      case 'Recent':return recent.has(c.id)
      default:return true
    }
  })
  return rows.sort(({c:a,s:x},{c:b,s:y})=>{
    const syllabus=a.grade-b.grade||Number(!!b.custom)-Number(!!a.custom)
    // Compare the fractions before rounding so close percentages stay in order.
    const progress=x.done*y.total-y.done*x.total
    switch(order){
      case 'Completed first':return y.complete-x.complete||syllabus
      case 'Uncompleted first':return x.complete-y.complete||syllabus
      case 'Most progress':return -progress||syllabus
      case 'Least progress':return progress||syllabus
      case 'Name (A–Z)':return a.name.localeCompare(b.name,'en',{sensitivity:'base',numeric:true})||syllabus
      case 'Recently updated':return (recent.get(a.id)??Infinity)-(recent.get(b.id)??Infinity)||syllabus
      default:return syllabus
    }
  })
}

export function groupChapters(rows:ReturnType<typeof chapterList>,order:Sort,grouped:boolean){
  if(grouped&&(order==='Completed first'||order==='Uncompleted first')){
    const groups=[
      {title:'Completed',rows:rows.filter(row=>row.s.complete)},
      {title:'Uncompleted',rows:rows.filter(row=>!row.s.complete)}
    ].filter(group=>group.rows.length)
    if(groups.length===2)return order==='Completed first'?groups:groups.reverse()
  }
  return [{title:'',rows}]
}
