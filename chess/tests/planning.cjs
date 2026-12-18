/* Local planning can be retried without changing the shared pool, RNG or outcome. */
'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
for(const name of ['roster','rules','combat','league','story','campaign','planning'])require('../src/'+name+'.js');
const C=globalThis.Folio;
function begin(story=false,seed=7){
  const g=story?C.newCampaign({seed}):C.newGame({seed});
  if(story)assert(C.campaignAct(g,'skip').ok);
  assert.equal(g.phase,'prepare');
  return g;
}
const valid=g=>g.campaign?C.validCampaign(g):C.validGame(g);
function run(log,g,...args){
  const r=log.act(g,...args);
  assert.equal(r.ok,true,[args.join(' '),r.msg].join(' / '));
  return r;
}
for(const story of [false,true])test((story?'campaign':'league')+' · reverse a whole preparation, then replay it',()=>{
  const g=begin(story),log=new C.PlanHistory(),snap=[];
  const sequence=[['buy',0],['equip',0,28],['buy',1],['equip',0,3],['move',3,5],
    ['sell',5],['buy',3],['deploy'],['xp'],['lock']];
  for(const step of sequence){
    snap.push(structuredClone(g));
    run(log,g,...step);
    assert(valid(g));
  }
  const done=structuredClone(g);
  assert(!log.act(g,'buy',0).ok);
  assert(!log.act(g,'equip',999,3).ok);
  assert.equal(log.steps.length,snap.length);
  while(snap.length){
    run(log,g,'undo');
    assert.deepEqual(g,snap.pop());
    assert(valid(JSON.parse(JSON.stringify(g))));
  }
  assert(!log.act(g,'undo').ok);
  for(const step of sequence)run(log,g,...step);
  assert.deepEqual(g,done);
  run(log,g,'start');
  assert(!log.act(g,'undo').ok);
  run(new C.PlanHistory(),done,'start');
  assert.deepEqual(g,done);
});
test('a full bench, chained three-star upgrade and excess returned shop stock',()=>{
  const g=begin(),p=g.players[0],log=new C.PlanHistory();
  const unit=(id,star,items=[])=>({uid:'u'+(++g.serial),id,star,items});
  p.board[3].star=2;
  p.bench=[unit('oak',2,['quill']),unit('oak',1),unit('oak',1,['ink']),
    ...['arrow','frost','rime','solar','sage','tusk'].map(id=>unit(id,1))];
  const before=structuredClone(g);
  const r=run(log,g,'buy',0);
  assert.equal(r.merged.star,3);assert.equal(p.shop[1],null);
  assert.equal(g.pool.oak,before.pool.oak+1);
  assert.equal(p.bench.length,9);
  run(log,g,'undo');assert.deepEqual(g,before);
});
test('successful rolls, session boundaries and the LAN authority prevent stale undo',()=>{
  const g=begin(),log=new C.PlanHistory();
  for(let i=0;i<21;i++)run(log,g,'lock');
  assert.equal(log.steps.length,20);
  for(let i=0;i<20;i++)run(log,g,'undo');
  assert(!log.act(g,'undo').ok);assert(g.players[0].locked);
  run(log,g,'buy',0);run(log,g,'roll');
  assert(!log.act(g,'undo').ok);
  run(log,g,'combine',0,1);
  run(log,g,'undo');assert.deepEqual(g.players[0].bag,['ink','quill']);
  run(log,g,'lock');
  assert(!log.act(structuredClone(g),'undo').ok);
  run(log,g,'lock');
  const net={...g,net:{waiting:false}},snapshot=structuredClone(net);
  assert(!log.act(net,'undo').ok);assert.deepEqual(net,snapshot);
  log.clear();assert(!log.act(g,'undo').ok);
});
test('hover previews count unique heroes, swapped synergies, capacity and bag combinations',()=>{
  const g=begin(),log=new C.PlanHistory(),p=g.players[0];
  run(log,g,'buy',3);
  const before=structuredClone(g);
  assert(C.deployment(p,28,7).bad);
  assert.equal(C.deployment(p,28,28),null);
  assert.equal(C.deployment(p,28,100),null);
  assert.deepEqual(C.deployment(p,28,25).changes,[{id:'grove',from:2,to:3}]);
  assert.deepEqual(C.deployment(p,23,28).changes,[]);
  assert.deepEqual(C.deployment(p,23,29).changes,[{id:'grove',from:2,to:1}]);
  assert.deepEqual(C.bondChanges(p.board,[...p.board,{id:'arrow'}]),[]);
  assert.deepEqual(g,before);
  run(log,g,'equip',0,23);const q=C.equipPreview(p,0,23);
  assert.equal(q.combined,true);assert.equal(q.item,'firepen');
  assert.equal(C.equipPreview(p,0,1).ok,false);
  run(log,g,'undo');assert.deepEqual(g,before);
});
test('victory forecasts agree with campaign and league settlement, including streaks and retry compensation',()=>{
  let fights=0;
  for(const story of [true,false]){
    for(const seed of [5,11,91]){
      const log=new C.PlanHistory(),g=begin(story,seed);
      if(!story){
        for(let i=0;i<28&&g.phase!=='end';i++){
          if(['augment','draft'].includes(g.phase))run(log,g,'pick',0);
          const f=C.projection(g);
          run(log,g,'start');run(log,g,'finish');
          assert.equal(g.result.income,g.result.win?f.total:g.result.draw?f.draw:f.loss);
          fights++;run(log,g,'next');
        }
      }else{
        for(const streak of [0,1,3,5,8]){
          const copy=structuredClone(g);copy.players[0].streak=streak;
          const f=C.projection(copy);
          assert.equal(f.total,8+Math.min(3,Math.floor((streak+1)/2)));
          run(log,copy,'start');run(log,copy,'finish');fights++;
          assert.equal(copy.result.income,copy.result.win?f.total:f.loss);
        }
        const p=g.players[0];p.gold=2;g.round=3;
        assert.equal(C.projection(g).reward,5);assert.equal(C.projection(g).loss,6);
        run(log,g,'sell',3);run(log,g,'sell',23);p.gold=2;
        const f=C.projection(g);
        run(log,g,'start');run(log,g,'finish');
        assert.equal(g.result.win,false);assert.equal(g.result.income,f.loss);fights++;
      }
    }
  }
  assert(fights>24);
});
