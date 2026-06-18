"use strict";
/* ---------------- config ---------------- */
const CATS = {
  health:  {name:"健康",   code:"H", aka:"Health",      color:"var(--health)",  hex:"#9cc0a6", target:0.30},
  company: {name:"公司事務", code:"E", aka:"EmpathSense", color:"var(--company)", hex:"#9bb6cf", target:0.20},
  counsel: {name:"準備諮商所",code:"C", aka:"Counseling",  color:"var(--counsel)", hex:"#bcaace", target:0.20},
  product: {name:"做產品",  code:"P", aka:"Product",     color:"var(--product)", hex:"#e2c48d", target:0.20},
  buffer:  {name:"彈性/緩衝",code:"B", aka:"Buffer",      color:"var(--buffer)",  hex:"#c4baad", target:0.10},
};
// 子分類:健康可分 身/心/靈;做產品可依服務對象疊加代號 (EP/HP/CP/P)
const SUBCATS = {
  health:[
    {id:"body", code:"H·身", name:"身體 Body", eg:"瑜珈 / 伸展 / 龍舟 / 游泳"},
    {id:"mind", code:"H·心", name:"心 Mind",  eg:"閱讀 / 自由書寫 / 創作"},
    {id:"soul", code:"H·靈", name:"靈 Soul",  eg:"大安氣功 / 阿卡西 / 擴大療癒"},
  ],
  product:[
    {id:"EP", code:"EP", name:"公司產品", eg:"EmpathSense 相關"},
    {id:"HP", code:"HP", name:"健康產品", eg:"健康相關"},
    {id:"CP", code:"CP", name:"諮商所產品", eg:"諮商相關"},
    {id:"P",  code:"P",  name:"其他產品", eg:"一般 / 探索"},
  ],
  counsel:[
    {id:"psy",   code:"Psy",   name:"心理學 Psy", eg:"理論 / 概念 / 教科書"},
    {id:"couns", code:"Couns", name:"諮商 Couns", eg:"技術 / 案例 / 實務"},
    {id:"stats", code:"Stats", name:"統計 Stats", eg:"測驗 / 研究法 / 計算"},
  ],
};
const BLOCKS = [
  {id:"b1", start:"08:00", end:"09:30", cat:"health",  desc:"運動、伸展、早餐、身體啟動", mins:90},
  {id:"b2", start:"09:30", end:"12:00", cat:"company",  desc:"溝通、交付、行政與推進",     mins:150},
  {id:"b3", start:"12:00", end:"13:30", cat:"buffer",   desc:"午餐、移動、休息",         mins:90},
  {id:"b4", start:"13:30", end:"16:00", cat:"counsel",  desc:"讀書、筆記、申請資料",     mins:150},
  {id:"b5", start:"16:00", end:"18:30", cat:"product",  desc:"設計、開發、內容、商業驗證", mins:150},
  {id:"b6", start:"18:30", end:"20:30", cat:"health",   desc:"晚餐、散步、恢復、放鬆",   mins:120},
  {id:"b7", start:"20:30", end:"21:30", cat:"buffer",   desc:"收尾、明日安排、空白時間", mins:60},
];
const TOTAL_MINS = BLOCKS.reduce((a,b)=>a+b.mins,0);
const DAY_TARGET_MIN = 12*60; // 一天自主時間 12h,各類別目標 = 比例 × 12h
// 關鍵里程碑(日期可再告訴我精確日,先用月初)
const GOALS = [
  {ic:"🎓", t:"諮商所推甄", date:"2026-11-01", sub:"備審 / 面試"},
  {ic:"📝", t:"研究所考試", date:"2027-02-01", sub:"心理學 / 諮商 / 統計"},
];
const fmtHM = m=>{ m=Math.round(m); const h=Math.floor(m/60), mm=m%60;
  return h&&mm?`${h}h ${mm}m`:h?`${h}h`:`${mm}m`; };
