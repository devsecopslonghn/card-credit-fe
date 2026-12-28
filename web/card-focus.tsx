import type { GlanceCard } from '../shared/glance';
import type { RewardProgress } from '../shared/tracking';
import './card-focus.css';
const vn=new Intl.NumberFormat('vi-VN');
const money=(n:number|null)=>n===null?'Chưa rõ':vn.format(n)+' ₫';
const date=(s:string)=>s.split('-').reverse().join('/');
const days=(from:string,to:string)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
function countdown(from:string,to:string){const n=days(from,to);return n===0?'Hôm nay':n>0?`Còn ${n} ngày`:`Qua ${-n} ngày`;}
const bucketNames:Record<string,string>={total:'Trần chung',all:'Trần chung',boost:'Ưu đãi chính',normal:'Nhóm thường',special:'Nhóm đặc biệt',recurring:'Định kỳ',premium:'Premium',freedom:'Freedom',supermarket:'Siêu thị',dining:'Ăn uống',travel:'Du lịch',marketplace:'TMĐT',electronics:'Điện máy'};
function RewardBar({progress:p}:{progress:RewardProgress|undefined}){
 const unit=(v:number)=>vn.format(v)+(p?.unit==='vnd'?' ₫':p?.unit==='u-point'?' U-Point':' điểm');
 if(!p||p.status==='unknown')return <div className="focus-reward"><span>Cashback / điểm</span><b>Chưa rõ</b></div>;
 if(p.status==='stale')return <div className="focus-reward"><span>Cashback / điểm</span><b>Chưa cập nhật kỳ</b><small>Lần trước {p.lastStatus==='full'?'đã full':'0'} · {date(p.asOf!)}</small></div>;
 if(p.status==='full'||p.status==='zero')return <div className="focus-reward">
  <span>Cashback / điểm</span><b className={p.status==='full'?'focus-full':''}>{p.status==='full'?'Đã full':'0 · chưa có thưởng'}</b>
  <div className="focus-track" role="progressbar" aria-label={p.status==='full'?'Đã full theo chủ thẻ':'0 theo chủ thẻ'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.status==='full'?100:0}><span style={{width:p.status==='full'?'100%':'0%'}}/></div>
  <small>Chủ thẻ báo {date(p.asOf!)}{p.cycleEnd?' · kỳ dự kiến đến '+date(p.cycleEnd):' · chưa rõ chốt kỳ'}</small>
 </div>;
 // Show individually capped buckets, not a summed cap (which could double-count).
 return <div className="focus-reward"><span>Cashback / điểm dự kiến</span><b>{p.buckets.every(b=>b.remaining===0)?'Dự kiến full':'Tiến độ trần'}</b>
  {p.buckets.map(b=><div key={b.name} className="focus-bucket"><small>{bucketNames[b.name]??b.name} · {unit(b.used)}/{unit(b.cap)} · còn {unit(b.remaining)}</small>
   <div className="focus-track" role="progressbar" aria-label={bucketNames[b.name]??b.name} aria-valuemin={0} aria-valuemax={b.cap} aria-valuenow={Math.min(b.cap,b.used)}><span style={{width:`${Math.min(100,100*b.used/b.cap)}%`}}/></div></div>)}
 </div>;
}
// A bank observation is historical evidence, not a standing assertion that
// a newer statement has been paid. Keep a previous positive visible.
const observed=(c:GlanceCard)=>!!c.dueDate&&!!c.dueAsOf&&c.dueAmount!==null;
const fresh=(c:GlanceCard,on:string)=>observed(c)&&(
 c.schedule?.lastStatement?c.dueAsOf!>=c.schedule.lastStatement:c.dueDate!>=on);
