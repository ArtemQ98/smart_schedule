import React, { useEffect, useMemo, useState } from 'react'
import { CalendarDays, BookOpen, Users, Settings, WandSparkles, Save, RotateCcw, AlertTriangle, CheckCircle2, GraduationCap, Clock3, Trash2, Plus, Download } from 'lucide-react'

const DAYS = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота']
const SHORT = ['Пн','Вт','Ср','Чт','Пт','Сб']
const PAIRS = [
  { n: 1, time: '08:30–10:10' },
  { n: 2, time: '10:20–12:00' },
  { n: 3, time: '12:20–14:00' },
  { n: 4, time: '14:10–15:50' },
  { n: 5, time: '16:00–17:40' },
]
const initialTeachers = [
  { id:'vor', name:'Воробина А.Р.', type:'Университет' },
  { id:'nik', name:'Никишина Е.Э.', type:'Штатный' },
  { id:'aty', name:'Атянин Д.А.', type:'Университет' },
  { id:'mil', name:'Миляева И.В.', type:'Штатный' },
  { id:'gil', name:'Гилёва П.Г.', type:'Штатный' },
  { id:'bog', name:'Богайцева С.С.', type:'Штатный' },
  { id:'syc', name:'Сычев Н.М.', type:'Штатный' },
]
const initialSubjects = [
  {id:'s1',name:'Внедрение и поддержка компьютерных систем',teacherId:'vor',hours:72,weekly:2},
  {id:'s2',name:'Иностранный язык в профессиональной деятельности',teacherId:'nik',hours:72,weekly:2},
  {id:'s3',name:'Инструментальные средства разработки программного обеспечения',teacherId:'aty',hours:108,weekly:3},
  {id:'s4',name:'Математическое моделирование',teacherId:'mil',hours:72,weekly:2},
  {id:'s5',name:'Обеспечение качества функционирования компьютерных систем',teacherId:'vor',hours:72,weekly:2},
  {id:'s6',name:'Поддержка и тестирование программных модулей',teacherId:'aty',hours:72,weekly:2},
  {id:'s7',name:'Правовое обеспечение профессиональной деятельности',teacherId:'gil',hours:36,weekly:1},
  {id:'s8',name:'Психология общения',teacherId:'bog',hours:36,weekly:1},
  {id:'s9',name:'Разработка мобильных приложений',teacherId:'aty',hours:72,weekly:2},
  {id:'s10',name:'Физическая культура',teacherId:'syc',hours:72,weekly:2},
]
const defaultAvailability = {
  vor: [0,1,2,3,4].flatMap(d => [0,1,2,3,4].map(p=>`${d}-${p}`)),
  aty: ['0-0','0-1','0-2','1-0','1-1','2-1','2-2','2-3','3-0','3-1','3-2','4-2','4-3'],
}
const key = (d,p)=>`${d}-${p}`
const read = (name, fallback) => {
  try { const v=localStorage.getItem('college-mvp-'+name); return v ? JSON.parse(v) : fallback } catch { return fallback }
}
const write = (name, value) => localStorage.setItem('college-mvp-'+name, JSON.stringify(value))