// 公司事務(b2,上午) 與 準備諮商所(b4,下午) 可自由對調,只換 cat/desc,時段與打勾(依時段)不變
function effectiveBlocks(d){
  if(!d || !d.swap) return BLOCKS;
  return BLOCKS.map(b=>{
    if(b.id==="b2") return {...b, cat:"counsel", desc:"讀書、筆記、申請資料"};
    if(b.id==="b4") return {...b, cat:"company",  desc:"溝通、交付、行政與推進"};
    return b;
  });
}
const DIRS = [
  {id:"health",  ic:"💪", t:"身體有被照顧", s:"運動 / 恢復 / 休息"},
  {id:"company", ic:"🏢", t:"公司責任有推進", s:"溝通 / 交付 / 行政"},
  {id:"counsel", ic:"📚", t:"諮商所準備有累積", s:"讀書 / 筆記 / 資料"},
  {id:"product", ic:"🚀", t:"產品有被創造", s:"設計 / 開發 / 驗證"},
];
// pomodoro cycle: alternate 25/5 then 20/10
const CYCLE = [
  {phase:"work", min:25}, {phase:"break", min:5},
  {phase:"work", min:20}, {phase:"break", min:10},
];

/* ---------------- storage (雙模式:後端 API ↔ localStorage 備援) ----------------
   開頁時先試後端 /api/days;連得到 → "server" 模式(資料存伺服器,可跨裝置)。
   連不到(例如部署在 GitHub Pages 沒有後端) → "local" 模式,自動退回 localStorage,
   存取的 key 與最初單檔版本相同(compounding_dashboard_v1),完全離線可用。            */
