'use strict';
// No external listeners, DNS, third-party packages or wall-clock sleeps.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {once} = require('node:events');
const {createHash} = require('node:crypto');
const {createServer} = require('../lan/server.cjs');
const code = '013457';
const options = {difficulty:'normal',prepSeconds:45};
const host = '127.0.0.1';

async function room(t,opts={}) {
  let time = 1700000000000;
  const server = createServer({code,seed:191,now:()=>time,...opts});
  assert(!server.listening);
  server.listen(0,host);
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
  }));
  const {port,address} = server.address();
  assert.equal(address,host);
  const origin = 'http://'+host+':'+port;
  function request(path,{body,method=body===undefined?'GET':'POST',token,headers={},partial}={}) {
    return new Promise((resolve,reject)=>{
      const req = http.request({host,port,method,path,headers:{
        ...(token && {Authorization:'Bearer '+token}),
        ...(body!==undefined && {'Content-Type':'application/json',Origin:origin}),...headers
      }},res=>{
        const chunks = [];
        res.on('data',chunk=>chunks.push(chunk));
        res.on('error',reject);
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,data:Buffer.concat(chunks)}));
      });
      req.on('error',reject);
      const raw = typeof body==='string'?body:JSON.stringify(body);
      if (partial) {
        req.write(raw.slice(0,5));
        partial(()=>req.end(raw.slice(5)));
      } else req.end(raw);
    });
  }
  async function api(path,args,status=200) {
    const reply = await request(path,args);
    assert.equal(reply.status,status,path);
    assert.equal(reply.headers['cache-control'],'no-store');
    assert.match(reply.headers['content-type'],/^application\/json; charset=utf-8$/);
    assert(!reply.headers['access-control-allow-origin']);
    const data = JSON.parse(reply.data);
    if (status!==200) assert.deepEqual(Object.keys(data).sort(),['msg','ok']);
    return data;
  }
  const join = (name,status=200)=>api('/api/join',{body:{name,code}},status);
  const state = (token,since='',status=200)=>api('/api/state?since='+since,{token},status);
  const act = (token,action,arg,view={},arg2)=>api('/api/act',{token,body:{
    action,arg,arg2,round:view.round,phase:view.phase
  }});
  return {server,request,origin,api,join,state,act,elapse:ms=>time+=ms};
}

test('static runtime allowlist, original request paths, same-origin gate',async t=>{
  const {request,api,origin} = await room(t);
  const entry=(await request('/')).data.toString('utf8');
  const runtime=[...entry.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>'/'+m[1]);
  assert(runtime.length>0);
  for(const file of runtime)assert.equal((await request(file,{method:'HEAD'})).status,200,file);
  for (const file of ['/','/index.html?cached','/skin.css','/src/rules.js','/art/crest.svg',
    '/art/items/ink.webp','/art/heroes/arrow.webp','/vendor/three.js']) {
    const reply = await request(file);
    assert.equal(reply.status,200,file);
    assert.equal(+reply.headers['content-length'],reply.data.length);
    assert(reply.data.length>0);
    assert.equal(reply.headers['x-content-type-options'],'nosniff');
    assert.equal((await request(file,{method:'HEAD'})).data.length,0);
  }
  for (const file of ['/src/','/lan/server.cjs','/lan/table.cjs','/ENGINE.md','/tests/lan-server.cjs',
    '/vendor/THREE-LICENSE.txt','/art/','/art/a.svg.js','/src/../index.html','/art/../art/crest.svg',
    '/src/%2e%2e/src/roster.js','//src/rules.js','/src\\rules.js','/art//crest.svg',
    '/index.html%00','/index.html:stream','/../chess/index.html','/src/roster.js.map'])
    assert.equal((await request(file)).status,404,file);
  const body = {name:'本机',code};
  for (const headers of [{Origin:'null'},{Origin:origin+'x'},{Host:'invalid.test',Origin:'http://invalid.test'},
    {'Sec-Fetch-Site':'cross-site'},{Origin:'http://localhost:1'}])
    await api('/api/join',{body,headers},403);
  await api('/api/join',{body,headers:{'Content-Type':'text/plain'}},415);
  await api('/api/join',{method:'OPTIONS'},405);
  await api('/api/join',{},405);
  await api('/api/state',{body},405);
  await api('/api/missing',{},404);
});

