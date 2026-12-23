'use strict';
// All positions are measured in metres. Isometric view uses an orthographic projection.
const shades = {truth:'#57d9ff',estimate:'#ffc273',dock:'#61e4af',grid:'#284263'};
function surface(node){
  const w=node.clientWidth,h=node.clientHeight,d=Math.min(window.devicePixelRatio||1,2);
  if(node.width!==Math.round(w*d)||node.height!==Math.round(h*d)){
    node.width=Math.round(w*d);node.height=Math.round(h*d);
  }
  const g=node.getContext('2d');
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
  return {g,w,h};
}
function strokeLine(g,points,ink,size=1,dash=[]){
  g.beginPath();
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.strokeStyle=ink;g.lineWidth=size;g.lineJoin='round';g.lineCap='round';g.setLineDash(dash);g.stroke();g.setLineDash([]);
}
function area(g,points,fill,stroke=null){
  g.beginPath();
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.closePath();g.fillStyle=fill;g.fill();
  if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}
}
function dot(g,p,r,fill,stroke=null,lw=1.5){
  g.beginPath();g.arc(p[0],p[1],r,0,Math.PI*2);g.fillStyle=fill;g.fill();
  if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke()}
}
function word(g,label,x,y,ink,align='center',size=11){
  g.font='500 '+size+'px Inter, sans-serif';g.textAlign=align;g.textBaseline='middle';
  g.strokeStyle='#08121ded';g.lineWidth=4;g.strokeText(label,x,y);
  g.fillStyle=ink;g.fillText(label,x,y);
}
// Small, visible schematic of the two-wheel platform at the recorded heading.
function cartMarker(g,project,f,scale,ison){
  const k=scale;
  const c=Math.cos(f[2]),s=Math.sin(f[2]);
  const local=(x,y,z=0)=>project(f[0]+k*(c*x-s*y),f[1]+k*(s*x+c*y),k*z);
  function box(x,y,dx,dy,z,dz,color,edge){
    const p=[[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]];
    const a=p.map(v=>local(...v,z)),b=p.map(v=>local(...v,z+dz));
    for(let i=0;i<4;i++){
      let j=(i+1)%4;
      if(ison)area(g,[a[i],a[j],b[j],b[i]],i%2?'#223a53':'#305376','#0c1828');
    }
    area(g,b,color,edge);
  }
  const back=[-13,-9],front=[10,9];
  g.save();
  g.shadowColor='#041423';g.shadowBlur=6;
  for(const y of [-12,9]){
    box(-5,y,11,3,0,5,'#0a141f','#8292ac');
    for(let x=-4;x<=5;x+=2)strokeLine(g,[local(x,y,5),local(x,y+3,5)],'#445f81',.8);
  }
  box(back[0],back[1]+1,front[0]-back[0],16,1,5,'#219cdb','#82ddff');
  box(-10,-6,9,12,6,2,'#21415b','#6198c2');
  area(g,[[1,-5],[8,0],[1,5],[3,0]].map(p=>local(...p,7)),'#f0fdff');
  dot(g,local(-6,0,9),2,'#b2f9ff');
  g.restore();
}
function drawMap(canvas,frames,sample,record,route,view){
  const {g,w,h}=surface(canvas);
  if(!w||!h)return;
  const iso=view==='angle',zoom=view==='dock',small=w<540;
  const points=[[0,0],...route[0]];
  const goal=points.at(-1);
  const c=Math.cos(iso?.44:0),s=Math.sin(iso?.44:0),tilt=iso?.69:1;
  const raw=(x,y,z=0)=>[(x*c+y*s),(x*s-y*c)*tilt-z*(iso?.724:0)];
  const extents=points.map(p=>raw(...p));
  for(let i=0;i<frames.length;i+=6) {
    const f=frames[i];extents.push(raw(f[0],f[1]),raw(f[3],f[4]));
  }
  const ax=extents.map(p=>p[0]),ay=extents.map(p=>p[1]);
  const minX=Math.min(...ax),maxX=Math.max(...ax),minY=Math.min(...ay),maxY=Math.max(...ay);
  const center=zoom?raw(...goal):[(maxX+minX)/2,(maxY+minY)/2];
  const z=zoom?Math.min((w-58)/.39,(h-88)/.34):Math.min((w-(small?76:132))/Math.max(.55,maxX-minX),(h-(small?121:132))/Math.max(.45,maxY-minY));
  const project=(x,y,height=0)=>{
    const [u,v]=raw(x,y,height);return [w/2+(u-center[0])*z,h/2+(v-center[1])*z];
  };
  const grid=zoom?.025:z<155?.25:.1;
  const extent=zoom?2:Math.max(5,Math.ceil((w+h)/z)+3);
  const count=Math.ceil(extent/grid);
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();
  for(let n=-count;n<=count;n++){
    const p=n*grid;
    const color=n%5===0?'#6387ae36':'#558abb1c';
    strokeLine(g,[project(p,-extent),project(p,extent)],color);
    strokeLine(g,[project(-extent,p),project(extent,p)],color);
  }
  for(let i=1;i<points.length;i++)strokeLine(g,[project(...points[i-1]),project(...points[i])],'#799cc64d',1.2,[4,6]);
  const actual=frames.map(f=>project(f[0],f[1]));
  const approx=frames.map(f=>project(f[3],f[4]));
  strokeLine(g,actual,'#75d7ff28',2);
  const target=project(...goal),tRadius=.035*z;
  g.beginPath();g.ellipse(...target,tRadius,tRadius*tilt,0,0,Math.PI*2);g.fillStyle='#54e9ba26';g.fill();g.strokeStyle=shades.dock;g.lineWidth=1.4;g.stroke();
  const psi=route[1]*Math.PI/180;
  strokeLine(g,[target,project(goal[0]+Math.cos(psi)*.054,goal[1]+Math.sin(psi)*.054)],shades.dock,1.5);
  if(zoom){
    strokeLine(g,[[target[0]-tRadius*1.4,target[1]],[target[0]+tRadius*1.4,target[1]]],'#5be2b752',1,[4,4]);
    strokeLine(g,[[target[0],target[1]-tRadius*1.4],[target[0],target[1]+tRadius*1.4]],'#5be2b752',1,[4,4]);
  }
  const start=project(0,0);
  if(!zoom){
    points.slice(1,-1).forEach((pt,i)=>{
      let p=project(...pt);dot(g,p,4,'#111b2d','#a3c4ee');
      const ev=record.event>0?actual[Math.round(record.event*20)]:null;
      if(!small && (!ev||Math.hypot(ev[0]-p[0],ev[1]-p[1])>53))word(g,'W'+(i+1),p[0],p[1]>h/2?p[1]+18:p[1]-16,'#90a8c9','center',10);
    });
    dot(g,start,6,'#0d2946',shades.truth);
    word(g,'Start',start[0],start[1]>h/2?start[1]+20:start[1]-18,'#b0cbe5');
  }
  g.save();
  g.shadowBlur=10;g.shadowColor='#2cbcff99';
  strokeLine(g,actual.slice(0,sample+1),shades.truth,zoom?3.5:4);
  g.restore();
  strokeLine(g,approx.slice(0,sample+1),shades.estimate,2.1,[6,5]);
  if(record.event>0&&!zoom){
    const event=actual[Math.round(record.event*20)];
    if(event){
      dot(g,event,6,'#302410',shades.estimate);dot(g,event,2,shades.estimate);
      if(!small)word(g,'Event',event[0],event[1]<h/2?event[1]-18:event[1]+19,shades.estimate);
    }
  }
  const p=actual[sample],q=approx[sample];
  strokeLine(g,[p,q],'#ffd49d9c',1.2,[2,3]);
  if(!zoom)cartMarker(g,project,frames[sample],(small?.96:1.2)/z,iso);
  else {
    dot(g,p,6,'#1d5684',shades.truth,2);
    if(p[0]<0||p[0]>w||p[1]<0||p[1]>h)word(g,'Chassis outside dock detail',w*.5,h-59,'#cce9ff');
  }
  dot(g,q,zoom?5:4,'#36250d',shades.estimate,2);
  if(zoom){
    word(g,'35 mm radius',target[0]+tRadius+8,target[1]-tRadius-10,shades.dock,'center',11);
    if(Math.hypot(p[0]-q[0],p[1]-q[1])>27){
      word(g,'Chassis',Math.min(w-35,Math.max(p[0],35)),p[1]+18,shades.truth);
      word(g,'Estimate',Math.min(w-40,Math.max(q[0],40)),q[1]-18,shades.estimate);
    }
  }else{
    const dy=target[1]<h/2?Math.max(22,tRadius+13):-Math.max(22,tRadius+13);
    word(g,'Dock',target[0],target[1]-dy,shades.dock);
  }
  g.restore();
  if(w>460){
    const distance=zoom?.05:z>320?.1:.25;
    const px=distance*z;
    strokeLine(g,[[20,h-28],[20,h-22],[20+px,h-22],[20+px,h-28]],'#9db4cb',1.2);
    word(g,Math.round(distance*1000)+' mm',20,h-36,'#9db4cb','left',10);
  }
}
function drawSeries(node,series,index,event,unit) {
  const {g,w,h}=surface(node);
  if(!w||!h)return;
  const n=series[0].length-1;
  const x=t=>3+(w-6)*t/n;
  const min=Math.min(0,...series.flat()),max=Math.max(1,...series.flat());
  const y=v=>h-5-(h-12)*(v-min)/(max-min);
  for(const fraction of [0,.5,1])strokeLine(g,[[3,5+(h-10)*fraction],[w-3,5+(h-10)*fraction]],'#2c3d52',1,[2,3]);
  if(min<0)strokeLine(g,[[3,y(0)],[w-3,y(0)]],'#4b5a6f',1);
  if(event>0)strokeLine(g,[[x(event*20),0],[x(event*20),h]],'#e9a54c88',1,[3,4]);
  series.forEach((data,i)=>{
    const color=i?shades.estimate:shades.truth;
    const points=data.map((v,t)=>[x(t),y(v)]);
    if(series.length===1){
      const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#45c7ff40');grad.addColorStop(1,'#1d97e504');
      area(g,[[x(0),h],...points,[x(n),h]],grad);
    }
    strokeLine(g,points,color,1.6);
    dot(g,points[index],3,color);
  });
  strokeLine(g,[[x(index),1],[x(index),h]],'#dceeffac',1.2);
  word(g,Math.ceil(max)+' '+unit,6,10,'#8fa7c3','left',10);
}
