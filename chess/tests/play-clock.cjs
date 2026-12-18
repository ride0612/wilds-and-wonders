'use strict';
// node chess/tests/play-clock.cjs [chess]
// Drive the real local, exhibition and LAN playback loops without a browser.
// Sound counts are requested effects before voice limits, not recorded audio.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('node:vm'),{createHash}=require('node:crypto');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const source=name=>path.join(root,'src',name+'.js');
for(const name of ['roster','rules','combat','league','tape','audio'])require(source(name));
const C=globalThis.Folio;
C.V={diffNames:{normal:''},$:()=>null};
C.FX={};require(source('board'));
require(source('theatre'));
// Expose the private App class in this test's VM in place of DOM startup.
// Its loop, event, review and pause methods run unchanged.
const browser={Folio:C,document:{hidden:false},window:{},matchMedia:()=>({matches:false}),
  requestAnimationFrame(){},performance};
vm.runInNewContext(fs.readFileSync(source('main'),'utf8').replace('C.app=new App();','C.App=App;'),
  browser,{filename:source('main')});
assert(C.App&&C.Tape.prototype.step,'Expected a playback clock and App');
function team(prefix,ids){
  const board=Array(28).fill(null);
  for(const [i,id] of ids.entries())board[[3,9,11][i]]={id,star:2,uid:prefix+i,items:['spring']};
  return {board};
}
const replay=C.fight(team('A',['oak','ember','arrow']),team('B',['warden','lion','tusk']),422,true);
const hash=()=>createHash('sha256').update(JSON.stringify(replay)).digest('hex');
const digest='6c4df77709e435bd9032b0a78646c58530e33af8120b095be85b1b10409a96f3';
assert.equal(hash(),digest,'Seed 422 recording changed');
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
const ms=t=>Math.round(t*1000);
const observed=replay.events.filter(e=>e.type!=='state');
const ranged=uid=>uid==='A1'||uid==='A2';
const stamp=(uid,t,kind,sound)=>[Math.round(t*1e6),uid,kind,sound].join('/');
// Derive the expected sound requests from combat events independently of
// Tape's animation plan. Yang Zhi's final shot is interrupted at 17.60 s.
const expected=[],basics=[];
let interrupted=0,brokenAttack=0;
for(const e of replay.events){
  if((e.type==='cast'||e.type==='attack')&&ranged(e.uid)){
    const hit=e.t+e.hit;
    if(replay.events.some(x=>x.uid===e.uid&&x.t>=e.t&&x.t<hit-e.travel-1e-6&&['stun','death'].includes(x.type))){
      if(e.type==='cast')interrupted++;else brokenAttack++;
      continue;
    }
    if(e.type==='attack'){
      basics.push(stamp(e.uid,hit-e.travel,'attack',e.uid==='A1'?'cannon':'arrow'));
      continue;
    }
    expected.push(stamp(e.uid,hit-.135,'launch',e.uid==='A1'?'bolt':'arrow'));
    if(e.uid==='A1')expected.push(stamp(e.uid,hit,'detonation','cannon'));
  }
  if(e.type==='damage'&&e.kind==='skill'&&ranged(e.source)){
    expected.push(stamp(e.source,e.t,'impact-'+e.uid,e.crit?'crit':e.blocked>=e.amount?'guard':'strike'));
  }
  if(e.type==='damage'&&e.kind==='attack'&&ranged(e.source)){
    basics.push(stamp(e.source,e.t,'hit-'+e.uid,e.crit?'crit':e.blocked>=e.amount?'guard':'clash'));
  }
}
assert.equal(interrupted,1);
assert.equal(expected.length,29);
assert.equal(brokenAttack,1);
assert.equal(basics.length,68);
const allSounds=expected.concat(basics);
function driver({rate=1,demo=false,lan=false,review=false}={}){
  const tape=new C.Tape(replay),sounds=[],events=[];
  let current,previous=-1,updates=0;
  const a=Object.assign(Object.create(C.App.prototype),{
    clock:0,frame:0,game:{phase:'combat',net:lan?{}:null},settings:{speed:rate},
    review,paused:false,pages:{},hud:{live(){},reviewPaused(){},clearTip(){}},
    board:{tape,draw(){}},room:{remaining:()=>90-a.frame/1000,updateClock(){updates++;}},
    finish(){this.paused=true;},toast(){},
    event(e,u,pos){
      assert(e.t+1e-6>=previous,'Out-of-order callback '+previous+' then '+e.t+' ('+e.type+')');
      previous=e.t;
      if(e.type!=='release')events.push(e);
      current=e;C.App.prototype.event.call(this,e,u,pos);current=null;
    },
    audio:{sfx(name,pan){
      const e=current;
      if(!e)return;
      assert(Number.isFinite(pan)&&Math.abs(pan)<=.92);
      if(e.muzzle)sounds.push(stamp(e.uid,e.t,'launch',name));
      if(e.type==='release'&&e.uid==='A1'&&e.fx==='burst')
        sounds.push(stamp(e.uid,e.t,'detonation',name));
      if(e.type==='release'&&!e.muzzle&&ranged(e.uid)&&['bolt','arrow'].includes(e.fx))
        sounds.push(stamp(e.uid,e.t,'attack',name));
      if(e.type==='damage'&&e.kind==='skill'&&ranged(e.source))
        sounds.push(stamp(e.source,e.t,'impact-'+e.uid,name));
      if(e.type==='damage'&&e.kind==='attack'&&ranged(e.source))
        sounds.push(stamp(e.source,e.t,'hit-'+e.uid,name));
    }}
  });
  const stage=a.theatre=Object.assign(Object.create(C.Theatre.prototype),{
    a,active:demo,demo,rate,still:false,hold:0,sync(){},draw(){}
  });
  return {tape,a,stage,sounds,events,updates:()=>updates,
    tick:dt=>a.loop(a.frame+dt*1000),
    resetLog(){previous=-1;sounds.length=events.length=0;}
  };
}
function verifyEnd({tape,events,sounds}){
  near(tape.time,tape.total);near(tape.backlog||0,0);
  assert.equal(tape.index,replay.events.length);
  assert.deepEqual(events,observed,'Missing, repeated or reordered combat events');
  assert.deepEqual([...sounds].sort(),[...allSounds].sort(),'Muzzle, detonation or impact mismatch');
  for(const u of tape.list)assert.deepEqual(u.stats,replay.stats[u.uid]);
}
// Two seconds to warm up, one missed callback, then the entire remainder of
// the battle. At 15 Hz ×3 an impact and its earlier launch share one callback.
function run(hz,rate,lan=false){
  const {tape,a,tick,events,sounds,updates}=driver({rate,lan,demo:rate===.5&&!lan});
  let frames=0;
  for(;frames<2*hz;frames++)tick(1/hz);
  near(tape.time,2*rate);
  const start=tape.time;
  tick(.14);frames++;
  const admitted=(tape.time-start)/rate;
  if(lan)near(admitted,.14);
  else{
    assert(admitted>0&&admitted<.14,'One stall skipped the wind-up');
    if(hz>=60)assert(admitted<=1/30+1e-6);
  }
  let caught=0;
  while(!caught&&frames<4*hz){
    tick(1/hz);frames++;
    const elapsed=(frames-2*hz-1)/hz,wall=2.14+elapsed;
    assert(tape.time<=wall*rate+1e-6,'Clock overshot wall time');
    if(Math.abs(tape.time-wall*rate)<1e-6)caught=elapsed;
  }
  assert(caught>0&&caught<=1.1+1/hz,'Clock failed to catch up');
  while(tape.time<tape.total&&frames<Math.ceil(tape.total*hz/rate)+3){
    tick(1/hz);frames++;
  }
  verifyEnd({tape,events,sounds});
  assert.equal(updates(),lan?frames:0);
  if(lan)near(a.left,90-a.frame/1000);
  return {hz,admittedMs:ms(admitted),caughtMs:ms(caught)};
}
// Changing speed immediately after a stall must preserve the part already
// played at the old speed. At 60 Hz, 3× to 1× owes .32 replay seconds.
function changeAfterStall(hz,from,to){
  const d=driver({rate:from}),{a,tick,tape}=d;
  for(let i=0;i<2*hz;i++)tick(1/hz);
  tick(.14);
  const start=2.14*from,owed=start-tape.time;
  assert(owed>0);near(tape.backlog,owed);
  a.settings.speed=to;
  let caught;
  for(let i=1;i<=4*hz;i++){
    tick(1/hz);
    const ideal=start+i*to/hz;
    near(tape.time+tape.backlog,ideal);
    if(tape.backlog<1e-8&&!caught){
      caught=i/hz;near(tape.time,ideal);
    }
    if(caught)near(tape.time,ideal);
  }
  assert(caught&&caught<=4,'Rate change failed to catch up '+from+' to '+to+' at '+hz+' Hz');
  if(hz>=60&&from===3)near(caught,3.2);
  for(let i=0;i<Math.ceil(tape.total*hz/to)+2&&tape.time<tape.total;i++)tick(1/hz);
  verifyEnd(d);
  return ms(caught);
}
const results=[];
for(const hz of [15,30,60,120]){
  const reference=run(hz,1);
  for(const rate of [.5,1.5,2,3])assert.deepEqual(run(hz,rate),reference);
  for(const rate of [1,3])run(hz,rate,true);
  results.push({...reference,oneToThreeMs:changeAfterStall(hz,1,3),threeToOneMs:changeAfterStall(hz,3,1)});
}
// A pause neither consumes pending catch-up time nor emits a second cue.
// Scrubbing cancels that debt. Replay the same interval twice on both viewers.
for(const demo of [false,true]){
  const {tape,a,stage,tick,sounds,events,resetLog}=driver({demo,review:!demo});
  const pause=()=>demo?stage.command('pause'):a.pause();
  const seek=t=>demo?stage.seek(t):a.seekReview(t);
  tick(.14);pause();
  const frozen=[tape.time,tape.index,tape.backlog,events.length,sounds.length];
  assert(tape.backlog>0);
  for(let i=0;i<30;i++)tick(1/60);
  assert.deepEqual([tape.time,tape.index,tape.backlog,events.length,sounds.length],frozen);
  for(const rate of [1,2]){
    const count=events.length+sounds.length;
    seek(.9);near(tape.backlog,0);near(tape.time,.9);
    assert.equal(events.length+sounds.length,count,'Seek emitted sounds');
    resetLog();pause();
    if(demo)stage.rate=rate;else a.settings.speed=rate;
    for(let i=0;i<84/rate;i++)tick(1/60);
    near(tape.time,2.3);
    assert.deepEqual([...sounds].sort(),allSounds.filter(s=>{
      const us=parseInt(s,10);return us>900000&&us<=2300000;
    }).sort());
    assert.deepEqual(events,observed.filter(e=>e.t>.9&&e.t<=2.3));
  }
}
// Mid-playback changes take effect on the next frame, even at fractional rates.
{
  const {a,tape,tick}=driver();
  let time=0;
  for(const rate of [1,1.5,2,3,1]){
    a.settings.speed=rate;
    for(let i=0;i<30;i++){
      tick(1/60);time+=rate/60;near(tape.time,time);
    }
  }
}
// Starting at a settled report should protect the first step while the HUD
// changes. A manual seek (even to zero) or a highlight cancels that hold.
function report(){
  const d=driver(),{a}=d;
  a.pages.close=()=>{a.pages.current=null;};
  a.game.phase='result';a.game.replay=replay;
  a.pages.current={type:'result'};
  a.board.combat=t=>{a.board.tape=t;};
  a.board.cueOpening=C.Board.prototype.cueOpening;
  a.board.openingFrame=C.Board.prototype.openingFrame;
  a.hud.game=a.audio.scene=()=>{};
  a.replay();assert(a.review&&a.board.opening);
  return d;
}
{
  const {a,tick,events,sounds}=report();
  tick(.016);tick(.016);tick(.10);tick(.016);
  assert.equal(a.board.tape.time,0);
  assert.equal(events.length+sounds.length,0);
  for(let i=0;i<5;i++)tick(1/60);
  assert(!a.board.opening&&a.board.tape.time>0&&a.board.tape.time<=.05);
}
for(const time of [0,.9]){
  const {a,tick}=report();
  a.seekReview(time);
  assert(a.paused&&!a.board.opening);
  a.pause();tick(1/60);
  near(a.board.tape.time,time+1/60);
}
{
  const {a,tick}=report();
  a.hud.strip={kills:[{t:.9,index:0}],update(){}};
  a.watchStrike(0);
  assert(!a.paused&&!a.board.opening&&a.slow);
  tick(1/60);near(a.board.tape.time,1/120);
}
// Local slow highlights stop precisely. A saved LAN match viewed in review
// also follows the local playback clock, independent of live host time.
{
  const {stage,tape,tick}=driver({demo:true,rate:.5});
  stage.previousRate=2;stage.stopAt=.046;
  tick(.14);tick(.10);
  near(tape.time,.046);assert(stage.still);near(stage.rate,2);near(tape.backlog,0);
}
{
  const {a,tape,tick}=driver({lan:true,review:true,rate:3});
  a.hud.strip={kills:[],update(){}};
  a.reviewTab={strike:0};a.slow={rate:.5,stop:.046};
  tick(.14);near(tape.time,1/60);tick(.10);
  near(tape.time,.046);assert(a.paused);assert.equal(a.slow,null);
  near(a.settings.speed,3);near(tape.backlog,0);
}
// Pausing a live viewer must not freeze the host's countdown.
{
  const {a,tape,tick,updates}=driver({lan:true});
  tick(.14);a.pause();tick(.14);
  near(tape.time,.14);near(a.left,89.72);assert.equal(updates(),2);
  a.pause();tick(.14);near(tape.time,.28);near(a.left,89.58);
}
assert.equal(hash(),digest,'Playback mutated the recording');
console.log('Seed 422 clock OK. Per run:',observed.length,'events,',expected.length,
  'skill and',basics.length,'basic ranged sound requests. 20 local, 8 speed switches, 8 LAN schedules.',results);
