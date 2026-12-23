'use strict';
const el=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const views={
  drift:{
    routes:['Dogleg','Chicane','Hairpin','Return arc','Slalom','Box spiral'],
    faults:['Reference','Tracker jump','Chassis kick','False timestamps','Packet holds','Drive fade','Jump + holds + fade','Kick + delay + fade'],
    modes:['probe','fusion','gate'],prefix:'P',n:10,first:'D4-P2-S03-gate',
    desc:'6 routes × 8 conditions × 10 seeds × 3 controllers',csv:'stress.csv'
  },
  original:{
    routes:['Straight','Left turn','Offset lane','U-turn','S-bend','Return leg'],
    faults:['Reference','Forward offset','Latency','Offset + latency','Weak wheel','Offset + wheel','Latency + wheel','All fixed faults','Off-axis sensor','False timestamps','Variable response','Moving tracker'],
    modes:['base','tune','frame','delay','probe'],prefix:'F',n:1,first:'R2-F11-probe',
    desc:'6 routes × 12 conditions × 5 controllers',csv:'scores.csv'
  }
};
const names={base:'Original',tune:'Low gains',frame:'Offset correction',delay:'Time compensation',probe:'Active calibration',fusion:'Encoder fusion',gate:'Gated fusion'};
const labels={base:'Original',tune:'Low gains',frame:'Offset',delay:'Timing',probe:'Calibrated',fusion:'Fusion',gate:'Gated'};
const statusText={pass:'Passed',false:'False arrival',timeout:'Timeout'};
const recordMap=new Map();
for(const [suite,d] of Object.entries(atlas)){
  views[suite].rows=d.rows.map(([id,route,fault,mode,seed,status,report,end,error,heading,estimate,event,chunk,visits,rejections])=>{
    if(suite==='original' && [10,11].includes(fault))event=5.5;
    const item={suite,id,route,fault,mode,seed,status,report,end,error,heading,estimate,event,chunk,visits,rejections};
    recordMap.set(id,item);
    return item;
  });
}
const recorded=new Map(),pending=new Map();
function registerTraces(segment,values){
  recorded.set(segment,values);
  if(recorded.size>5)recorded.delete(recorded.keys().next().value);
}
function getTraces(record) {
  const k=record.chunk;
  if(recorded.has(k))return Promise.resolve(recorded.get(k));
  if(pending.has(k))return pending.get(k);
  const job=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='data/traces/'+k+'.js';
    script.onload=()=>{
      script.remove();pending.delete(k);
      if(recorded.has(k))resolve(recorded.get(k));else reject(Error('Missing trace'));
    };
    script.onerror=()=>{script.remove();pending.delete(k);reject(Error('Could not load trace data'))};
    document.head.append(script);
  });
  pending.set(k,job);
  return job;
}
// 14 little-endian signed integers per 50 ms. x, y, yaw for chassis, estimate and tracker,
// followed by two encoder speeds, two wheel commands and the stated observation tick.
function decode(token,record){
  const bytes=Uint8Array.from(atob(token),c=>c.charCodeAt(0));
  const view=new DataView(bytes.buffer);
  if(bytes.length!==28*(Math.round(record.end*20)+1))throw Error('Invalid sample count');
  return Array.from({length:bytes.length/28},(_,i)=>Array.from({length:14},(_,k)=>view.getInt16(i*28+2*k,true)/(k===13?1:10000)));
}
const params=new URLSearchParams(location.search);
let current,study,frames=[],series=[],index=0,view='angle',generation=0,raf=0,origin=0;
const scrub=el('scrub'),run=el('run'),speed=el('speed');
const playIcon=run.innerHTML;
const pauseIcon='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5v16H5zm9 0h5v16h-5z"/></svg>';
const fmt=t=>t.toFixed(2)+' s';
function optionList(node,entries,selected){
  node.replaceChildren(...entries.map(([key,name])=>new Option(name,key)));
  node.value=selected;
}
function paragraph(r){
  if(r.suite==='original'){
    if(r.fault<8){
      const f=[];
      if(r.fault&1)f.push('85 mm tracker offset');
      if(r.fault&2)f.push('350 ms latency');
      if(r.fault&4)f.push('19% weaker right wheel command');
      return f.length?'Fixed conditions include '+f.join(', ')+'.':'Reference run with no injected tracking or drive fault.';
    }
    return ['The tracker is mounted 55 mm forward and 46 mm off center. A purely longitudinal correction misses the lateral offset.',
      'The controller receives 400 ms old positions labeled with the current time.',
      'The right wheel response drops to 73% at 5.50 s. Sensor latency varies between 200 and 400 ms.',
      'At 5.50 s the tracker shifts from 38 to 97 mm ahead of the chassis center. A fixed calibration can no longer account for the offset.'][r.fault-8];
  }
  const c=atlas.drift.seeds[r.route+'-'+r.seed];
  const jump=(Math.abs(c.jump)*1000).toFixed(1)+' mm';
  const kick=Math.abs(c.kick).toFixed(2)+' m/s';
  const fade=Math.round(100*c.fade)+'%';
  const a=[ 'Initial tracking latency is '+(c.delay*50)+' ms. The reference includes sensor noise and ordinary wheel mismatch.',
    'The tracker acquires a persistent '+jump+' position bias. The simulated chassis receives no push.',
    'The chassis receives a '+kick+' lateral velocity change in Gazebo. The tracker stays attached.',
    'Measurements arrive '+c.lag*50+'–'+(c.lag+2)*50+' ms late but carry the current timestamp.',
    'The tracker holds its last reading for '+(c.hold/20).toFixed(2)+' s every 3.4 s.',
    'Right wheel response falls to '+fade+' of its initial value.',
    'A '+jump+' tracker jump coincides with recurring packet holds and reduced right wheel response.',
    'A '+kick+' lateral kick coincides with false timestamps and reduced right wheel response.'][r.fault];
  return a+(r.mode==='gate'&&r.rejections?' The gate rejected '+r.rejections+' position updates.':'');
}
function facts(r){
  el('run-id').textContent=r.id;
  el('verdict').textContent=statusText[r.status];
  el('verdict').className='verdict '+r.status;
  el('when').textContent=r.report<0?'At cutoff':'Reported';
  el('estimate').textContent=r.estimate.toFixed(1)+' mm';
  el('final-error').textContent=r.error.toFixed(1)+' mm';
  el('final-error').className=r.error>35?'false':'pass';
  el('heading-error').textContent=r.heading.toFixed(1)+'°';
  el('heading-error').className=r.heading>5?'false':'pass';
  el('why').textContent=paragraph(r);
  const other=r.suite==='drift'?[0,2,1,0,0,0,7,6][r.fault]:0;
  const paired=el('paired');
  paired.hidden=!other;
  if(other){
    const candidate=study.rows.find(x=>x.fault===other && x.route===r.route && x.mode===r.mode && x.seed===r.seed);
    paired.textContent=other===2?'Compare chassis kick':other===1?'Compare tracker jump':'Compare paired stress case';
    paired.onclick=()=>loadTrial(candidate,true);
  }
  const eventList=[];
  if(r.event>=0 && r.event<r.end)eventList.push([r.event,'Disturbance','event']);
  if(r.report>=0)eventList.push([r.report,'Arrival claim','done']);
  eventList.push([r.end,r.status==='timeout'?'Cutoff':'Stop check','end']);
  el('flags').replaceChildren();
  el('events').replaceChildren();
  for(const [t,caption,cls] of eventList){
    const flag=document.createElement('i');
    flag.className=cls;flag.style.left=(t/r.end*100)+'%';el('flags').append(flag);
    const btn=document.createElement('button');
    btn.className=cls;btn.innerHTML='<b>'+fmt(t)+'</b>'+caption;
    btn.addEventListener('click',()=>{pause();draw(Math.round(t*20))});
    el('events').append(btn);
  }
  r.visits.forEach(step=>{
    const f=document.createElement('i');f.style.left=100*step/(20*r.end)+'%';el('flags').append(f);
  });
}
function jump(r){loadTrial(r,true);el('selectors').scrollIntoView({block:'start'})}
function tables(r){
  const matches=study.rows.filter(x=>x.route===r.route && x.fault===r.fault && x.seed===r.seed);
  el('compare-info').textContent=study.routes[r.route-1]+' · '+study.faults[r.fault]+(r.seed?' · Seed '+pad(r.seed):'')+'. Select a controller to compare.';
  el('compare').replaceChildren(...matches.map(m=>{
    const tr=document.createElement('tr');
    if(m.id===r.id)tr.className='current';
    tr.innerHTML='<th scope="row"><button>'+names[m.mode]+'</button></th><td class="'+m.status+'">'+statusText[m.status]+'</td><td>'+m.error.toFixed(1)+' mm</td><td>'+fmt(m.end)+'</td>';
    tr.querySelector('button').onclick=()=>jump(m);
    return tr;
  }));
  heatmap(r);
}
function heatmap(r){
  const g=el('matrix'), n=study.faults.length;
  const cols=window.innerWidth<=430?4:n===12&&window.innerWidth<1180?6:n;
  g.style.setProperty('--cols',cols);g.className=cols===6?'wide':'';
  if(n===12&&cols===6) g.style.gridTemplateColumns='80px repeat(6,minmax(0,1fr))';
  else g.style.removeProperty('grid-template-columns');
  g.replaceChildren();
  el('matrix-info').textContent=(6*study.n)+' runs per cell. Percentages are rounded. Select a condition to inspect the matching route.';
  for(let i=0;i<n;i+=cols){
    const blank=document.createElement('span');
    if(i)blank.className='next';
    g.append(blank);
    const conditions=study.faults.slice(i,i+cols);
    conditions.forEach((name,j)=>{
      const title=document.createElement('span');
      title.textContent=study.prefix+(i+j);title.title=name;
      if(i)title.className='next';
      g.append(title);
    });
    for(const m of study.modes){
      const name=document.createElement('b');name.textContent=labels[m];g.append(name);
      conditions.forEach((text,j)=>{
        const f=i+j;
        const rows=study.rows.filter(s=>s.fault===f&&s.mode===m);
        const count=rows.filter(s=>s.status==='pass').length;
        const v=count/rows.length;
        const b=document.createElement('button');
        b.textContent=Math.round(v*100);
        b.title=names[m]+' · '+text+' · '+count+' of '+rows.length+' passed';
        b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(r.mode===m && f===r.fault));
        b.style.setProperty('--bg','rgb('+[41+v*40,57+v*161,82+v*99].map(Math.round).join(',')+')');
        b.style.setProperty('--fg',v>.49?'#031f25':'#f2f7ff');
        b.onclick=()=>jump(rows.find(s=>s.route===r.route&&s.seed===r.seed));
        g.append(b);
      });
    }
  }
}
function story(suite){
  const original=suite==='original';
  el('result-title').textContent=original?'A single calibration can go stale.':'The same filter can prevent a false arrival or cause one.';
  el('result-desc').textContent=original?'Active calibration passed every fixed-condition test. When a tracker moved, timestamps changed, or other stressors appeared, it passed only six of 24 trials.':'We tested the same encoder fusion controller with and without a 25 mm position gate. Rejecting large corrections kept a tracker jump from steering the robot off course. When the simulated chassis actually moved sideways, the gate could discard the very evidence needed to recover.';
  const items=original?[
    ['Fixed conditions','48 / 48','Active calibration passed every fixed-condition trial.','R2-F7-probe','Replay a pass'],
    ['Moving tracker','81.1 mm','The controller reported only 22.5 mm of error on route 2.','R2-F11-probe','Replay the false arrival']
  ]:[
    ['Tracker jumps · 60 paired tests','2 → 60 passes','Adding the gate turned 58 false arrivals into passes.','D4-P1-S03-gate','Inspect tracker jump'],
    ['Chassis kicks · 60 paired tests','60 → 10 passes','Adding the same gate turned 50 passes into false arrivals.','D4-P2-S03-gate','Inspect chassis kick']
  ];
  el('case-pair').replaceChildren(...items.map(([heading,value,detail,id,cta],i)=>{
    const button=document.createElement('button');
    button.innerHTML='<b>'+heading+'</b><strong class="'+(i?'false':'pass')+'">'+value+'</strong><span>'+detail+'</span><em>'+playIcon+cta+'</em>';
    button.onclick=()=>jump(recordMap.get(id));return button;
  }));
}