const API = "/api/days";
const LS_KEY = "compounding_dashboard_v1";
let STATE = {};            // date -> day data, in-memory cache
let MODE = "server";       // "server" | "local"
const todayKey = ()=>{ const d=new Date();
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
function loadAll(){ return STATE; }
function todayData(){
  const k=todayKey();
  if(!STATE[k]) STATE[k]={blocks:{}, dirs:{}, logged:{}, sub:{}, reflection:"", pomos:0, focusMin:0};
  return {all:STATE, k, d:STATE[k]};
}
function persistLocal(){
  try{ localStorage.setItem(LS_KEY, JSON.stringify(STATE)); }
  catch(err){ console.error("localStorage 寫入失敗:", err); }
}
// write-through: 先更新記憶體快取,再依模式持久化
function commit(d){
  const k=todayKey(); STATE[k]=d;
  if(MODE==="server"){
    fetch(`${API}/${k}`, {method:"PUT", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(d)}).catch(err=>console.error("儲存失敗(後端):", err));
  }else{
    persistLocal();
  }
}
async function fetchAll(){
  try{
    const res=await fetch(API, {cache:"no-store"});
    if(!res.ok) throw new Error("HTTP "+res.status);
    STATE = await res.json() || {};
    MODE = "server";
  }catch(err){
    // 後端不存在/連不到 → 退回 localStorage(靜態部署情境)
    MODE = "local";
    try{ STATE = JSON.parse(localStorage.getItem(LS_KEY)) || {}; }
    catch{ STATE = {}; }
    console.info("無後端,使用 localStorage(離線模式)");
  }
}
async function deleteDay(k){
  delete STATE[k];
  if(MODE==="server"){
    try{ await fetch(`${API}/${k}`, {method:"DELETE"}); }
    catch(err){ console.error("刪除失敗(後端):", err); }
  }else{
    persistLocal();
  }
}

/* ---------------- date / greeting ---------------- */
function initHeader(){
  const d=new Date();
  const wk=["週日","週一","週二","週三","週四","週五","週六"][d.getDay()];
  document.getElementById("dateline").textContent =
    `${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日 · ${wk}`;
  document.getElementById("greeting").textContent="你好,雞雞貓與阿貓大爺";
}

/* ---------------- countdown to goals ---------------- */
function renderCountdown(){
  const wrap=document.getElementById("countdown"); wrap.innerHTML="";
  const today=new Date(); today.setHours(0,0,0,0);
  GOALS.forEach(g=>{
    const tgt=new Date(g.date+"T00:00:00");
    const days=Math.ceil((tgt-today)/86400000);
    const ym=`${tgt.getFullYear()}/${tgt.getMonth()+1}`;
    const el=document.createElement("div");
    el.className="cd"+(days<=90?" urgent":"");
    el.innerHTML=`<span class="ic">${g.ic}</span>
      <div style="flex:1">
        <div class="t">${g.t} <span class="sub">· ${ym}</span></div>
        <div class="sub">${g.sub}</div>
      </div>
      <div class="days">${days>=0?days:0}<small>天</small></div>`;
    wrap.appendChild(el);
  });
}

/* ---------------- time helpers ---------------- */
const toMin = t=>{const[a,b]=t.split(":").map(Number);return a*60+b;};
function nowBlockId(){
  const d=new Date(); const m=d.getHours()*60+d.getMinutes();
  for(const b of BLOCKS){ if(m>=toMin(b.start)&&m<toMin(b.end)) return b.id; }
  return null;
}

/* ---------------- render: timeline ---------------- */
function renderTimeline(){
  const {d}=todayData(); const tl=document.getElementById("timeline"); tl.innerHTML="";
  const nb=nowBlockId(); let done=0;
  const swapBtn=document.getElementById("swapBtn");
  if(swapBtn) swapBtn.classList.toggle("active", !!d.swap);
  effectiveBlocks(d).forEach(b=>{
    const c=CATS[b.cat]; const isDone=!!d.blocks[b.id]; if(isDone) done++;
    const el=document.createElement("div");
    el.className="blk"+(isDone?" done":"")+(b.id===nb?" now":"");
    el.innerHTML=`
      <span class="accent" style="background:${c.color}"></span>
      <span class="tm">${b.start}–${b.end}</span>
      <span class="body">
        <span class="cat" style="color:${isDone?'':c.color}">${c.code?c.code+' · ':''}${c.name}</span>
        <div class="desc">${b.desc} · ${(b.mins/60).toFixed(1)}h</div>
      </span>
      <span class="nowtag">現在</span>
      <span class="chk">${isDone?'✓':''}</span>`;
    el.onclick=()=>{ const t=todayData(); t.d.blocks[b.id]=!t.d.blocks[b.id]; commit(t.d);
      renderTimeline(); renderBudget(); };
    tl.appendChild(el);
  });
  document.getElementById("blkProgress").textContent=`${done} / ${BLOCKS.length}`;
}

/* ---------------- render: budget (precise logged time) ---------------- */
let openCat=null;
function subMins(d,cat,subId){ return (d.sub && d.sub[cat] && d.sub[cat][subId]) || 0; }
function loggedMins(d,cat){
  const sc=SUBCATS[cat];
  if(sc) return sc.reduce((a,s)=>a+subMins(d,cat,s.id),0);
  return (d.logged && d.logged[cat]!=null) ? d.logged[cat] : 0;
}
function codeBadge(c){ return c.code?`<span class="code" style="background:${c.color}">${c.code}</span>`:""; }
function renderBudget(){
  const {d}=todayData(); const wrap=document.getElementById("budget"); wrap.innerHTML="";
  Object.entries(CATS).forEach(([k,c])=>{
    const tgt=Math.round(c.target*DAY_TARGET_MIN);
    const done=loggedMins(d,k);
    const pct=tgt? Math.min(100, Math.round(done/tgt*100)):0;
    const over=done>tgt;
    const sc=SUBCATS[k];
    const row=document.createElement("div"); row.className="bud-row";
    // breakdown line for sub-tracked cats
    let bd="";
    if(sc){ const parts=sc.filter(s=>subMins(d,k,s.id)>0)
        .map(s=>`${s.code} <b>${fmtHM(subMins(d,k,s.id))}</b>`);
      if(parts.length) bd=`<div class="breakdown">${parts.join("")}</div>`; }
    row.innerHTML=`
      <div class="top">
        <span class="name"><span class="dot" style="background:${c.color}"></span>${codeBadge(c)} ${c.name}
          <span class="aka">${c.aka}</span><span class="edit-ic">✏️</span></span>
        <span class="val"><span class="${over?'over':''}">${fmtHM(done)}</span> / 目標 ${fmtHM(tgt)}</span>
      </div>
      <div class="bar"><i style="width:${pct}%;background:${c.color}"></i>
        <span class="target" style="left:100%"></span></div>${bd}`;
    row.onclick=(e)=>{ if(e.target.closest(".bud-edit")) return;
      openCat=(openCat===k?null:k); renderBudget(); };
    if(openCat===k) row.appendChild(sc ? subEditor(k,sc) : singleEditor(k,done));
    wrap.appendChild(row);
  });
}
function singleEditor(k,done){
  const h=Math.floor(done/60), m=done%60;
  const ed=document.createElement("div"); ed.className="bud-edit";
  ed.innerHTML=`<input type="number" min="0" max="24" class="t-h" value="${h}"><span class="u">時</span>
    <input type="number" min="0" max="59" class="t-m" value="${m}"><span class="u">分</span>
    <button class="btn-primary save">記錄</button><button class="clr">歸零</button>`;
  ed.querySelector(".save").onclick=()=>{
    const hh=Math.max(0,parseInt(ed.querySelector(".t-h").value)||0);
    const mm=Math.max(0,Math.min(59,parseInt(ed.querySelector(".t-m").value)||0));
    const t=todayData(); if(!t.d.logged)t.d.logged={}; t.d.logged[k]=hh*60+mm; commit(t.d);
    openCat=null; renderBudget(); renderHistory(); renderStreak();
  };
  ed.querySelector(".clr").onclick=()=>{
    const t=todayData(); if(!t.d.logged)t.d.logged={}; t.d.logged[k]=0; commit(t.d);
    openCat=null; renderBudget(); renderHistory();
  };
  return ed;
}
function subEditor(k,sc){
  const {d}=todayData();
  const ed=document.createElement("div"); ed.className="bud-edit";
  const list=document.createElement("div"); list.className="sub-list";
  sc.forEach(s=>{
    const mins=subMins(d,k,s.id); const h=Math.floor(mins/60), m=mins%60;
    const r=document.createElement("div"); r.className="sub-row";
    r.innerHTML=`<span class="si"><span class="code" style="background:${CATS[k].color}">${s.code}</span>
        <span class="sname"> ${s.name}</span><div class="seg">${s.eg}</div></span>
      <input type="number" min="0" max="24" class="sh" value="${h}"><span class="u">時</span>
      <input type="number" min="0" max="59" class="sm" value="${m}"><span class="u">分</span>`;
    r.dataset.sub=s.id; list.appendChild(r);
  });
  const bar=document.createElement("div"); bar.className="sub-save";
  bar.innerHTML=`<button class="btn-primary save">記錄</button><button class="clr">全部歸零</button>`;
  ed.appendChild(list); ed.appendChild(bar);
  bar.querySelector(".save").onclick=()=>{
    const t=todayData(); if(!t.d.sub)t.d.sub={}; if(!t.d.sub[k])t.d.sub[k]={};
    list.querySelectorAll(".sub-row").forEach(r=>{
      const hh=Math.max(0,parseInt(r.querySelector(".sh").value)||0);
      const mm=Math.max(0,Math.min(59,parseInt(r.querySelector(".sm").value)||0));
      t.d.sub[k][r.dataset.sub]=hh*60+mm;
    });
    commit(t.d); openCat=null; renderBudget(); renderHistory(); renderStreak();
  };
  bar.querySelector(".clr").onclick=()=>{
    const t=todayData(); if(!t.d.sub)t.d.sub={}; t.d.sub[k]={};
    commit(t.d); openCat=null; renderBudget(); renderHistory();
  };
  return ed;
}

/* ---------------- render: check-in ---------------- */
function renderDirs(){
  const {d}=todayData(); const wrap=document.getElementById("dirs"); wrap.innerHTML="";
  DIRS.forEach(dir=>{
    const on=!!d.dirs[dir.id];
    const el=document.createElement("div"); el.className="dir"+(on?" on":"");
    el.innerHTML=`<span class="ic">${dir.ic}</span>
      <span><div class="t">${codeBadge(CATS[dir.id])} ${dir.t}</div><div class="s">${dir.s}</div></span>
      <span class="mark">${on?'✓':''}</span>`;
    el.onclick=()=>{ const t=todayData(); t.d.dirs[dir.id]=!t.d.dirs[dir.id]; commit(t.d);
      renderDirs(); renderCompounding(); };
    wrap.appendChild(el);
  });
  document.getElementById("reflection").value=d.reflection||"";
  renderCompounding();
}
function renderCompounding(){
  const {d}=todayData();
  const n=DIRS.filter(x=>d.dirs[x.id]).length;
  const box=document.getElementById("compounding");
  if(n===0) box.textContent="今天不是要完美執行,而是要確認四件事都前進一點。先動一個方向吧。";
  else if(n===4) box.innerHTML="🎉 四個方向都前進了 —— 今天有完整的複利。";
  else box.innerHTML=`已前進 <b style="color:var(--text)">${n}</b> / 4 個方向 · 還差 ${4-n} 個,這天就有複利。`;
}

/* ---------------- save ---------------- */
document.getElementById("saveBtn").onclick=()=>{
  const t=todayData(); t.d.reflection=document.getElementById("reflection").value; commit(t.d);
  const m=document.getElementById("savedMsg"); m.classList.add("show");
  setTimeout(()=>m.classList.remove("show"),1800);
  renderStreak(); renderHistory();
};
document.getElementById("reflection").addEventListener("input",()=>{
  const t=todayData(); t.d.reflection=document.getElementById("reflection").value; commit(t.d);
});

/* ---------------- streak ---------------- */
function dayActive(d){
  if(!d) return false;
  const blocks=Object.values(d.blocks||{}).some(Boolean);
  const dirs=Object.values(d.dirs||{}).some(Boolean);
  const logged=Object.values(d.logged||{}).some(v=>v>0);
  const subLogged=Object.values(d.sub||{}).some(o=>Object.values(o||{}).some(v=>v>0));
  return blocks||dirs||logged||subLogged||(d.pomos>0)||(d.reflection&&d.reflection.trim());
}
function renderStreak(){
  const all=loadAll(); let streak=0; const d=new Date();
  // if today not active yet, start counting from yesterday so streak doesn't show 0 unfairly
  if(!dayActive(all[todayKey()])) d.setDate(d.getDate()-1);
  for(let i=0;i<400;i++){
    const k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    if(dayActive(all[k])){ streak++; d.setDate(d.getDate()-1); } else break;
  }
  document.getElementById("streakNum").textContent=streak;
}

/* ---------------- history (14天 / 月 / 半年) ---------------- */
let histView=14;
function keyOf(dt){return dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0");}
function dayCatMins(d,cat){
  if(!d) return 0;
  const lm=loggedMins(d,cat); if(lm>0) return lm;
  let m=0; effectiveBlocks(d).forEach(b=>{ if(b.cat===cat && d.blocks && d.blocks[b.id]) m+=b.mins; });
  return m;
}
function stackBars(sums, capMin){
  const bars=document.createElement("div"); bars.className="hbars";
  Object.keys(CATS).forEach(cat=>{ const m=sums[cat]; if(m>0){ const seg=document.createElement("i");
    seg.style.height=Math.min(100,m/capMin*100)+"%"; seg.style.background=CATS[cat].color; bars.appendChild(seg); }});
  return bars;
}
// 自製浮動 tooltip:滑到長條即時顯示當天各類別 時間(佔比)/目標,標記 ✅超前 / 未投入
function histTooltipHTML(sums, label, mult){
  const total=Object.values(sums).reduce((a,b)=>a+(b||0),0);
  let rows="";
  Object.entries(CATS).forEach(([k,c])=>{
    const m=sums[k]||0;
    const tgt=Math.round(c.target*DAY_TARGET_MIN*mult);
    const pct=total?Math.round(m/total*100):0;
    const mark = m===0 ? `<span class="ht-mark" style="color:var(--faint)">未投入</span>`
               : (m>=tgt ? `<span class="ht-mark" style="color:var(--good)">✅超前</span>` : "");
    rows+=`<div class="ht-row"><span class="dot" style="background:${c.color}"></span>`
      +`<span>${c.code} ${c.name}</span>`
      +`<span class="v">${fmtHM(m)}（${pct}%）/ ${fmtHM(tgt)}</span>${mark}</div>`;
  });
  return `<div class="ht-title">${label} · 總計 ${total?fmtHM(total):"無紀錄"}</div>${rows}`;
}
let _histTip=null;
function histTipEl(){ if(!_histTip){ _histTip=document.createElement("div"); _histTip.className="histtip";
  document.body.appendChild(_histTip); } return _histTip; }
function placeHistTip(t,e){
  const pad=14, w=t.offsetWidth, h=t.offsetHeight;
  let x=e.clientX+pad, y=e.clientY+pad;
  if(x+w>window.innerWidth-8) x=e.clientX-w-pad;
  if(y+h>window.innerHeight-8) y=e.clientY-h-pad;
  t.style.left=Math.max(8,x)+"px"; t.style.top=Math.max(8,y)+"px";
}
function attachHistTip(el, html){
  el.addEventListener("mouseenter", e=>{ const t=histTipEl(); t.innerHTML=html; t.classList.add("show"); placeHistTip(t,e); });
  el.addEventListener("mousemove", e=>{ if(_histTip&&_histTip.classList.contains("show")) placeHistTip(_histTip,e); });
  el.addEventListener("mouseleave", ()=>{ if(_histTip) _histTip.classList.remove("show"); });
}
function renderHistory(){
  const all=loadAll(); const wrap=document.getElementById("history"); wrap.innerHTML="";
  const tag=document.getElementById("histTag");
  document.querySelectorAll("#hview button").forEach(b=>b.classList.toggle("on", +b.dataset.v===histView));
  if(histView===180){ tag.textContent="每週投入(近半年)"; renderWeekly(all,wrap); }
  else { tag.textContent = histView===14?"每日投入(近兩週)":"每日投入(近一月)"; renderDaily(all,wrap,histView); }
  const lg=document.getElementById("legend"); lg.innerHTML="";
  Object.values(CATS).forEach(c=>{ const s=document.createElement("span");
    s.innerHTML=`<span class="dot" style="background:${c.color}"></span>${c.code?c.code+' ':''}${c.name}`
      +` <b style="color:var(--faint);font-weight:700">${Math.round(c.target*100)}%</b>`; lg.appendChild(s); });
  const hint=document.createElement("span"); hint.style.color="var(--faint)";
  hint.textContent="%=每日目標佔比 · 滑鼠移到長條看當天各類別時間、佔比與 ✅超前/未投入";
  lg.appendChild(hint);
}
function renderDaily(all,wrap,days){
  for(let i=days-1;i>=0;i--){
    const dt=new Date(); dt.setHours(0,0,0,0); dt.setDate(dt.getDate()-i);
    const d=all[keyOf(dt)]; const isToday=(i===0);
    const sums={}; Object.keys(CATS).forEach(c=>sums[c]=dayCatMins(d,c));
    const col=document.createElement("div"); col.className="hcol";
    const wk=["日","一","二","三","四","五","六"][dt.getDay()];
    const bars=stackBars(sums, DAY_TARGET_MIN);
    attachHistTip(bars, histTooltipHTML(sums, `${isToday?"今天 ":""}${dt.getMonth()+1}/${dt.getDate()}（${wk}）`, 1));
    col.appendChild(bars);
    const showDate = days<=14 || isToday || i%5===0;
    const lbl=document.createElement("div"); lbl.className="hlbl";
    lbl.innerHTML=`<b>${isToday?'今天':showDate?(dt.getMonth()+1)+'/'+dt.getDate():''}</b>${days<=14?["日","一","二","三","四","五","六"][dt.getDay()]:""}`;
    col.appendChild(lbl); wrap.appendChild(col);
  }
}
function renderWeekly(all,wrap){
  const weeks=26; let lastMonth=null;
  for(let w=weeks-1;w>=0;w--){
    const end=new Date(); end.setHours(0,0,0,0); end.setDate(end.getDate()-w*7);
    const sums={}; Object.keys(CATS).forEach(c=>sums[c]=0);
    for(let dd=0;dd<7;dd++){ const dt=new Date(end); dt.setDate(end.getDate()-dd);
      const d=all[keyOf(dt)]; Object.keys(CATS).forEach(c=>sums[c]+=dayCatMins(d,c)); }
    const col=document.createElement("div"); col.className="hcol";
    const mo=end.getMonth()+1; const showMo=(mo!==lastMonth); lastMonth=mo;
    const isThisWeek=(w===0);
    const bars=stackBars(sums, 7*DAY_TARGET_MIN);
    attachHistTip(bars, histTooltipHTML(sums, `${isThisWeek?"本週":`${mo}/${end.getDate()} 當週`}`, 7));
    col.appendChild(bars);
    const lbl=document.createElement("div"); lbl.className="hlbl";
    lbl.innerHTML=`<b>${showMo?mo+"月":""}</b>${isThisWeek?"本週":""}`;
    col.appendChild(lbl); wrap.appendChild(col);
  }
}
document.querySelectorAll("#hview button").forEach(b=>{
  b.onclick=()=>{ histView=+b.dataset.v; renderHistory(); };
});

/* ---------------- export CSV (for statistical analysis) ---------------- */
function exportCSV(){
  const all=loadAll(); const keys=Object.keys(all).sort();
  const cols=["date","weekday",
    "H_total","H_body","H_mind","H_soul",
    "E_total",
    "C_total","C_psy","C_couns","C_stats",
    "P_total","P_EP","P_HP","P_CP","P_other",
    "B_total","day_total_min",
    "pomos","focus_min",
    "dir_H","dir_E","dir_C","dir_P",
    "reflection"];
  const esc=s=>`"${String(s==null?"":s).replace(/"/g,'""')}"`;
  const rows=[cols.join(",")];
  keys.forEach(k=>{
    const d=all[k]; const dt=new Date(k+"T00:00:00");
    const wk=["日","一","二","三","四","五","六"][dt.getDay()];
    const H=dayCatMins(d,"health"),E=dayCatMins(d,"company"),C=dayCatMins(d,"counsel"),
          P=dayCatMins(d,"product"),B=dayCatMins(d,"buffer");
    const sm=(cat,id)=>subMins(d,cat,id);
    const dir=id=>(d.dirs&&d.dirs[id])?1:0;
    rows.push([
      k, wk,
      H, sm("health","body"), sm("health","mind"), sm("health","soul"),
      E,
      C, sm("counsel","psy"), sm("counsel","couns"), sm("counsel","stats"),
      P, sm("product","EP"), sm("product","HP"), sm("product","CP"), sm("product","P"),
      B, H+E+C+P+B,
      d.pomos||0, d.focusMin||0,
      dir("health"), dir("company"), dir("counsel"), dir("product"),
      esc(d.reflection||"")
    ].join(","));
  });
  if(keys.length===0){ alert("目前還沒有任何紀錄可以匯出。"); return; }
  const csv="﻿"+rows.join("\r\n"); // BOM 讓 Excel 正確顯示中文
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob); const a=document.createElement("a");
  a.href=url; a.download=`時間軌跡_${todayKey()}.csv`; document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}
document.getElementById("exportBtn").onclick=exportCSV;

/* ---------------- POMODORO ---------------- */
let pomoIdx=0, remaining=CYCLE[0].min*60, running=false, ticker=null, workCount=0;
const R=100, CIRC=2*Math.PI*R;
document.getElementById("ring").style.strokeDasharray=CIRC;
function fmtT(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}
function pomoLabel(){
  const cur=CYCLE[pomoIdx%CYCLE.length];
  const card=document.getElementById("pomoCard");
  card.className="card pomo "+cur.phase;
  document.getElementById("phaseLbl").textContent = cur.phase==="work"?"專注時段":"休息時段";
  document.getElementById("pomoTaskTag").textContent = cur.phase==="work"?"專注":"休息";
  const roundTxt = cur.phase==="work"
    ? `專注 · ${cur.min} 分`
    : `休息 · ${cur.min} 分`;
  document.getElementById("roundLbl").textContent=roundTxt;
}
function drawRing(){
  const cur=CYCLE[pomoIdx%CYCLE.length]; const total=cur.min*60;
  const frac=remaining/total;
  document.getElementById("ring").style.strokeDashoffset=CIRC*(1-frac);
  document.getElementById("timeDisp").textContent=fmtT(remaining);
}
function beep(){
  try{ const ctx=new (window.AudioContext||window.webkitAudioContext)();
    [0,0.18,0.36].forEach(t=>{ const o=ctx.createOscillator(),g=ctx.createGain();
      o.connect(g);g.connect(ctx.destination); o.frequency.value=660; o.type="sine";
      g.gain.setValueAtTime(0.001,ctx.currentTime+t);
      g.gain.exponentialRampToValueAtTime(0.3,ctx.currentTime+t+0.02);
      g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+t+0.16);
      o.start(ctx.currentTime+t); o.stop(ctx.currentTime+t+0.17); });
  }catch(e){}
}
function refreshPomoMeta(){
  const {d}=todayData();
  document.getElementById("todayPomo").textContent=d.pomos||0;
  document.getElementById("focusMin").textContent=d.focusMin||0;
}
/* ---- 番茄收成:每完成一顆 work,就長出一顆畫出來的番茄 ---- */
function tomatoSVG(ghost){
  // body + 高光 + 五瓣綠蒂(計算好的星形),純 SVG 手繪,跨平台一致
  return `<svg viewBox="0 0 44 44" class="tom${ghost?' ghost':''}" aria-hidden="true">
    <ellipse cx="22" cy="27" rx="14" ry="13" fill="#d75c43"/>
    <ellipse cx="16.5" cy="22" rx="4.6" ry="3" fill="#f0a18c" opacity=".8"/>
    <path d="M22,5 L24.2,10.9 L30.6,11.2 L25.6,15.2 L27.3,21.3 L22,17.8 L16.7,21.3 L18.4,15.2 L13.4,11.2 L19.8,10.9 Z" fill="#7fa07e"/>
    <rect x="20.7" y="3.5" width="2.6" height="4.5" rx="1.3" fill="#6c8e6b"/>
  </svg>`;
}
let lastHarvestCount=0;
function renderHarvest(animateNew){
  const wrap=document.getElementById("pomoHarvest"); if(!wrap) return;
  const n=(todayData().d.pomos)||0;
  if(n===0){
    wrap.innerHTML=`<div class="harvest-empty">${tomatoSVG(true)}<span>完成第一顆番茄,這裡就會長出 🍅</span></div>`;
    lastHarvestCount=0; return;
  }
  let cells="";
  for(let i=0;i<n;i++){
    const isNew = animateNew && i===n-1 && n>lastHarvestCount;
    cells+=`<span class="tom-cell${isNew?' pop':''}">${tomatoSVG()}</span>`;
  }
  wrap.innerHTML=`<div class="harvest-head">今日番茄收成 · <b>${n}</b> 顆</div>
    <div class="harvest-grid">${cells}</div>`;
  lastHarvestCount=n;
}
function phaseDone(){
  const cur=CYCLE[pomoIdx%CYCLE.length];
  beep();
  if(cur.phase==="work"){
    const t=todayData(); t.d.pomos=(t.d.pomos||0)+1; t.d.focusMin=(t.d.focusMin||0)+cur.min;
    commit(t.d); refreshPomoMeta(); renderHarvest(true); renderStreak();
  }
  pomoIdx++;
  remaining=CYCLE[pomoIdx%CYCLE.length].min*60;
  pomoLabel(); drawRing();
  // auto-continue into next phase
}
function tick(){
  remaining--;
  if(remaining<0){ phaseDone(); }
  drawRing();
}
const startBtn=document.getElementById("startBtn");
startBtn.onclick=()=>{
  running=!running;
  if(running){ startBtn.textContent="暫停"; ticker=setInterval(tick,1000); }
  else{ startBtn.textContent="繼續"; clearInterval(ticker); }
};
document.getElementById("skipBtn").onclick=()=>{ remaining=0; tick(); };
document.getElementById("resetBtn").onclick=()=>{
  clearInterval(ticker); running=false; startBtn.textContent="開始";
  pomoIdx=0; remaining=CYCLE[0].min*60; pomoLabel(); drawRing();
};

