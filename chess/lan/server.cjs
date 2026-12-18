'use strict';
// Optional local room. Requiring this module opens no ports and loads no game state.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {randomBytes, randomInt} = require('node:crypto');
const {parseArgs} = require('node:util');

const ROOT = fs.realpathSync.native(path.join(__dirname, '..'));
const MAX_BODY = 4096;
const newCode = () => String(randomInt(1_000_000)).padStart(6,'0');
const normalizeIP = ip => (ip || '').replace(/^::ffff:/,'');
const local = ip => ip === '127.0.0.1' || ip === '::1';
const privateV4 = ip => /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip);
const allowedIP = ip => local(ip) || privateV4(ip);

function invitations(address, code) {
  if (local(normalizeIP(address.address))) return [];
  const addresses = Object.values(os.networkInterfaces()).flat()
    .filter(n => n && !n.internal && n.family === 'IPv4' && privateV4(n.address))
    .filter(n => ['0.0.0.0','::',n.address].includes(address.address))
    .map(n => 'http://'+n.address+':'+address.port+'/#'+code);
  return Array.from(new Set(addresses));
}

// Use the actual socket endpoint, never a forwarded IP or an arbitrary Host.
// Browsers supply Origin on POST. Non-browser JSON clients may omit it.
function trusted(req) {
  const ip = normalizeIP(req.socket.localAddress);
  if (!allowedIP(ip) || !allowedIP(normalizeIP(req.socket.remoteAddress))) return false;
  const port = req.socket.localPort;
  const host = req.headers.host?.toLowerCase();
  const names = [ip==='::1' ? '[::1]' : ip];
  if (local(ip)) names.push('localhost');
  if (!names.some(n => host===n+':'+port || (port===80 && host===n))) return false;
  const origin = req.headers.origin, site = req.headers['sec-fetch-site'];
  if (origin!==undefined && origin!=='http://'+host) return false;
  const invitation = req.method==='GET' && (req.url==='/' || req.url==='/index.html') &&
    req.headers['sec-fetch-mode']==='navigate' && req.headers['sec-fetch-dest']==='document';
  return invitation || site===undefined || site==='same-origin' || site==='none';
}

function json(res,data,status=200) {
  const body = JSON.stringify(data);
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',
    'Content-Length':Buffer.byteLength(body),'Cache-Control':'no-store'});
  res.end(body);
}
const fail = msg => ({ok:false,msg});
const success = msg => ({ok:true,msg});
const error = (res,status,msg) => json(res,fail(msg),status);
const object = value => value!==null && typeof value==='object' && !Array.isArray(value);
const bearer = req => /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization)?.[1];

function readBody(req) {
  return new Promise(resolve => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size>MAX_BODY) resolve({status:413,msg:'请求内容过长'});
      else chunks.push(chunk);
    });
    req.on('error',()=>resolve({status:400,msg:'请求已中断'}));
    req.on('end',()=>{
      if (size>MAX_BODY) return;
      try {
        const value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
        if (object(value)) return resolve({value});
      } catch { /* Invalid UTF-8 or incomplete JSON. */ }
      resolve({status:400,msg:'需要有效的 JSON 对象'});
    });
  });
}

const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml'};
const files = new Set(['/index.html','/skin.css','/pages.css','/room.css','/story.css','/margins.css','/guidance.css','/theatre.css','/vendor/three.js']);
async function serve(req,res,route) {
  if (route==='/') route='/index.html';
  // Match the original, undecoded path. No relative components, escapes,
  // alternate separators, drive names or implicit directory index lookup.
  if (!files.has(route) && !/^\/src\/[\w-]+\.js$/.test(route) &&
      !/^\/art\/(?:[\w-]+\/)*[\w-]+\.(?:webp|svg)$/.test(route))
    return error(res,404,'资源不存在');
  const filename = path.join(ROOT,route.slice(1));
  try {
    const real = await fs.promises.realpath(filename);
    if (real!==filename) return error(res,404,'资源不存在');
    const stat = await fs.promises.stat(real);
    if (!stat.isFile()) return error(res,404,'资源不存在');
    res.writeHead(200,{'Content-Type':types[path.extname(real)],'Content-Length':stat.size,
      'Cache-Control':'no-cache'});
    if (req.method==='HEAD') return res.end();
    const file = fs.createReadStream(real);
    file.on('error',()=>res.destroy());
    res.on('close',()=>file.destroy());
    file.pipe(res);
  } catch {
    error(res,404,'资源不存在');
  }
}