function generateSchedule(subjects, teachers, availability, allowSaturday, maxDaily, minDaily) {
  const activeDays = allowSaturday ? 6 : 5
  const lessons = subjects.flatMap(s => Array.from({length:Math.max(0,Number(s.weekly)||0)},(_,i)=>({id:`${s.id}-${i+1}`,subjectId:s.id,teacherId:s.teacherId})))
  if (!lessons.length) return { schedule:[], error:'В недельном плане нет занятий.' }
  const slots = []
  for (let d=0; d<activeDays; d++) for (let p=0; p<5; p++) slots.push({day:d,pair:p})
  const teacherById = Object.fromEntries(teachers.map(t=>[t.id,t]))
  const allowed = (lesson,slot) => {
    const t=teacherById[lesson.teacherId]
    return t && (t.type !== 'Университет' || (availability[t.id]||[]).includes(key(slot.day,slot.pair)))
  }
  for (const l of lessons) {
    if (!teacherById[l.teacherId]) return {schedule:[],error:'У одной из дисциплин не назначен преподаватель.'}
    if (!slots.some(s=>allowed(l,s))) return {schedule:[],error:`Нет доступных слотов для предмета «${subjects.find(s=>s.id===l.subjectId)?.name}». Проверьте доступность преподавателя.`}
  }
  // Randomized constrained-first backtracking. The objective rewards full weekdays,
  // compact teacher days and fewer gaps; no hard constraints are relaxed.
  let best=null, bestScore=Infinity, nodes=0
  const maxNodes=220000
  for (let attempt=0; attempt<12 && nodes<maxNodes; attempt++) {
    const placed=[], occupied=new Set(), teacherSlots=new Set(), subjectDay={}, dayCount=Array(6).fill(0), teacherDays={}
    const order=[...lessons].sort((a,b)=>{
      const count=x=>slots.filter(s=>allowed(x,s)).length
      return count(a)-count(b) || (teacherById[a.teacherId].type==='Университет'?-1:1)
    })
    const search=(idx)=>{
      nodes++
      if(nodes>maxNodes) return false
      if(idx===order.length) {
        if(dayCount.slice(0,5).some(x=>x<2)) return false
        if(allowSaturday && dayCount[5]===1) return false
        const score = dayCount.slice(0,5).reduce((sum,n)=>sum+(n===0?22:n===1?100:n===2?(minDaily===3?10:4):n===3?2:0),0)
          + dayCount[5]*80
          + Object.values(teacherDays).reduce((sum,ds)=>sum+ds.size*2,0)
          + Object.entries(teacherSlots).length*0.001
          + placed.reduce((sum,l)=>sum+(l.pair===4?0.8:0),0)
        if(score<bestScore){bestScore=score;best=placed.map(x=>({...x}))}
        return true
      }
      const l=order[idx], candidates=slots.filter(s=>{
        if(!allowed(l,s)||occupied.has(key(s.day,s.pair))||dayCount[s.day]>=maxDaily) return false
        if((subjectDay[`${l.subjectId}-${s.day}`]||0)>=2) return false
        if(teacherSlots.has(`${l.teacherId}-${s.day}-${s.pair}`)) return false
        return true
      })
      // Try to fill underfilled weekdays, while keeping consecutive teacher blocks.
      candidates.sort((a,b)=>{
        const score=s=>{
          const td=teacherDays[l.teacherId]||new Set()
          const sameDay=td.has(s.day)?0:3
          const subjectCount=subjectDay[`${l.subjectId}-${s.day}`]||0
          const target=s.day===4?3:4
          const fill=dayCount[s.day]===0?0:dayCount[s.day]<target?dayCount[s.day]:8+(dayCount[s.day]-target)*3
          const gap=placed.filter(x=>x.teacherId===l.teacherId&&x.day===s.day).reduce((v,x)=>v+Math.abs(x.pair-s.pair),0)
          return fill+sameDay+subjectCount*5+gap*0.25+(s.day===5?50:0)+Math.random()*1.5
        }
        return score(a)-score(b)
      })
      for(const s of candidates){
        const item={...l,day:s.day,pair:s.pair}
        placed.push(item); occupied.add(key(s.day,s.pair)); teacherSlots.add(`${l.teacherId}-${s.day}-${s.pair}`)
        const sd=`${l.subjectId}-${s.day}`; subjectDay[sd]=(subjectDay[sd]||0)+1
        dayCount[s.day]++; if(!teacherDays[l.teacherId])teacherDays[l.teacherId]=new Set(); teacherDays[l.teacherId].add(s.day)
        search(idx+1)
        if(best && best.length===lessons.length && bestScore===0) return true
        placed.pop(); occupied.delete(key(s.day,s.pair)); teacherSlots.delete(`${l.teacherId}-${s.day}-${s.pair}`)
        subjectDay[sd]--; dayCount[s.day]--
        if(!placed.some(x=>x.teacherId===l.teacherId&&x.day===s.day)) teacherDays[l.teacherId].delete(s.day)
        if(nodes>maxNodes) return false
      }
      return false
    }
    search(0)
    if(best && bestScore<=2) break
  }
  if(!best) return {schedule:[],error:`Не удалось составить расписание со всеми заданными ограничениями. Проверено ${nodes.toLocaleString('ru-RU')} вариантов. Попробуйте расширить доступность преподавателей, уменьшить недельную нагрузку или разрешить субботу.`}
  return {schedule:best,error:null,score:bestScore,nodes}
}

