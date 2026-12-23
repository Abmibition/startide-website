'use strict';

const notes = {
  F11: ['False arrival','At 5.50 s the tracker moved from 38 to 97 mm ahead of the chassis center. At 8.45 s the controller reported arrival using its original calibration.'],
  F7: ['Passed','The 85 mm offset stayed fixed. Calibration accounted for it, even with delayed measurements and reduced response at the right wheel. The controller declared arrival at 8.75 s.'],
  F9: ['Timed out','The tracker labeled old measurements with their receipt time. The cart got close enough, but the heading was still off by 27.1° when the 22-second window closed.']
};
const el = id => document.getElementById(id);
const scrub = el('scrub');
const run = el('run');
let trial, truth, estimated, position, startedAt, animation;
const xy = (row,j) => [(100+row[j]*0.32).toFixed(3), (302-row[j+1]*0.32).toFixed(3)];
function draw(step) {
  if (position === step) return;
  position = step;
  const row = trial.frames[step];
  const [x,y] = xy(row,0);
  const [u,v] = xy(row,3);
  el('truth-path').setAttribute('d','M'+truth.slice(0,step+1).join('L'));
  el('estimate-path').setAttribute('d','M'+estimated.slice(0,step+1).join('L'));
  el('true-point').setAttribute('transform','translate('+x+' '+y+') rotate('+(-row[2])+')');
  el('est-point').setAttribute('cx',u);
  el('est-point').setAttribute('cy',v);
  scrub.value = step;
  el('time').value = (step/20).toFixed(2)+' s';
  scrub.setAttribute('aria-valuetext',(step/20).toFixed(2)+' seconds');
}
function stop() {
  cancelAnimationFrame(animation);
  animation = 0;
  run.textContent = position > 0 && position < +scrub.max ? 'Play' : 'Replay';
}
function tick(now) {
  const i = Math.min(+scrub.max, Math.max(0,Math.floor((now-startedAt)/50)));
  draw(i);
  if (i === +scrub.max) stop();
  else animation = requestAnimationFrame(tick);
}
function selectCase(id) {
  const data = runs[id];
  trial = data;
  position = -1;
  estimated = data.frames.map(f=>xy(f,3).join(','));
  truth = data.frames.map(f=>xy(f,0).join(','));
  for (const btn of document.querySelectorAll('[data-case]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.case === id));
  }
  el('case-id').textContent = 'R2 · '+id+' · Active calibration';
  el('verdict').textContent = notes[id][0];
  el('why').textContent = notes[id][1];
  el('estimate-label').textContent = data.report === null ? 'Estimate at cutoff' : 'Estimate at arrival';
  el('estimate').textContent = data.estimate.toFixed(1)+' mm';
  el('final-error').textContent = data.mm.toFixed(1)+' mm';
  el('heading-error').textContent = data.yaw.toFixed(1)+'°';
  scrub.max = data.frames.length-1;
  draw(+scrub.max);
  stop();
}
scrub.addEventListener('input',()=>{draw(+scrub.value);stop()});
document.querySelectorAll('[data-case]').forEach(b=>b.addEventListener('click',()=>selectCase(b.dataset.case)));
run.addEventListener('click',()=>{
  if (animation) return stop();
  if (position === +scrub.max) draw(0);
  startedAt = performance.now() - position*50;
  run.textContent = 'Pause';
  animation = requestAnimationFrame(tick);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
selectCase('F11');