test('bounded JSON, printable names, guess limits and header-only sessions',async t=>{
  const {join,api,elapse,state} = await room(t);
  for (const body of ['null','[]','{','',true,{}]) await api('/api/join',{body},body instanceof Object?403:400);
  await api('/api/join',{body:{code,name:'名'.repeat(2048)}},413);
  for (const name of ['','   ','123456789','<b>','x\n','\x00','\u202E','\u200B','\ud800','a"b','&lt;',123,null])
    await join(name,400);
  for (let i=0;i<10;i++) await api('/api/join',{body:{code:'000000',name:'客人'}},403);
  await join('星',429);
  elapse(60001);
  const me = await join('魔法书🦉1234');
  assert.equal(me.lobby.seat,0);
  assert.equal(me.lobby.code,code);
  assert.deepEqual(me.lobby.urls,[]);
  assert.equal(me.game,null);
  assert.match(me.token,/^[\w-]{43}$/);
  await state('invalid','',401);
  await state(undefined,'',401);
  await api('/api/state?token=invalid',{},401);
  await api('/api/act',{body:{action:'leaveRoom',token:me.token}},401);
  const latest = await state(me.token);
  assert(!JSON.stringify(latest).includes(me.token));
  assert.deepEqual(await state(me.token,latest.revision),
    {ok:true,revision:latest.revision,serverTime:latest.serverTime});
});

test('concurrent joins never exceed eight, compact seats, rotate host, revoke sessions',async t=>{
  const {join,request,state,act} = await room(t);
  const a = await join('主人');
  const replies = await Promise.all(Array.from({length:12},(_,i)=>
    request('/api/join',{body:{code,name:'玩家'+i}})));
  assert.equal(replies.filter(r=>r.status===409).length,5);
  const joined = replies.filter(r=>r.status===200).map(r=>JSON.parse(r.data))
    .sort((x,y)=>x.lobby.seat-y.lobby.seat);
  assert.equal(joined.length,7);
  assert.equal(new Set([a,...joined].map(s=>s.token)).size,8);
  const updated = await state(a.token,a.revision);
  assert(updated.lobby.host && updated.revision>a.revision);
  assert.equal(updated.lobby.names.length,8);
  for (const j of joined) assert(!JSON.stringify(updated).includes(j.token));
  assert(!(await act(joined[0].token,'startRoom',options)).ok);
  assert(!(await act(a.token,'startRoom',{...options,prepSeconds:30})).ok);
  assert(!(await act(a.token,'startRoom',{...options,difficulty:'other'})).ok);
  assert((await act(a.token,'leaveRoom')).ok);
  await state(a.token,'',401);
  assert((await state(joined[0].token)).lobby.host);
  assert.equal((await join('替补')).lobby.seat,7);
});

test('a slow request cannot act on a seat after leave and reuse',async t=>{
  const {join,api,server,act,state} = await room(t);
  const a = await join('旧');
  let flush;
  const arrived = once(server,'request');
  const delayed = api('/api/act',{token:a.token,body:{action:'leaveRoom'},partial:end=>{flush=end;}},401);
  await arrived;
  await act(a.token,'leaveRoom');
  const b = await join('新');
  flush();
  await delayed;
  assert.deepEqual((await state(b.token)).lobby.names,['新']);
});