/* ---------------- swap 公司 / 諮商所 ---------------- */
document.getElementById("swapBtn").onclick=()=>{
  const t=todayData(); t.d.swap=!t.d.swap; commit(t.d);
  renderTimeline(); renderBudget(); renderHistory();
};

/* ---------------- clear today ---------------- */
document.getElementById("clearToday").onclick=async ()=>{
  if(!confirm("確定清除今日所有打勾、check-in 與番茄鐘紀錄?")) return;
  await deleteDay(todayKey());
  initApp();
};

/* ---------------- 一次性搬移:舊 localStorage → 後端 ---------------- */
async function migrateLocalStorage(){
  if(MODE!=="server") return;                         // 靜態模式:資料本來就在 localStorage,無需搬移
  const OLD_KEY=LS_KEY, FLAG="compounding_migrated_v1";
  if(localStorage.getItem(FLAG)) return;              // 已搬過
  let old=null;
  try{ old=JSON.parse(localStorage.getItem(OLD_KEY)); }catch{ old=null; }
  if(!old || typeof old!=="object" || !Object.keys(old).length){
    localStorage.setItem(FLAG,"1"); return;           // 沒有舊資料,標記完成
  }
  // 只送後端尚未有的天數,避免覆蓋後端較新的資料
  const payload={};
  Object.keys(old).forEach(k=>{ if(!STATE[k]) payload[k]=old[k]; });
  if(!Object.keys(payload).length){ localStorage.setItem(FLAG,"1"); return; }
  try{
    const res=await fetch("/api/import",{method:"POST",
      headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload)});
    if(!res.ok) throw new Error(res.status);
    const r=await res.json();
    Object.assign(STATE, payload);                    // 同步進記憶體快取
    localStorage.setItem(FLAG,"1");
    if(r.imported>0) alert(`已將 ${r.imported} 天的舊離線資料搬移到後端 ✓`);
  }catch(err){ console.error("搬移舊資料失敗:", err); /* 不標記 FLAG,下次重試 */ }
}

/* ---------------- init ---------------- */
function updateStorageNote(){
  const el=document.getElementById("storageNote"); if(!el) return;
  el.textContent = MODE==="server"
    ? "資料儲存在後端伺服器(data/store.json),透過 API 讀寫,可跨裝置同步。"
    : "離線模式:資料儲存在這台瀏覽器本機(localStorage),完全離線、隱私。";
}
function initApp(){
  initHeader(); renderCountdown(); renderTimeline(); renderBudget(); renderDirs();
  renderStreak(); renderHistory(); refreshPomoMeta(); renderHarvest(false);
  pomoLabel(); drawRing(); updateStorageNote();
}
// bootstrap: load all days from backend, then render
(async function bootstrap(){
  await fetchAll();
  await migrateLocalStorage();   // 首次載入時把舊 localStorage 搬到後端
  initApp();
  // keep "now" highlight fresh
  setInterval(renderTimeline, 60000);
})();