const unknownRewards=(cards:GlanceCard[])=>cards.filter(c=>!c.rewardProgress||['unknown','stale'].includes(c.rewardProgress.status)).length;
export function CardFocusSummary({cards,asOf}:{cards:GlanceCard[];asOf:string}){
 const reportedFull=cards.filter(c=>c.rewardProgress?.status==='full').length;
 const missing=cards.filter(c=>!fresh(c,asOf));
 const confirmed=cards.filter(c=>observed(c)&&c.dueAmount!>0).sort((a,b)=>a.dueDate!.localeCompare(b.dueDate!))[0];
 const estimated=missing.filter(c=>c.schedule?.estimatedDue).sort((a,b)=>a.schedule!.estimatedDue!.localeCompare(b.schedule!.estimatedDue!))[0];
 const next=confirmed??estimated;
 return <button type="button" className="focus-overview-summary" onClick={()=>document.getElementById('card-focus')?.scrollIntoView({behavior:'smooth'})}>
  <div><span>Cashback</span><b>{reportedFull}/{cards.length} đã full</b><small>Theo chủ thẻ{unknownRewards(cards)>0?' · '+unknownRewards(cards)+' chưa cập nhật':''}</small></div>
  <div><span>{confirmed?(fresh(confirmed,asOf)?'Hạn cần trả':'Hạn lần trước'):estimated?'Kiểm tra hạn dự kiến':'Hạn thanh toán'}</span><b>{next?date(confirmed?next.dueDate!:next.schedule!.estimatedDue!):missing.length?'Chưa rõ':'Đã đối chiếu'}</b><small>{next?next.name+' · '+countdown(asOf,confirmed?next.dueDate!:next.schedule!.estimatedDue!):missing.length+' thẻ cần đối chiếu'}</small></div>
 </button>;
}
export function CardFocusList({cards,asOf}:{cards:GlanceCard[];asOf:string}){
 const verified=(c:GlanceCard)=>fresh(c,asOf);
 const sortDate=(c:GlanceCard)=>observed(c)&&c.dueAmount!>0?c.dueDate!:c.schedule?.estimatedDue??'9999-12-31';
 const priority=(c:GlanceCard)=>observed(c)&&c.dueAmount!>0?0:verified(c)&&c.dueAmount===0?2:1;
 const sorted=[...cards].sort((a,b)=>priority(a)-priority(b)||sortDate(a).localeCompare(sortDate(b)));
 const full=cards.filter(c=>c.rewardProgress?.status==='full').length;
 return <>
 <div className="focus-summary"><span>{cards.filter(verified).length}/{cards.length} hạn đã đối chiếu</span><span>{full}/{cards.length} thẻ báo full{unknownRewards(cards)>0?' · '+unknownRewards(cards)+' chưa cập nhật':''}</span></div>
 <p className="focus-note">Hạn theo lịch chỉ là dự kiến. Tiến độ cashback không phải tiền đã nhận.</p>
 <div className="focus-list" data-testid="card-focus-list">{sorted.map((c,i)=>{
  const actual=observed(c),current=verified(c),schedule=c.schedule;
  const estimate=schedule?.estimatedDue??null;
  const urgent=actual&&c.dueAmount!>0&&days(asOf,c.dueDate!)<=3;
  return <article className="focus-card list-row" key={i}>
    <div className="focus-card-head"><b>{c.name}</b><div><b>{c.outstanding!==null&&c.outstanding<0?'Dư có '+money(-c.outstanding):money(c.outstanding)}</b><small>{c.debtBasis==='used-limit'?'Dư nợ tạm tính':c.outstanding===null?'Chưa rõ':'Dư nợ'}</small></div></div>
    <div className="focus-dates">
      <div><span>Sao kê</span><b>{schedule?.statementDay!==null&&schedule?.statementDay!==undefined?'Ngày '+schedule.statementDay:'Chưa rõ'}</b>{schedule?.nextStatement&&<small>Sắp chốt {date(schedule.nextStatement)}</small>}</div>
      <div><span>{actual?(current?'Hạn xác nhận':'Hạn lần trước'):'Hạn theo lịch'}</span><b className={urgent?'focus-urgent':''}>{actual?date(c.dueDate!):estimate?date(estimate):'Chưa rõ'}</b>
      {actual?<small className={urgent?'focus-urgent':''}>{c.dueAmount===0?'0đ tại lần kiểm tra':countdown(asOf,c.dueDate!)+' · '+money(c.dueAmount)}</small>:estimate?<small>{countdown(asOf,estimate)} · cần đối chiếu</small>:<small>Chờ sao kê</small>}</div>
    </div>
    {actual&&<small className="focus-note">Kiểm tra {date(c.dueAsOf!)} · {current?'còn phải trả':'lần trước còn phải trả'} {money(c.dueAmount)}{estimate&&estimate!==c.dueDate?' · Theo lịch '+date(estimate):''}{!current&&<strong className="focus-urgent"> · Cần đối chiếu kỳ mới</strong>}</small>}
    <RewardBar progress={c.rewardProgress}/>
  </article>})}</div>
 </>;
}