test('deadlines precede stale checks, table seat survives lobby exits, reset retains members',async t=>{
  const calls = [];
  let starts = 0;
  const {join,state,act,elapse} = await room(t,{createTable(opts) {
    starts++;
    const until = opts.now+opts.prepSeconds*1000;
    return {
      revision:0,done:false,
      advance(time) {
        if (time>=until && !this.done) { this.done = true; this.revision++; }
      },
      act(id,action,arg,arg2,time) {
        calls.push({id,action,arg,arg2,time});
        this.revision++;
        return {ok:true,msg:'已移动',moved:true};
      },
      drop(id) { calls.push({drop:id}); this.revision++; },
      view(id) { return {name:opts.names[id],round:2,phase:this.done?'end':'prepare'}; }
    };
  }});
  const a = await join('主'), b = await join('乙'), c = await join('丙');
  const race = await Promise.all([act(a.token,'startRoom',options),act(a.token,'startRoom',options)]);
  assert.equal(starts,1);
  assert.equal(race.filter(r=>r.ok).length,1);
  assert.equal(race[0].lobby.phase,'playing');
  await join('晚到',409);
  assert(!(await act(a.token,'resetRoom')).ok);
  const view = (await state(c.token)).game;
  for (const stale of [{...view,round:1},{...view,phase:'draft'},{}]) {
    const r = await act(c.token,'move',2,stale,3);
    assert(!r.ok && !r.result.ok);
    assert.deepEqual(r.game,view);
  }
  assert.equal(calls.length,0);
  await act(b.token,'leaveRoom');
  const moved = await act(c.token,'move',2,view,3);
  assert.equal(moved.game.name,'丙');
  assert(moved.result.moved);
  assert.deepEqual(calls,[{drop:1},{id:2,action:'move',arg:2,arg2:3,time:moved.serverTime}]);
  elapse(45000);
  const stale = await act(c.token,'move',2,view,3);
  assert(!stale.ok && stale.revision>moved.revision);
  assert.equal(stale.lobby.phase,'done');
  assert.equal(stale.game.phase,'end');
  assert.equal(calls.length,2);
  assert(!(await act(c.token,'resetRoom')).ok);
  const reset = await act(a.token,'resetRoom');
  assert.equal(reset.game,null);
  assert.deepEqual(reset.lobby.names,['主','丙']);
  assert.equal((await state(c.token)).lobby.seat,1);
  assert((await act(a.token,'startRoom',options)).revision>reset.revision);
  assert.equal((await state(c.token)).game.name,'丙');
});

async function launch(t,count) {
  const r = await room(t);
  const tokens = [];
  for (let i=0;i<count;i++) tokens.push((await r.join('书友'+i)).token);
  const start = await r.act(tokens[0],'startRoom',options);
  assert(start.ok && start.game.phase==='prepare');
  assert.equal(start.game.net.deadline-start.serverTime,45000);
  return {...r,tokens,start};
}

for (const count of [1,2,3,8]) test('real table, '+count+' active seats and bot fill',async t=>{
  const {tokens,state,act,start,elapse} = await launch(t,count);
  const views = await Promise.all(tokens.map(token=>state(token)));
  for (const [i,v] of views.entries()) {
    assert.equal(v.lobby.host,i===0);
    assert.equal(v.game.players[0].name,'书友'+i);
    assert.equal(v.game.players.length,8);
    assert.equal(v.game.net.total,count);
    assert.deepEqual(v.game.pending,[]);
    for (const p of v.game.players.slice(1)) assert(!p.shop.some(Boolean));
    assert.deepEqual(v.game.pool,start.game.pool);
    assert(!tokens.some(token=>JSON.stringify(v).includes(token)));
  }
  const bad = await act(tokens[0],'buy',-1,start.game);
  assert(!bad.ok && !bad.result.ok && bad.game.phase==='prepare');
  const buy = await act(tokens[0],'buy',0,start.game);
  assert(buy.ok && buy.result.id);
  assert.equal(buy.game.players[0].shop[0],null);
  const ready = await Promise.all(tokens.map((token,i)=>act(token,'start',null,views[i].game)));
  assert(ready.every(r=>r.ok));
  assert.equal(ready.filter(r=>r.game.phase==='combat').length,1);
  const battles = await Promise.all(tokens.map(token=>state(token)));
  for (const {game:g} of battles) {
    assert.equal(g.phase,'combat');
    assert(g.replay.events.length>0);
    const mine = g.players[0].board.filter(Boolean).map(u=>u.uid).sort();
    assert.deepEqual(g.replay.fighters.filter(f=>!f.side).map(f=>f.uid).sort(),mine);
  }
  const finished = await act(tokens[0],'finish',null,battles[0].game);
  assert.equal(finished.game.phase,'result');
  if (count>1) assert.equal((await state(tokens[1])).game.phase,'combat');
  await act(tokens[0],'next',null,finished.game);
  elapse(62000);
  const updated = await state(tokens[0],finished.revision);
  assert(updated.revision>finished.revision);
  assert.equal(updated.game.round,2);
  if (count>1) {
    const dropped = await act(tokens[0],'leaveRoom');
    assert(dropped.ok && dropped.game===null && dropped.lobby.seat===-1);
    await state(tokens[0],'',401);
    const next = await state(tokens[1]);
    assert.equal(next.game.players[0].name,'书友1');
    assert.equal(next.game.net.total,count-1);
    assert(next.lobby.host);
  }
  elapse(3600000);
  const last = await state(tokens.at(-1));
  assert.equal(last.lobby.phase,'done');
  assert(last.game.rank && last.game.phase==='end');
  const reset = await act(tokens[count>1?1:0],'resetRoom');
  assert(reset.ok && reset.game===null);
  assert.equal(reset.lobby.names.length,Math.max(count-1,1));
});