function controls(r){
  document.querySelectorAll('[data-study]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.study===r.suite)));
  el('suite-desc').textContent=study.desc;
  el('scores').href='data/'+study.csv;
  el('selectors').classList.toggle('original',!r.seed);
  el('seed-label').hidden=!r.seed;
  optionList(el('route'),study.routes.map((v,i)=>[i+1,(r.seed?'D':'R')+(i+1)+' · '+v]),r.route);
  optionList(el('fault'),study.faults.map((v,i)=>[i,study.prefix+i+' · '+v]),r.fault);
  optionList(el('control'),study.modes.map(m=>[m,names[m]]),r.mode);
  if(r.seed)optionList(el('seed'),Array.from({length:study.n},(_,i)=>[i+1,pad(i+1)]),r.seed);
}
function refresh(){
  const r=study.rows.find(r=>r.route===+el('route').value && r.fault===+el('fault').value && r.mode===el('control').value && (!r.seed || r.seed===+el('seed').value));
  if(r)loadTrial(r,true);
}
function draw(i){
  if(!frames.length)return;
  index=Math.max(0,Math.min(frames.length-1,i));
  const t=index/20;
  const frame=frames[index];
  const ended=index===frames.length-1;
  scrub.value=index;
  scrub.style.setProperty('--played',index/(frames.length-1)*100+'%');
  scrub.setAttribute('aria-valuetext',fmt(t));
  el('time').textContent=t.toFixed(2)+' / '+fmt(current.end);
  el('phase').textContent=ended?'Run complete':current.report>=0&&t>=current.report?'Settling':raf?'Replaying':'Paused';
  el('bias').textContent=series[0][index].toFixed(1)+' mm';
  el('speed-value').textContent=Math.round(frame[9]*1000)+' / '+Math.round(frame[10]*1000)+' mm/s';
  drawMap(el('map'),frames,index,current,atlas[current.suite].routes[current.route-1],view);
  drawSeries(el('bias-plot'),[series[0]],index,current.event,'mm');
  drawSeries(el('wheel-plot'),series.slice(1),index,current.event,'mm/s');
  if(!raf)run.setAttribute('aria-label',ended?'Replay run':'Play');
}
function pause(){
  cancelAnimationFrame(raf);raf=0;run.innerHTML=playIcon;draw(index);
}
function tick(now){
  const i=Math.max(0,Math.floor((now-origin)*Number(speed.value)/50));
  if(i>=frames.length-1){index=frames.length-1;pause();return}
  if(i!==index)draw(i);
  raf=requestAnimationFrame(tick);
}
function play(){
  if(raf)return pause();
  if(!frames.length)return;
  if(index>=frames.length-1)index=0;
  origin=performance.now()-index*50/Number(speed.value);
  run.innerHTML=pauseIcon;run.setAttribute('aria-label','Pause');
  raf=requestAnimationFrame(tick);draw(index);
}
async function loadTrial(r,update){
  const stamp=++generation;
  pause();
  const changed=!current||current.suite!==r.suite;
  current=r;study=views[r.suite];frames=[];
  controls(r);facts(r);tables(r);if(changed)story(r.suite);
  el('error').hidden=true;
  el('explorer').setAttribute('aria-busy','true');
  el('phase').textContent='Loading trace';
  run.disabled=scrub.disabled=el('export').disabled=true;
  if(update){
    const u=new URL(location.href);u.searchParams.set('run',r.id);u.hash='';
    try{history.replaceState(null,'',u)}catch{}
  }
  try{
    const group=await getTraces(r);
    if(stamp!==generation)return;
    frames=decode(group[r.id],r);
    series=[frames.map(f=>Math.hypot(f[0]-f[3],f[1]-f[4])*1000),frames.map(f=>f[9]*1000),frames.map(f=>f[10]*1000)];
    scrub.max=frames.length-1;
    run.disabled=scrub.disabled=el('export').disabled=false;
    draw(frames.length-1);
  }catch(e){
    if(stamp!==generation)return;
    el('phase').textContent='Unavailable';
    for(const id of ['map','bias-plot','wheel-plot'])surface(el(id));
    el('error').hidden=false;
    el('error').textContent='This trace could not be loaded. Check the connection or reopen the complete site folder.';
  }finally{
    if(stamp===generation)el('explorer').setAttribute('aria-busy','false');
  }
}
document.querySelectorAll('[data-study]').forEach(b=>b.addEventListener('click',()=>{
  if(current.suite!==b.dataset.study)loadTrial(recordMap.get(views[b.dataset.study].first),true);
}));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
  view=b.dataset.view;
  document.querySelectorAll('[data-view]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
  draw(index);
}));
document.querySelectorAll('#selectors select').forEach(s=>s.addEventListener('change',refresh));
run.onclick=play;
scrub.oninput=()=>{index=+scrub.value;pause()};
speed.onchange=()=>{if(raf)origin=performance.now()-index*50/Number(speed.value)};
for(const id of ['bias-plot','wheel-plot']){
  const canvas=el(id);
  const seek=e=>{
    if(!frames.length)return;
    const rect=canvas.getBoundingClientRect();
    index=Math.round((e.clientX-rect.left-3)/(rect.width-6)*(frames.length-1));pause();
  };
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);seek(e)};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))seek(e)};
}
el('share').onclick=async()=>{
  const url=location.protocol==='file:'?new URL('https://startidelabs.top/lab.html'):new URL(location.href);
  url.search='';url.searchParams.set('run',current.id);url.hash='';
  try{
    await navigator.clipboard.writeText(url.toString());
    el('share').querySelector('span').textContent='Copied';
    setTimeout(()=>{el('share').querySelector('span').textContent='Share run'},1800);
  }catch{window.prompt('Copy this link to the selected trial',url.toString())}
};
el('export').onclick=()=>{
  const header='time_s,x_m,y_m,yaw_rad,estimated_x_m,estimated_y_m,estimated_yaw_rad,sensor_x_m,sensor_y_m,sensor_yaw_rad,left_encoder_mps,right_encoder_mps,left_cmd_mps,right_cmd_mps,sensor_time_s';
  const rows=frames.map((f,i)=>[i/20,...f.slice(0,13),f[13]/20].join(','));
  const a=document.createElement('a');
  a.download=current.id+'.csv';
  a.href=URL.createObjectURL(new Blob([[header,...rows].join('\n')+'\n'],{type:'text/csv'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('resize',()=>{if(current){heatmap(current);draw(index)}});
document.fonts.ready.then(()=>draw(index));
loadTrial(recordMap.get(params.get('run'))||recordMap.get(views.drift.first),false);