function createServer({code=newCode(), seed, now=Date.now,
  createTable=options=>require('./table.cjs').createTable(options)}={}) {
  if (typeof code!=='string' || !/^\d{6}$/.test(code)) throw new TypeError('房间码应为六位数字');
  const sessions = new Map(), members = [], attempts = new Map();
  let table = null, revision = 0, tableRevision, urls = [], games = 0, clock = 0;
  let difficulty = 'normal', prepSeconds = 60;

  function sync() {
    if (table && table.revision!==tableRevision) {
      // A delayed poll may consume several deadlines in one call.
      revision += table.revision - tableRevision;
      tableRevision = table.revision;
    }
  }
  function snapshot(member,time,since) {
    const data = {ok:true,revision,serverTime:time};
    if (since===String(revision)) return data;
    const seat = members.indexOf(member);
    data.lobby = {code,host:seat===0,seat,names:members.map(m=>m.name),urls,difficulty,prepSeconds,
      phase:!table?'lobby':table.done?'done':'playing'};
    data.game = table && seat>=0 ? table.view(member.tableSeat) : null;
    return data;
  }

  function join(res,ip,body,time) {
    // Limit failed guesses per peer. Keep a bounded number of records and
    // never log room codes, session tokens, names or request bodies.
    const prior = attempts.get(ip);
    if (prior && prior.until>time && prior.count>=10)
      return error(res,429,'尝试过多，请稍后再试');
    if (body.code!==code) {
      if (prior && prior.until>time) prior.count++;
      else {
        if (attempts.size>=256) attempts.delete(attempts.keys().next().value);
        attempts.set(ip,{count:1,until:time+60000});
      }
      return error(res,403,'房间码不正确');
    }
    attempts.delete(ip);
    if (!members.length && !local(ip)) return error(res,403,'请等待房主先从本机加入');
    if (table) return error(res,409,'本局已开始，请等待房主重开');
    if (members.length>=8) return error(res,409,'房间已满');
    const name = typeof body.name==='string' ? body.name.normalize('NFC').trim() : '';
    if (!name || [...name].length>8 || /[\p{C}\p{Zl}\p{Zp}<>&"'\x60]/u.test(body.name) ||
        !/[\p{L}\p{N}\p{S}\p{P}]/u.test(name))
      return error(res,400,'昵称须为 1 至 8 个可见字符，不含标记');
    const token = randomBytes(32).toString('base64url');
    const member = {name};
    sessions.set(token,member);
    members.push(member);
    revision++;
    json(res,{...snapshot(member,time),token,msg:'已加入好友房'});
  }

  function action(member,token,body,time) {
    const {action,arg,arg2} = body;
    if (action==='leaveRoom') {
      if (table && !table.done) table.drop(member.tableSeat,time);
      sessions.delete(token);
      members.splice(members.indexOf(member),1);
      if (!members.length) table = null;
      revision++;
      return success('已离开好友房');
    }
    if (action==='startRoom' || action==='resetRoom') {
      if (member!==members[0]) return fail('只有房主可以操作');
      if (action==='resetRoom') {
        if (!table?.done) return fail('对局尚未结束');
        table = null;
        revision++;
        return success('已返回好友房');
      }
      if (table) return fail('对局已经开始');
      if (!object(arg) || !['easy','normal','hard'].includes(arg.difficulty) ||
          ![45,60,90].includes(arg.prepSeconds)) return fail('请选择有效的难度与备战时长');
      const battleSeed = seed===undefined ? randomInt(2 ** 32) : (seed+games)>>>0;
      table = createTable({seed:battleSeed,difficulty:arg.difficulty,prepSeconds:arg.prepSeconds,
        names:members.map(m=>m.name),now:time});
      // Lobby order closes up on leave, but a running table's indices never move.
      members.forEach((m,i)=>{ m.tableSeat = i; });
      tableRevision = table.revision;
      difficulty = arg.difficulty;
      prepSeconds = arg.prepSeconds;
      games++;
      revision++;
      return success('对局开始');
    }
    if (!table) return fail('请等待房主开始对局');
    const view = table.view(member.tableSeat);
    if (!Number.isInteger(body.round) || body.round!==view.round || body.phase!==view.phase)
      return fail('回合或阶段已更新，请重新操作');
    if (typeof action!=='string' || action.length>32 ||
        [arg,arg2].some(n=>n!=null && !Number.isSafeInteger(n))) return fail('操作参数无效');
    return table.act(member.tableSeat,action,arg,arg2,time);
  }

  // A complete request is the unit of work. No await between checking a seat,
  // advancing deadlines, applying a command and serializing the recipient view.
  function dispatch(req,res,route,query,body) {
    const time = clock = Math.max(clock,now());
    if (route==='/api/join') return join(res,normalizeIP(req.socket.remoteAddress),body,time);
    const token = bearer(req);
    const member = sessions.get(token);
    if (!member) return error(res,401,'席位已失效，请重新加入');
    if (table && !table.done) table.advance(time);
    sync();
    if (route==='/api/state')
      return json(res,snapshot(member,time,new URLSearchParams(query).get('since')));
    const result = action(member,token,body,time);
    sync();
    json(res,{...snapshot(member,time),ok:result.ok,msg:result.msg || '',result});
  }

  async function handle(req,res) {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (!trusted(req)) return error(res,403,'请使用房主提供的本机或局域网地址');
    const [route,query] = req.url.split('?',2);
    const post = route==='/api/join' || route==='/api/act';
    if (!post && route!=='/api/state') {
      if (req.method!=='GET' && req.method!=='HEAD') return error(res,405,'请求方式不支持');
      return serve(req,res,route);
    }
    if (req.method!==(post?'POST':'GET')) return error(res,405,'请求方式不支持');
    if (!post) return dispatch(req,res,route,query);
    if (route==='/api/act' && !sessions.has(bearer(req)))
      return error(res,401,'席位已失效，请重新加入');
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return error(res,415,'请使用 JSON 格式');
    if (+req.headers['content-length']>MAX_BODY) {
      res.setHeader('Connection','close');
      return error(res,413,'请求内容过长');
    }
    const body = await readBody(req);
    if (body.status) return error(res,body.status,body.msg);
    return dispatch(req,res,route,query,body.value);
  }
  const server = http.createServer({requestTimeout:15000,headersTimeout:10000},(req,res)=>{
    handle(req,res).catch(()=>{
      if (!res.headersSent) error(res,500,'房间处理失败，请刷新后重试');
      else res.destroy();
    });
  });
  server.on('listening',()=>{ urls = invitations(server.address(),code); });
  return server;
}

function main() {
  const {values} = parseArgs({options:{lan:{type:'boolean'},open:{type:'boolean'},port:{type:'string',default:'47637'}}});
  const port = Number(values.port);
  if (!/^\d{1,5}$/.test(values.port) || port>65535) throw new Error('port');
  const code = newCode(), server = createServer({code});
  server.on('error',err=>{
    console.error(err.code==='EADDRINUSE'?'端口已占用，请关闭旧房间或更换端口。':'启动好友房失败。');
    process.exitCode = 1;
  });
  server.listen(port,values.lan?'0.0.0.0':'127.0.0.1',()=>{
    const address = server.address();
    console.log('绝不认书 · 水浒卷 · 好友房    房间码 '+code);
    console.log('房主请先在本机加入  http://127.0.0.1:'+address.port+'/#'+code);
    if (!values.lan) console.log('仅本机访问。使用 --lan 可在可信的私人局域网开房。');
    else {
      const links = invitations(address,code);
      console.log('仅向可信局域网内的好友分享邀请链接。房主加入后再邀请好友。');
      if (!links.length) console.log('未找到可用的局域网 IPv4 地址。');
      for (const link of links) console.log('好友加入  '+link);
    }
    console.log('按 Ctrl+C 关闭好友房。');
    if (values.open && process.platform==='win32') {
      const url='http://127.0.0.1:'+address.port+'/#'+code;
      const browser=require('node:child_process').spawn('explorer.exe',[url],{stdio:'ignore',detached:true});
      browser.on('error',()=>console.log('请打开 '+url));
      browser.unref();
    }
  });
}

module.exports = {createServer};
if (require.main===module) {
  try { main(); }
  catch { console.error('用法  node lan/server.cjs [--lan] [--port 47637] [--open]'); process.exitCode=1; }
}