// Fixed-seed snapshots, inspired by Rapier's determinism checks. Compare two
// independent HTTP rooms at the same time after different polling schedules.
// Only authenticated state is hashed. The random credentials never enter it.
test('identical snapshots after frequent polls and delayed reconnects',async t=>{
  const frequent = await launch(t,3), delayed = await launch(t,3);
  const digest = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
  const check = async () => {
    for (let i=0;i<3;i++) {
      const a = await frequent.state(frequent.tokens[i]);
      const b = await delayed.state(delayed.tokens[i]);
      assert.equal(digest(a),digest(b),'desync at '+a.game.round+' / '+a.game.phase+' / '+i);
    }
  };
  await check();
  for (const r of [frequent,delayed]) {
    const bought = await r.act(r.tokens[1],'buy',0,r.start.game);
    assert(bought.ok);
    assert((await r.act(r.tokens[1],'start',null,bought.game)).ok);
  }
  for (const duration of [45000,62000,175000,300000,3600000]) {
    let left = duration;
    while (left>0) {
      const step = Math.min(left,duration>300000?60000:7000);
      frequent.elapse(step);
      await frequent.state(frequent.tokens[0]);
      left -= step;
    }
    delayed.elapse(duration);
    await check();
  }
  assert.equal((await delayed.state(delayed.tokens[0])).lobby.phase,'done');
});

// Exercise the real CLI only with the default loopback listener and a temporary port.
// Keep the generated room code in memory instead of printing the child's output.
test('CLI starts only on loopback by default, prints a working six-digit invitation',
  {timeout:10000},async t=>{
    const {spawn} = require('node:child_process');
    const {createInterface} = require('node:readline');
    const child = spawn(process.execPath,[require.resolve('../lan/server.cjs'),'--port','0'],
      {stdio:['ignore','pipe','pipe'],windowsHide:true});
    const closed = once(child,'close');
    t.after(async ()=>{
      if (child.exitCode===null) child.kill();
      await closed;
    });
    const lines = createInterface({input:child.stdout});
    let found, onlyLocal = false;
    for await (const line of lines) {
      if (line.includes('127.0.0.1')) found = /http:\/\/127\.0\.0\.1:(\d+)\/#(\d{6})$/.exec(line);
      if (line.includes('仅本机')) onlyLocal = true;
      if (line.includes('Ctrl+C')) break;
    }
    assert(found && onlyLocal);
    const url = 'http://127.0.0.1:'+found[1];
    const response = await fetch(url+'/api/join',{method:'POST',headers:{
      'Content-Type':'application/json; charset=utf-8',Origin:url
    },body:JSON.stringify({name:'房主',code:found[2]})});
    const data = await response.json();
    assert(response.ok && data.lobby.host && data.lobby.urls.length===0);
    const start = await fetch(url+'/api/act',{method:'POST',headers:{
      'Content-Type':'application/json',Origin:url,Authorization:'Bearer '+data.token
    },body:JSON.stringify({action:'startRoom',arg:options})});
    assert(start.ok && (await start.json()).game.phase==='prepare');
  });