export default function App(){
  const [tab,setTab]=useState('Расписание')
  const [teachers,setTeachers]=useState(()=>read('teachers',initialTeachers))
  const [subjects,setSubjects]=useState(()=>read('subjects',initialSubjects))
  const [availability,setAvailability]=useState(()=>read('availability',defaultAvailability))
  const [allowSaturday,setAllowSaturday]=useState(()=>read('saturday',false))
  const [maxDaily,setMaxDaily]=useState(()=>read('maxDaily',4))
  const [minDaily,setMinDaily]=useState(()=>read('minDaily',3))
  const [week,setWeek]=useState(()=>read('week','2026-12-21'))
  const [schedule,setSchedule]=useState(()=>read('schedule',[]))
  const [message,setMessage]=useState('')
  const [generatedAt,setGeneratedAt]=useState(()=>read('generatedAt',''))
  const [selectedTeacher,setSelectedTeacher]=useState('vor')
  const [editing,setEditing]=useState(null)
  useEffect(()=>{write('teachers',teachers)},[teachers])
  useEffect(()=>{write('subjects',subjects)},[subjects])
  useEffect(()=>{write('availability',availability)},[availability])
  useEffect(()=>{write('saturday',allowSaturday)},[allowSaturday])
  useEffect(()=>{write('maxDaily',maxDaily)},[maxDaily])
  useEffect(()=>{write('minDaily',minDaily)},[minDaily])
  useEffect(()=>{write('week',week)},[week])
  useEffect(()=>{write('schedule',schedule)},[schedule])
  useEffect(()=>{write('generatedAt',generatedAt)},[generatedAt])
  const total=subjects.reduce((s,x)=>s+Number(x.weekly||0),0)
  const teacherMap=useMemo(()=>Object.fromEntries(teachers.map(t=>[t.id,t])),[teachers])
  const subjectMap=useMemo(()=>Object.fromEntries(subjects.map(s=>[s.id,s])),[subjects])
  const runGenerate=()=>{
    const result=generateSchedule(subjects,teachers,availability,allowSaturday,maxDaily,minDaily)
    if(result.error){setMessage(result.error);return}
    setSchedule(result.schedule);setGeneratedAt(new Date().toLocaleString('ru-RU'));setMessage(`Расписание создано: ${result.schedule.length} занятий. Поиск проверил ${result.nodes.toLocaleString('ru-RU')} состояний.`)
  }
  const moveLesson=(lessonId,day,pair)=>{
    const d=Number(day),p=Number(pair)
    const item=schedule.find(x=>x.id===lessonId)
    if(!item)return
    const conflict=schedule.some(x=>x.id!==lessonId&&x.day===d&&x.pair===p)
    const sameTeacher=schedule.some(x=>x.id!==lessonId&&x.teacherId===item.teacherId&&x.day===d&&x.pair===p)
    const subjectDay=schedule.filter(x=>x.id!==lessonId&&x.subjectId===item.subjectId&&x.day===d).length
    const teacher=teacherMap[item.teacherId]
    if(conflict||sameTeacher||subjectDay>=2||(!allowSaturday&&d===5)||(teacher?.type==='Университет'&&!(availability[teacher.id]||[]).includes(key(d,p)))){
      setMessage('Перемещение невозможно: занято время, недоступен преподаватель или превышен лимит предмета.');return
    }
    const dayTotal=schedule.filter(x=>x.day===d&&x.id!==lessonId).length
    if(dayTotal>=maxDaily){setMessage('В этот день уже достигнут лимит пар.');return}
    setSchedule(old=>old.map(x=>x.id===lessonId?{...x,day:d,pair:p}:x));setMessage('Занятие перемещено. Проверьте заполненность дней.')
  }
  const exportCsv=()=>{
    const rows=[['Дата недели',week],['День','Пара','Время','Дисциплина','Преподаватель']]
    schedule.slice().sort((a,b)=>a.day-b.day||a.pair-b.pair).forEach(x=>rows.push([DAYS[x.day],x.pair+1,PAIRS[x.pair].time,subjectMap[x.subjectId]?.name||'',teacherMap[x.teacherId]?.name||'']))
    const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\\n')
    const blob=new Blob(['\\ufeff'+csv],{type:'text/csv;charset=utf-8'})
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='raspisanie-'+week+'.csv';a.click();URL.revokeObjectURL(url)
  }
  const dayCounts=Array.from({length:allowSaturday?6:5},(_,d)=>schedule.filter(x=>x.day===d).length)
  const university=teachers.filter(t=>t.type==='Университет')
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><GraduationCap size={23}/></div><div><b>Учебная часть</b><small>Планирование расписания</small></div></div>
      <nav>{[['Расписание',CalendarDays],['Учебный план',BookOpen],['Преподаватели',Users],['Настройки',Settings]].map(([label,Icon])=><button key={label} className={tab===label?'nav-item active':'nav-item'} onClick={()=>setTab(label)}><Icon size={18}/>{label}</button>)}</nav>
      <div className="sidebar-note"><b>Первая версия MVP</b><p>Данные хранятся локально в браузере. Это демонстрационная версия без сервера и учётных записей.</p></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="eyebrow">КОЛЛЕДЖ · УПРАВЛЕНИЕ РАСПИСАНИЕМ</div><h1>{tab}</h1></div><div className="top-actions"><span className="status-dot"/>Локальный режим</div></header>
      {tab==='Расписание'&&<section>
        <div className="toolbar"><div><label>Неделя расписания</label><input type="date" value={week} onChange={e=>setWeek(e.target.value)}/></div><div className="toolbar-spacer"/><button className="btn secondary" onClick={exportCsv} disabled={!schedule.length}><Download size={16}/>Экспорт CSV</button><button className="btn primary" onClick={runGenerate}><WandSparkles size={17}/>Составить расписание</button></div>
        <div className="stats"><div className="stat-card"><span>Недельная нагрузка</span><strong>{total} <small>пар</small></strong><em>по учебному плану</em></div><div className="stat-card"><span>Распределено</span><strong>{schedule.length} <small>пар</small></strong><em>{schedule.length===total&&total>0?'Вся нагрузка размещена':'Ожидает генерации'}</em></div><div className="stat-card"><span>Дней с целевой нагрузкой</span><strong>{dayCounts.filter(x=>x>=3&&x<=4).length} <small>/ {allowSaturday?6:5}</small></strong><em>целевое заполнение</em></div><div className="stat-card"><span>Последняя генерация</span><strong className="date-stat">{generatedAt?generatedAt.split(',')[0]:'—'}</strong><em>{generatedAt||'Ещё не запускалась'}</em></div></div>
        {message&&<div className={message.startsWith('Расписание создано')||message.startsWith('Занятие перемещено')?'notice success':'notice warning'}><AlertTriangle size={17}/><span>{message}</span><button onClick={()=>setMessage('')}>×</button></div>}
        <div className="section-heading"><div><h2>Недельная сетка</h2><p>Одна группа · 5 рабочих дней · Пн–Чт: цель 4 пары · Пт: цель 3 пары · максимум {maxDaily} пары в день</p></div><span className="legend"><i/>Занятие назначено</span></div>
        <div className="schedule-wrap"><table className="schedule-table"><thead><tr><th className="time-col">Пара / время</th>{DAYS.slice(0,allowSaturday?6:5).map(d=><th key={d}>{d}</th>)}</tr></thead><tbody>{PAIRS.map((pair,p)=><tr key={p}><th className="pair-cell"><b>{pair.n} пара</b><small>{pair.time}</small></th>{DAYS.slice(0,allowSaturday?6:5).map((d,day)=>{const item=schedule.find(x=>x.day===day&&x.pair===p);const subj=item&&subjectMap[item.subjectId];const teacher=item&&teacherMap[item.teacherId];return <td key={d} className={item?'filled':''}>{item?<div className="lesson"><b>{subj?.name}</b><span>{teacher?.name}</span><button className="edit-link" onClick={()=>setEditing(item.id)}>Изменить время</button>{editing===item.id&&<div className="move-box"><select id={'day-'+item.id} defaultValue={item.day}>{DAYS.slice(0,allowSaturday?6:5).map((x,i)=><option value={i} key={x}>{x}</option>)}</select><select id={'pair-'+item.id} defaultValue={item.pair}>{PAIRS.map((x,i)=><option value={i} key={i}>{x.n} пара</option>)}</select><button onClick={()=>{const d=document.getElementById('day-'+item.id).value,p=document.getElementById('pair-'+item.id).value;moveLesson(item.id,d,p);setEditing(null)}}>Сохранить</button><button className="cancel" onClick={()=>setEditing(null)}>Отмена</button></div>}</div>:<span className="empty-slot">—</span>}</td>})}</tr>)}</tbody><tfoot><tr><th>Пар за день</th>{dayCounts.map((n,i)=><td key={i}><b className={n<minDaily&&n>0?'warn-number':''}>{n}</b><small> / {maxDaily}</small></td>)}</tr></tfoot></table></div>
        <div className="hint-row"><span><CheckCircle2 size={16}/> Пересечения преподавателей и группы запрещены</span><span><Clock3 size={16}/> Пятница целится в 3 пары для удобства иногородних студентов</span></div>
      </section>}
      {tab==='Учебный план'&&<section>
        <div className="section-heading"><div><h2>Первоначальная настройка учебного плана</h2><p>Здесь задаются справочники, семестровые часы и недельная нагрузка. Настройка выполняется один раз и корректируется при изменениях.</p></div></div>
        <div className="setup-summary"><div><b>{subjects.length}</b><span>дисциплин</span></div><div><b>{teachers.length}</b><span>преподавателей</span></div><div><b>{subjects.reduce((n,x)=>n+Number(x.hours||0),0)}</b><span>часов в плане</span></div><div><b>{total}</b><span>пар на выбранную неделю</span></div></div>
        <div className="crud-heading"><div><h3>Дисциплины</h3><p>У каждой дисциплины один ответственный преподаватель. 1 пара = 2 академических часа.</p></div><button className="btn primary" onClick={()=>setSubjects(old=>[...old,{id:'s'+Date.now(),name:'Новая дисциплина',teacherId:teachers[0]?.id||'',hours:0,weekly:0}])}><Plus size={16}/>Добавить предмет</button></div>
        <div className="table-card"><table className="data-table"><thead><tr><th>Название дисциплины</th><th>Преподаватель</th><th>Часы за семестр</th><th>Пар на выбранной неделе</th><th></th></tr></thead><tbody>{subjects.map(s=><tr key={s.id}>
          <td><input className="wide-input" value={s.name} onChange={e=>setSubjects(old=>old.map(x=>x.id===s.id?{...x,name:e.target.value}:x))}/></td>
          <td><select className="teacher-select" value={s.teacherId} onChange={e=>setSubjects(old=>old.map(x=>x.id===s.id?{...x,teacherId:e.target.value}:x))}>{teachers.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></td>
          <td><input className="small-number" type="number" min="0" value={s.hours} onChange={e=>setSubjects(old=>old.map(x=>x.id===s.id?{...x,hours:Math.max(0,Number(e.target.value))}:x))}/></td>
          <td><input className="small-number" type="number" min="0" max="30" value={s.weekly} onChange={e=>setSubjects(old=>old.map(x=>x.id===s.id?{...x,weekly:Math.max(0,Number(e.target.value))}:x))}/></td>
          <td><button className="icon-btn danger" title="Удалить предмет" onClick={()=>{if(confirm('Удалить дисциплину из учебного плана?'))setSubjects(old=>old.filter(x=>x.id!==s.id))}}><Trash2 size={16}/></button></td>
        </tr>)}</tbody></table></div>
        <div className="inline-total">Всего часов: <b>{subjects.reduce((n,x)=>n+Number(x.hours||0),0)}</b> · На выбранную неделю: <b>{total} пар ({total*2} академических часов)</b></div>
        <div className="info-box"><BookOpen size={18}/><div><b>Как работает недельная нагрузка</b><p>Расписание создаётся заново для каждой выбранной недели. В поле «Пар на выбранной неделе» указывается, сколько занятий конкретного предмета должно попасть именно в эту неделю. Семестровые часы хранятся отдельно как учебный план и не распределяются автоматически по неделям в этой версии.</p></div></div>
      </section>}
      {tab==='Преподаватели'&&<section>
        <div className="section-heading"><div><h2>Справочник преподавателей</h2><p>Добавляйте, редактируйте и удаляйте преподавателей. Тип влияет на правила доступности.</p></div><button className="btn primary" onClick={()=>setTeachers(old=>[...old,{id:'t'+Date.now(),name:'Новый преподаватель',type:'Штатный'}])}><Plus size={16}/>Добавить преподавателя</button></div>
        <div className="table-card"><table className="data-table"><thead><tr><th>ФИО</th><th>Категория</th><th>Назначено дисциплин</th><th></th></tr></thead><tbody>{teachers.map(t=><tr key={t.id}><td><input className="wide-input" value={t.name} onChange={e=>setTeachers(old=>old.map(x=>x.id===t.id?{...x,name:e.target.value}:x))}/></td><td><select className="teacher-select" value={t.type} onChange={e=>setTeachers(old=>old.map(x=>x.id===t.id?{...x,type:e.target.value}:x))}><option>Штатный</option><option>Университет</option></select></td><td>{subjects.filter(x=>x.teacherId===t.id).length}</td><td><button className="icon-btn danger" title="Удалить преподавателя" onClick={()=>{if(subjects.some(x=>x.teacherId===t.id)){alert('Нельзя удалить: преподаватель назначен на дисциплины. Сначала переназначьте предметы.');return}if(confirm('Удалить преподавателя?'))setTeachers(old=>old.filter(x=>x.id!==t.id))}}><Trash2 size={16}/></button></td></tr>)}</tbody></table></div>
        <div className="section-heading"><div><h2>Доступность на выбранную неделю</h2><p>Университетские преподаватели отмечают конкретные пары в каждый день. Штатные доступны Пн–Пт.</p></div></div><div className="availability-list">{university.map(t=><div className="availability-card" key={t.id}><div className="teacher-head"><div><b>{t.name}</b><span className="pill blue">Университет</span></div><small>{(availability[t.id]||[]).length} доступных слотов</small></div><div className="availability-grid"><div className="availability-row header"><span>День</span>{PAIRS.map(p=><span key={p.n}>{p.n}</span>)}</div>{DAYS.slice(0,allowSaturday?6:5).map((d,di)=><div className="availability-row" key={d}><b>{d}</b>{PAIRS.map((p,pi)=><label className="slot-check" key={pi}><input type="checkbox" checked={(availability[t.id]||[]).includes(key(di,pi))} onChange={e=>setAvailability(old=>({...old,[t.id]:e.target.checked?[...(old[t.id]||[]),key(di,pi)]: (old[t.id]||[]).filter(x=>x!==key(di,pi))}))}/><span/></label>)}</div>)}</div></div>)}</div><div className="info-box"><CheckCircle2 size={18}/><div><b>Штатные преподаватели</b><p>Никишина, Миляева, Гилёва, Богайцева и Сычев считаются доступными в любой из пяти рабочих дней. Их занятость ограничивается пересечениями и общими лимитами расписания.</p></div></div></section>}
      {tab==='Настройки'&&<section><div className="section-heading"><div><h2>Правила расписания</h2><p>Настройки применяются к следующему запуску генератора.</p></div></div><div className="settings-grid"><div className="setting-card"><label>Максимум занятий в день</label><select value={maxDaily} onChange={e=>setMaxDaily(Number(e.target.value))}><option value="4">4 пары</option><option value="3">3 пары</option></select><p>Из пяти временных слотов алгоритм использует не более заданного количества.</p></div><div className="setting-card"><label>Желательный минимум</label><select value={minDaily} onChange={e=>setMinDaily(Number(e.target.value))}><option value="3">3 пары</option><option value="2">2 пары</option></select><p>Дни с меньшей нагрузкой считаются критичными. При текущей версии генератор старается не оставлять такие дни.</p></div><div className="setting-card wide"><label className="switch-label"><input type="checkbox" checked={allowSaturday} onChange={e=>setAllowSaturday(e.target.checked)}/> Разрешить субботу на эту неделю</label><p>Суббота добавляется как дополнительный день, только если учебная часть включила эту настройку.</p></div></div><div className="info-box"><AlertTriangle size={18}/><div><b>Ограничения, которые всегда действуют</b><p>Не более двух пар одного предмета в день; один преподаватель не может вести две пары одновременно; в одной группе одновременно проводится только одно занятие. Пара длится 100 минут.</p></div></div><button className="btn secondary" onClick={()=>{if(confirm('Сбросить все локальные данные к исходному примеру?')){localStorage.clear();location.reload()}}}><RotateCcw size={16}/>Сбросить демо-данные</button></section>}
      <footer>Учебная часть · MVP 1.0 <span>Сохранение в браузере автоматически</span></footer>
    </main>
  </div>
}
