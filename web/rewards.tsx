import { useState, type FormEvent } from 'react';
import { todayVN, type Ledger } from '../shared/domain';
import { rewardPolicies, suggestedPolicy, projectRewardCycle, validateRewardCycle, validateRewardFact,
  type PolicyId,type RewardCycle,type RewardFact,type Category,type Tier,type RewardUnit } from '../shared/rewards';
import './rewards.css';
const names:Record<Category,string>={travel:'Du lịch',airline:'Hàng không',hotel:'Khách sạn',agency:'Đại lý du lịch',land:'Di chuyển',
  supermarket:'Siêu thị',fashion:'Thời trang',shopping:'Mua sắm',marketplace:'Sàn TMĐT',electronics:'Điện máy',
  education:'Giáo dục',books:'Nhà sách',hospital:'Bệnh viện',insurance:'Bảo hiểm',dining:'Ẩm thực',entertainment:'Giải trí',
  subscription:'Dịch vụ định kỳ',online:'Trực tuyến',convenience:'Cửa hàng tiện lợi',professional:'Dịch vụ chuyên nghiệp',
  cinema:'Rạp phim',special:'Giao dịch đặc biệt',other:'Khác (đủ điều kiện)'};
const tierNames:Record<Tier,string>={starter:'Starter',plus:'Plus',pro:'Pro',elite:'Elite',base:'Cơ bản',salary20:'LƯƠNG+ 20–<40 triệu',salary40:'LƯƠNG+ ≥40 triệu',payroll:'HSBC lương đủ điều kiện',freedom:'Freedom',premium1:'Premium Tier 1',premium2:'Premium Tier 2',premium3:'Premium Tier 3'};
const bucketNames:Record<string,string>={all:'Trần chung',boost:'Nhóm hoàn cao',normal:'Điểm thông thường',base:'Điểm/hoàn cơ bản',special:'Điểm đặc biệt',recurring:'Điểm định kỳ',entertainment:'Giải trí',premium:'Nhóm Premium',total:'Trần tổng'};
const num=(x:FormDataEntryValue|null)=>x===null||String(x).trim()===''?null:/^(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)$/.test(String(x).trim())?Number(String(x).replaceAll('.','')):NaN;
const str=(x:FormDataEntryValue|null)=>String(x??'').trim()||null;
const fmt=(v:number|null,unit:RewardUnit='vnd')=>v===null?'Chưa rõ':new Intl.NumberFormat('vi-VN',{maximumFractionDigits:0}).format(v)+(unit==='vnd'?' ₫':unit==='points'?' điểm':' U-Point');
const dateVN=(v:string)=>v.split('-').reverse().join('/');
const today=()=>todayVN();
const prevDay=(v:string)=>new Date(Date.parse(v)-86400000).toISOString().slice(0,10);
function calendar(date:string){const start=date.slice(0,7)+'-01', next=new Date(start);next.setUTCMonth(next.getUTCMonth()+1);return {start,end:prevDay(next.toISOString().slice(0,10))};}
function emptyCycle(cardId:string,policyId:PolicyId,date:string):RewardCycle {
  const bounds=rewardPolicies[policyId].cycle==='calendar'?calendar(date):{start:'',end:''};
  return {cardId,policyId,...bounds,tier:null,selected:[],through:null,qualifyingSpend:null,buckets:null,confirmedEarned:null,availablePoints:null};
}
function evidence(form:FormData,entryId:string):RewardFact {
  return {entryId,postedOn:str(form.get('postedOn')),mcc:str(form.get('mcc')),category:str(form.get('category')) as Category|null,
    eligibility:String(form.get('eligibility')) as RewardFact['eligibility'],qualifiesSpend:String(form.get('qualifiesSpend')) as RewardFact['qualifiesSpend'],
    channel:String(form.get('channel')) as RewardFact['channel'],selected:str(form.get('selectedDay')) as Category|null,
    dayOrder:num(form.get('dayOrder'))};
}
function EvidenceFields({policyId,previous,preview=false}:{policyId:PolicyId;previous?:RewardFact;preview?:boolean}){
  const p=rewardPolicies[policyId];
  return <>
    <div className="fields"><label>Ngày kết toán {preview?'dự kiến':''}<input name="postedOn" type="date" defaultValue={previous?.postedOn??(preview?today():'')} max={preview?undefined:today()} /></label>
      <label>MCC (4 chữ số)<input name="mcc" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={previous?.mcc??''} placeholder="Ví dụ 4511"/></label></div>
    <label>Danh mục theo ngân hàng<select name="category" defaultValue={previous?.category??''}><option value="">Chưa rõ</option>{p.categories.map(x=><option key={x} value={x}>{names[x]}</option>)}</select></label>
    <div className="fields"><label>Điều kiện thưởng<select name="eligibility" defaultValue={previous?.eligibility??'unknown'}><option value="unknown">Chưa xác minh</option><option value="confirmed">{preview?'Giả định giao dịch hợp lệ':'Đã xác nhận đủ điều kiện'}</option><option value="excluded">Không hợp lệ</option></select></label>
      <label>Tính vào ngưỡng chi tiêu?<select name="qualifiesSpend" defaultValue={previous?.qualifiesSpend??'unknown'}><option value="unknown">Chưa rõ</option><option value="yes">Có</option><option value="no">Không</option></select></label></div>
    <label>Kênh giao dịch<select name="channel" defaultValue={previous?.channel??'unknown'}><option value="unknown">Chưa rõ / không cần</option><option value="domestic">Trong nước</option><option value="foreign-pos">POS nước ngoài</option><option value="foreign-online">Online nước ngoài</option></select></label>
    {!!p.selectable.length&&<label>Nhóm đã chọn trong ngày/khi giao dịch (Spark/Max)<select name="selectedDay" defaultValue={previous?.selected??''}><option value="">Chưa rõ / theo kỳ</option>{p.selectable.map(x=><option key={x} value={x}>{names[x]}</option>)}</select></label>}
    {p.id==='cake-premium-2026-12'&&<label>Thứ tự giao dịch hợp lệ trong ngày (Cake)<input name="dayOrder" type="number" min="1" max="10000" defaultValue={previous?.dayOrder??''} placeholder="Chưa rõ"/></label>}
    <p className="muted">Không tự đoán MCC theo tên cửa hàng. Với mua hộ/hoa hồng, chỉ chọn đã xác nhận khi có căn cứ ngân hàng chấp nhận.</p>
  </>;
}
export function RewardsPanel({ledger,busy,save}:{ledger:Ledger;busy:boolean;save:(ledger:Ledger,message:string)=>Promise<boolean>}){
  const [cardId,setCardId]=useState(ledger.cards[0]?.id??'');
  const [viewDate,setViewDate]=useState(today);
  const card=ledger.cards.find(c=>c.id===cardId);
  const saved=ledger.rewards?.cycles.find(c=>c.cardId===cardId&&c.start<=viewDate&&c.end>=viewDate);
  const [selectedPolicy,setSelectedPolicy]=useState<PolicyId|null>(null);
  const policyId=selectedPolicy??saved?.policyId??suggestedPolicy(card?.name??'')??'sacom-amex-2026-12';
  const policy=rewardPolicies[policyId];
  const cycle=saved?.policyId===policyId?saved:emptyCycle(cardId,policyId,viewDate);
  const activeCycle=saved?.policyId===policyId?saved:null;
  const projection=activeCycle?projectRewardCycle(ledger,activeCycle):null;
  const [error,setError]=useState('');
  const [entryId,setEntryId]=useState('');
  const [preview,setPreview]=useState<ReturnType<typeof projectRewardCycle>|null>(null);
  const [tier,setTier]=useState<Tier|null>(null);
  const actualTier=tier??cycle.tier;
  const purchases=ledger.entries.filter(e=>e.cardId===cardId&&['personal','self_purchase','for_other'].includes(e.kind)).slice().reverse();
  const previous=ledger.rewards?.facts.find(f=>f.entryId===entryId);
  function reset(){setSelectedPolicy(null);setTier(null);setEntryId('');setPreview(null);setError('');}
  function fail(e:unknown){setError(e instanceof Error?e.message:'Không thể lưu dữ liệu quyền lợi');}
  async function saveCycle(event:FormEvent<HTMLFormElement>){
    event.preventDefault(); setError('');setPreview(null);
    const f=new FormData(event.currentTarget);
    const selected=Array.from(f.getAll('selected')).map(String).filter(Boolean) as Category[];
    const baseline=f.has('confirmedBuckets');
    try {
      const updated=validateRewardCycle({cardId,policyId,start:str(f.get('start')),end:str(f.get('end')),tier:str(f.get('tier')),selected,
        through:str(f.get('through')),qualifyingSpend:num(f.get('qualifyingSpend')),
        buckets:baseline?Object.fromEntries(policy.buckets.map(k=>[k,num(f.get('bucket-'+k))??0])):null,
        confirmedEarned:num(f.get('confirmedEarned')),availablePoints:num(f.get('availablePoints'))},new Set(ledger.cards.map(c=>c.id)),today());
      const old=ledger.rewards??{cycles:[],facts:[]};
      const next={...old,cycles:[...old.cycles.filter(x=>!(x.cardId===cardId&&x.start===updated.start)),updated]};
      if(await save({...ledger,rewards:next},'Đã lưu kỳ cashback')) {setTier(null);setViewDate(updated.start<=today()&&updated.end>=today()?today():updated.start);}
    }catch(e){fail(e);}
  }
  async function saveFact(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError('');
    try{
      const fact=validateRewardFact(evidence(new FormData(event.currentTarget),entryId),new Map(ledger.entries.map(e=>[e.id,e])),today());
      const old=ledger.rewards??{cycles:[],facts:[]};
      if(await save({...ledger,rewards:{...old,facts:[...old.facts.filter(x=>x.entryId!==entryId),fact]}},'Đã lưu dữ liệu cashback giao dịch'))setPreview(null);
    }catch(e){fail(e);}
  }
  function calculate(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError('');setPreview(null);
    if(!activeCycle){setError('Cần tạo kỳ trước khi dự tính. Có thể để mốc chưa rõ; không tự giả định cap còn nguyên.');return;}
    const f=new FormData(event.currentTarget), amount=num(f.get('previewAmount'));
    const fact=evidence(f,'preview');
    if(amount===null||!Number.isSafeInteger(amount)||amount<=0||amount>1e12||!fact.postedOn||fact.postedOn<activeCycle.start||fact.postedOn>activeCycle.end||activeCycle.through!==null&&fact.postedOn<=activeCycle.through||fact.mcc!==null&&!/^\d{4}$/.test(fact.mcc)){
      setError('Nhập số tiền, MCC hợp lệ và ngày dự kiến sau mốc đối chiếu, trong kỳ.');return;
    }
    setPreview(projectRewardCycle(ledger,activeCycle,{amount,fact}));
  }
  if(!card)return <section className="panel">Thêm thẻ trước khi theo dõi cashback.</section>;
  return <div className="rewards">
    <section className="reward-hero"><div className="eyebrow">QUYỀN LỢI THẺ · KHÔNG PHẢI SỐ DƯ</div><h2>Cashback &amp; điểm thưởng</h2><p>Theo dõi thực nhận riêng với dự tính. Chỉ khoản thực ghi có mới thay đổi tiền tự do.</p></section>
    <section className="panel reward-cards">
      <h2>Chọn thẻ</h2>
      <div className="fields"><label>Thẻ<select value={cardId} onChange={e=>{setCardId(e.target.value);reset();}}>{ledger.cards.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Ngày trong kỳ<input type="date" value={viewDate} max={today()} onChange={e=>{setViewDate(e.target.value||today());reset();}} /></label></div>
      <div className="reward-status-list">{ledger.cards.map(c=>{
        const active=ledger.rewards?.cycles.find(x=>x.cardId===c.id&&x.start<=viewDate&&x.end>=viewDate);
        return <button type="button" className={c.id===cardId?'reward-picked':''} key={c.id} onClick={()=>{setCardId(c.id);reset();}}><span>{c.name}</span><small>{active?'Có kỳ theo dõi':'Chưa thiết lập'}</small></button>;
      })}</div>
    </section>
    <section className="panel">
      <div className="section-title"><h2>{card.name}</h2><span className="reward-badge">{saved?'Kỳ đã thiết lập':'Chưa có kỳ'}</span></div>
      <label>Phiên bản chính sách<select value={policyId} onChange={e=>{setSelectedPolicy(e.target.value as PolicyId);setTier(null);setPreview(null);}}>{Object.values(rewardPolicies).map(p=><option key={p.id} value={p.id}>{p.name} · {p.version}</option>)}</select></label>
      <p className="reward-terms">{policy.terms}</p><p className="muted">{policy.payout} {policy.fee}</p>
      {policy.validTo&&<p className="error">Hiệu lực đến {dateVN(policy.validTo)}. Giao dịch sau đó chưa thể tính theo bản này.</p>}
      <a href={policy.source} target="_blank" rel="noreferrer noopener">Điều khoản ngân hàng · {dateVN(policy.version)} ↗</a>
      {projection&&saved&&<div className="reward-stats">
        <div><small>Dự kiến cả kỳ</small><b data-testid="reward-estimate">{fmt(projection.estimatedEarned,projection.unit)}</b></div>
        <div><small>Đã xác nhận tích lũy</small><b>{fmt(projection.confirmedEarned,projection.unit)}</b></div>
        <div><small>Điểm sẵn có theo app</small><b>{fmt(projection.availablePoints,projection.unit==='vnd'?'points':projection.unit)}</b></div>
        <div><small>Cashback ghi sổ trong kỳ</small><b>{fmt(projection.postedCashbackDuringCycle)}</b></div>
        <div><small>Chi tiêu hợp lệ đã biết</small><b>{fmt(projection.qualifyingSpend)}</b></div>
        <div><small>Cashback trừ hoa hồng/phí trong kỳ</small><b>{fmt(projection.postedCashbackDuringCycle-projection.commissionDuringCycle-projection.feesDuringCycle)}</b></div>
      </div>}
      {projection&&!projection.complete&&<div className="reward-warnings"><b>Chưa đủ dữ liệu để chốt dự kiến</b><p>Tạm tính có điều kiện: {fmt(projection.knownAmount,projection.unit)} (có thể cao hơn thực tế, không phải số dư).</p><ul>{projection.issues.map(x=><li key={x}>{x}</li>)}</ul></div>}
      {projection&&Object.entries(projection.remainingByBucket).map(([k,v])=><div className="list-row" key={k}><span>Còn trần {bucketNames[k]??names[k as Category]??k}</span><b>{fmt(v,projection.unit)}</b></div>)}
      <p className="muted">Khoản thực nhận tính theo ngày ghi sổ, không đồng nghĩa phần thưởng phát sinh của kỳ này. Điểm và tiền mặt không cộng chung.</p>
    </section>
    {error&&<p role="alert" className="error">{error}</p>}
    <details className="panel" open={!saved}><summary><b>Thiết lập kỳ và mốc ngân hàng</b></summary>
      <p className="muted">Chỉ nhập ngày, số tiền và cap đã xác nhận từ app. Mốc ngày là hết ngày đó; giao dịch sau mốc mới được tính. Không lấy dư nợ làm doanh số tính thưởng.</p>
      <form onSubmit={saveCycle} key={cardId+':'+policyId+':'+(saved?.start??viewDate)+':'+JSON.stringify(saved??{})}>
        <div className="fields"><label>Bắt đầu kỳ<input name="start" type="date" required defaultValue={cycle.start}/></label><label>Chốt kỳ<input name="end" type="date" required defaultValue={cycle.end}/></label></div>
        {!!policy.tiers.length&&<label>Gói/bậc đã xác nhận<select name="tier" value={actualTier??''} onChange={e=>setTier(e.target.value as Tier||null)}><option value="">Chưa xác nhận</option>{policy.tiers.map(t=><option key={t} value={t}>{tierNames[t]}</option>)}</select></label>}
        {!!policy.selectable.length&&<div className="fields"><label>Nhóm đã đăng ký<select name="selected" defaultValue={cycle.selected[0]??''}><option value="">Chưa rõ / chọn theo ngày</option>{policy.selectable.map(x=><option key={x} value={x}>{names[x]}</option>)}</select></label>{actualTier==='freedom'&&<label>Nhóm linh hoạt thứ hai<select name="selected" defaultValue={cycle.selected[1]??''}><option value="">Chưa rõ</option>{policy.selectable.filter(x=>!['education','electronics','travel'].includes(x)).map(x=><option key={x} value={x}>{names[x]}</option>)}</select></label>}</div>}
        <div className="fields"><label>Đã đối chiếu đến hết ngày<input name="through" type="date" defaultValue={cycle.through??''} max={today()}/></label><label>Chi tiêu hợp lệ đến mốc (VND)<input name="qualifyingSpend" inputMode="numeric" defaultValue={cycle.qualifyingSpend??''} placeholder="Chưa rõ"/></label></div>
        <label className="reward-check"><input name="confirmedBuckets" type="checkbox" defaultChecked={cycle.buckets!==null}/> Đã xác nhận đầy đủ số thưởng đã tích/cap đã dùng đến mốc (ô trống = 0)</label>
        <div className="fields">{policy.buckets.map(k=><label key={k}>Đã dùng: {bucketNames[k]??names[k as Category]??k} ({policy.unit})<input name={'bucket-'+k} inputMode="numeric" defaultValue={cycle.buckets?.[k]??''}/></label>)}</div>
        <div className="fields"><label>Thưởng kỳ này ngân hàng xác nhận ({policy.unit})<input name="confirmedEarned" inputMode="numeric" defaultValue={cycle.confirmedEarned??''}/></label><label>Điểm còn lại trong app (không phải cash)<input name="availablePoints" inputMode="numeric" defaultValue={cycle.availablePoints??''}/></label></div>
        <button disabled={busy}>Lưu kỳ cashback</button>
      </form>
    </details>
    <details className="panel"><summary><b>Ghi nhận MCC và điều kiện cho giao dịch</b></summary>
      <p className="muted">Gắn vào giao dịch thẻ đã ghi sổ, không tạo lại khoản chi hay thay đổi dư nợ.</p>
      {!purchases.length?<p>Chưa có giao dịch thẻ sau mốc.</p>:<><label>Giao dịch<select aria-label="Giao dịch cần đối chiếu" value={entryId} onChange={e=>setEntryId(e.target.value)}><option value="">Chọn giao dịch</option>{purchases.map(e=><option key={e.id} value={e.id}>{dateVN(e.date)} · {fmt(e.amount)} · {e.note||e.kind}</option>)}</select></label>
      {entryId&&<form onSubmit={saveFact} key={entryId+':'+policyId+':'+JSON.stringify(previous??{})}><EvidenceFields policyId={policyId} previous={previous}/><button disabled={busy}>Lưu thông tin giao dịch</button></form>}</>}
    </details>
    <section className="panel"><h2>Tính thử trước khi chi</h2><p className="muted">Giả định theo kỳ hiện tại, không ghi giao dịch. Nếu chưa đủ dữ liệu, chỉ hiện phần tính được có điều kiện.</p>
      {activeCycle?<form onSubmit={calculate} key={cardId+':'+activeCycle.start}><label>Số tiền dự kiến<input name="previewAmount" inputMode="numeric" required placeholder="VND"/></label><EvidenceFields policyId={activeCycle.policyId} preview/><button type="submit">Tính thử</button></form>:<p>Hãy thiết lập kỳ cashback trước.</p>}
      {preview&&<div className="reward-preview" role="status"><b>Kết quả giao dịch: {fmt(preview.rows.find(r=>r.entryId==='preview')?.amount??null,preview.unit)}</b><p>{preview.complete?'Ước tính theo dữ liệu đã nhập, chưa phải thưởng thực nhận.':'Có điều kiện hoặc thiếu dữ liệu, không dùng để quyết định dựa trên số tiền hoàn chắc chắn.'}</p><p>{preview.rows.find(r=>r.entryId==='preview')?.reason}</p>{preview.issues.length>0&&<ul>{preview.issues.map(x=><li key={x}>{x}</li>)}</ul>}</div>}
    </section>
  </div>;
}
