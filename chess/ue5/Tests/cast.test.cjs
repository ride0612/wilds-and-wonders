// Compare the shipped C++ pose/skin decoder (without Unreal headers or
// renderer) to the live Water Margin rigs. Requires Node and a C++20 compiler.
// node chess/ue5/Tests/cast.test.cjs [--detail] [wolf moon ...]
// By default check the standard pack and all installed close-up models.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { exportCast, nativeFigure, snapshot, vertex, joints, content, scratch, ue } = require('../Tools/export-cast.cjs');
const verify = require('../../tools/views.cjs');
require('../../src/rules.js');
const T = globalThis.THREE, F = globalThis.Folio;
const requested = process.argv.slice(2).filter(x => x!=='--detail');
const ids = requested.length ? requested : F.ids;
const detailOnly = process.argv.includes('--detail');
const roster = ids.flatMap(id => {
  const items = detailOnly ? [] : [{id,detail:false}];
  if(detailOnly || fs.existsSync(path.join(content,'Detail',id+'.cast'))) items.push({id,detail:true});
  return items;
});
verify(ids);
fs.mkdirSync(scratch,{recursive:true});

const src = path.join(__dirname,'../Source/Shuihu/ShuihuCast');
const h = fs.readFileSync(src+'.h','utf8');
const cpp = fs.readFileSync(src+'.cpp','utf8');
const brush = fs.readFileSync(path.join(__dirname,'../Source/Shuihu/ShuihuTrail.cpp'),'utf8');
const trail = brush.slice(brush.indexOf('#include <algorithm>'),brush.indexOf('// namespace Shuihu::Brushwork'));
const pose = h.slice(h.indexOf('struct FPose'),h.indexOf('struct FEdge'));
const core = cpp.slice(cpp.indexOf('#include <algorithm>'),cpp.indexOf('// namespace Shuihu::CastMotion'));
const fields = [...pose.matchAll(/\b([A-Z]\w+)\s*=\s*(-?\d+)/g)]
    .map(([,key,value]) => [key[0].toLowerCase()+key.slice(1), Number(value)]);
assert.equal(fields.length,20);
const cases = [{}];
for(const action of ['attack','cast']) {
  for(const t of [0,.042,.153,.246,.284,.369,.38,.412,.432,.439,.447,.45,.486,.56,.641,.739,.863,.954,1]) {
    cases.push({[action]:t});
  }
}
for(let i=0; i<=20; i++) {
  const u = i/20;
  cases.push(
    {walk:1, stridePhase:u*Math.PI*2},
    {dead:u}, {win:u,time:u*2.1,seed:.47},
    {attack:u, time:3+u, seed:7, walk:1-u, stridePhase:u*7.4,
      hit:1-u,hitSide:.45,hitBack:.72,hitLag:u,turn:.7-u,air:.45*u,land:.4*(1-u)},
    {cast:u, dead:Math.max(0,u-.17), cutPhase:.2, actionWeight:1-u,
      chain:.73,exchange:-.61,hit:.43,hitLag:.71,hitSide:-.5,hitBack:-.33}
  );
}
// Exercise both sides of the nine-on-nine opener at the actual UE track
// sampling rate. Include the landing compression and the first follow-up.
const {exhibition} = require('../Content/Folio/Rules/server.cjs');
const replay = exhibition(9).replay;
const tape = new F.Tape(replay);
const leaps = replay.events.filter(e=>e.type==='move' && e.jump && e.t===0);
assert.deepEqual(leaps.map(e=>tape.units.get(e.uid).id).sort(),['swift','thorn']);
for(const e of leaps) {
  const unit = tape.units.get(e.uid);
  for(let n=0;n<=Math.round((e.duration+.2)*60);n++) {
    const time = e.t+n/60;
    const f = tape.motionAt(unit,time);
    cases.push({...f, u:undefined, time, seed:unit.seed, cast:f.poseCast??f.cast,
      dead:f.dying, hit:f.hitImpulse});
  }
}
cases.push({cast:.45},{attack:.38},{turn:1,walk:1,stridePhase:4},
          ...[.647,.662,.679,.695,.726].map(t => ({time:t*2*Math.PI/2.64})),{});
const poses = new Float32Array(cases.flatMap(test => fields.map(([name,fallback]) => test[name] ?? fallback)));
fs.writeFileSync(path.join(scratch,'cases.bin'),Buffer.from(poses.buffer));

const driver = `
#include <fstream>
#include <iostream>
#include <iterator>
#include <chrono>
#include <cassert>

static void checkTrail(const Shuihu::CastMotion::Rig& rig,const char* name,bool melee) {
    using namespace Shuihu;
    using namespace Shuihu::Brushwork;
    using namespace Shuihu::CastMotion;
    const auto kind = weapon(name);
    assert((kind!=Kind::None)==melee);
    if (!melee) return;
    for (const bool strong:{false,true}) for(int level=0;level<3;++level) {
        const auto b=budget(level);
        int indices=0;
        topology(b,0,[&](int a,int m,int c){
            assert(a>=0 && m>=0 && c>=0 && std::max({a,m,c})<b.vertices());
            indices+=3;
        });
        assert(indices==b.indices());
        History track;
        track.style.set(kind,0xff8844u,level%2);
        float peak=0;
        const int frames=level==0?30:level==1?60:144;
        const int samples=frames<75?((75+frames-1)/frames)*frames:frames;
        FPose pose;
        Knot edges[2]{};
        Skin skin;
        Bones bones;
        for(int k=0;k<=samples;++k) {
            pose.Time=static_cast<float>(k)/static_cast<float>(samples);
            const float t=pose.Time, hit=strong?.35f:.2f, duration=strong?.6f:.35f;
            const float phase=t<hit?.45f*t/hit:t<duration?.45f+.55f*(t-hit)/(duration-hit):-1;
            if (strong) pose.Cast=phase; else pose.Attack=phase;
            animate(rig,pose,bones);
            skin.solve(rig,bones);
            for(int i=0;i<rig.edges;++i) {
                const auto& edge=rig.sockets[i];
                auto at=[&](V q){const V p=skin.socket(edge.bone,q)*80;return Vec{p.x,p.y,p.z};};
                edges[i]={at(edge.guard),at(edge.tip),0,0};
            }
            assert(track.sample(pose,edges,rig.edges));
            assert(!track.sample(pose,edges,rig.edges));
            for(int i=0;i<rig.edges;++i) {
                const auto& s=track.strokes[i];
                if(!s.alive(t)) continue;
                assert(t<duration+.24f);
                int j=0;
                paint(s,track.style,i,t,b,[&](Vec p,Vec color,float alpha){
                    assert(p.length()<500 && color.length()<1.74f && alpha>=0 && alpha<=1);
                    if(j==b.steps*Lanes+6) assert((p-s.points[s.count-1].tip).length()<1.1f);
                    peak=std::max(peak,alpha);
                    ++j;
                });
                assert(j==b.vertices());
            }
        }
        assert((strong && kind==Kind::Dart)?peak==0:peak>.18f);
        // Interrupted windups, back-seeks and teleports cannot bridge two poses.
        pose=FPose{};pose.Attack=.24f;pose.Time=.1f;
        assert(track.sample(pose,edges,rig.edges));
        pose.Time+=.01f;edges[0].tip.x+=10;
        assert(track.sample(pose,edges,rig.edges) && track.strokes[0].alive(pose.Time));
        pose.Time+=.01f;pose.ActionWeight=.9f;
        assert(track.sample(pose,edges,rig.edges) && !track.strokes[0].alive(pose.Time+.09f));
        pose.Time=.08f;pose.ActionWeight=1;
        assert(track.sample(pose,edges,rig.edges) && !track.strokes[0].alive(pose.Time));
        pose.Time+=.01f;edges[0].tip.x+=350;
        assert(track.sample(pose,edges,rig.edges) && !track.strokes[0].alive(pose.Time));
    }
}

int main(int argc, char** argv) {
    if(argc!=4) return 2;
    using namespace Shuihu;
    using namespace Shuihu::CastMotion;
    static_assert(sizeof(FPose)==${fields.length}*sizeof(float));
    static_assert(sizeof(V)==3*sizeof(float));
    std::ifstream source(argv[1],std::ios::binary);
    std::vector<Byte> bytes{std::istreambuf_iterator<char>(source),{}};
    Rig rig;
    if (!rig.load(bytes.data(),bytes.size(),argv[2])) return 3;
    if (rig.adult) {
        const bool changing=(rig.has[Shaft] && rig.hero!=Oak) || rig.has[Draw];
        if (changing || rig.detail) assert(rig.has[IndexL] && rig.has[FingersL] && rig.has[ThumbL]);
        if (rig.detail) assert(rig.has[IndexR] && rig.has[FingersR] && rig.has[ThumbR]);
        Bones pose;
        Skin skin;
        animate(rig,FPose{},pose);
        skin.solve(rig,pose);
        // An ankle target alone cannot reveal a floating or buried sole.
        for (const Byte foot:{FootL,FootR}) {
            float z=10;
            for(const auto &point:rig.points) if (point.links[0]==foot) {
                V p,n;
                skin.deform(point,p,n);
                z=std::min(z,p.z);
            }
            assert(std::abs(z)<.00008f);
        }
        // The old standing blend picked the opposite quaternion arc in
        // the middle of Li Kui's turn. Compare the actual posed axes,
        // including the reflected bow, with 240 intervals per action.
        for(int clip=0;clip<5;clip++) {
            Skin previous;
            for(int frame=0;frame<=240;frame++) {
                FPose p;
                p.Time=static_cast<float>(frame)/240.f;
                if(clip==0) p.Attack=p.Time;
                if(clip==1) p.Cast=p.Time;
                if(clip==2) p.Dead=p.Time;
                if(clip==3) p.Win=p.Time;
                if(clip==4) {p.Walk=p.Time;p.StridePhase=Tau*p.Time;}
                animate(rig,p,pose);
                skin.solve(rig,pose);
                if(frame)for(const Byte key:{Hips,Head,UpperArmR,UpperArmL,ForearmR,ForearmL,
                                             PalmR,PalmL,FootR,FootL,Shaft}) {
                    if(!rig.has[key]) continue;
                    const auto &a=skin.frames[key].axes,&b=previous.frames[key].axes;
                    assert(a.x.unit().dot(b.x.unit())>.974f && a.y.unit().dot(b.y.unit())>.974f &&
                           a.z.unit().dot(b.z.unit())>.974f);
                }
                previous=skin;
            }
        }
    }
    if (rig.detail) {
        assert(rig.has[Lids] && rig.has[Brows]);
        for(const auto joint:{Lids,Brows}) {
            size_t influenced=0;
            for (const auto& p:rig.points) {
                for (int i=0;i<4;++i) if (p.links[i]==joint && p.weights[i]>0) ++influenced;
            }
            assert(influenced>0 && rig.parents[joint]==Head);
        }
        Bones facial;
        FPose sample;
        sample.Time=.679f*Tau/2.64f;
        animate(rig,sample,facial);
        assert(facial[Lids].s.y<.04f);
        sample.Time=0;
        sample.Attack=.45f;
        animate(rig,sample,facial);
        assert(facial[Lids].s.y>.99f && facial[Brows].p.y<-.003f);
        sample.Attack=-1;
        sample.Hit=1;
        animate(rig,sample,facial);
        assert(facial[Lids].s.y<.04f);
        sample.Hit=0;
        animate(rig,sample,facial);
        assert(facial[Lids].s.y==1 && facial[Brows].s.x==1);
        // Exercise a real 32-bit index even when every current mesh happens
        // to use fewer than 65,536 distinct positions.
        if (rig.points.size()<=65536) {
            const size_t header=28u+(rig.adult?26u:14u)*rig.count+25u*rig.edges;
            const size_t stride=rig.adult?38u:37u;
            const UInt count=65537, latest=count-1;
            std::vector<Byte> large(bytes.begin(),bytes.begin()+header);
            std::memcpy(large.data()+16,&count,sizeof(count));
            large.resize(header+stride*count);
            for(UInt i=0;i<count;++i)
                std::memcpy(large.data()+header+stride*i,bytes.data()+header,stride);
            large.insert(large.end(),bytes.begin()+header+stride*rig.points.size(),bytes.end());
            std::memcpy(large.data()+large.size()-4,&latest,4);
            Rig expanded;
            assert(expanded.load(large.data(),large.size(),argv[2]) && expanded.indices.back()==latest);
        }
    }
    checkTrail(rig,argv[2],argv[3][0]=='1');
    if (Rig{}.load(bytes.data(),bytes.size()-1,argv[2]) ||
        Rig{}.load(bytes.data(),bytes.size(),"other")) return 4;
    bytes.back()=255;
    if (Rig{}.load(bytes.data(),bytes.size(),argv[2])) return 5;
    std::ifstream poses("cases.bin",std::ios::binary);
    std::ofstream out("poses.bin",std::ios::binary);
    auto emit = [&](V v) {out.write(reinterpret_cast<const char*>(&v),sizeof(v));};
    FPose pose;
    Bones bones;
    Skin skin;
    while (poses.read(reinterpret_cast<char*>(&pose),sizeof(pose))) {
        animate(rig,pose,bones);
        skin.solve(rig,bones);
        for (const auto& f: skin.frames) {
            emit(f.origin); emit(f.axes.x); emit(f.axes.y); emit(f.axes.z);
        }
        for (const Byte foot:{FootR,FootL}) emit(skin.socket(foot,{0.f,-.022f,-.018f}));
        for (int i=0; i<rig.edges; ++i) {
            const auto& e = rig.sockets[i];
            emit(skin.socket(e.bone,e.guard)); emit(skin.socket(e.bone,e.tip));
        }
        for (size_t i=0; i<rig.points.size(); i+=97) {
            V p,n; skin.deform(rig.points[i],p,n); emit(p); emit(n);
        }
    }
    const auto start = std::chrono::steady_clock::now();
    float checksum=0;
    for (int i=0; i<100; ++i) {
        pose.Cast=.01f*static_cast<float>(i);
        animate(rig,pose,bones);
        skin.solve(rig,bones);
        for (const auto& point: rig.points) {
            V p,n; skin.deform(point,p,n); checksum+=p.z+n.z;
        }
    }
    const auto us = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now()-start);
    if (!std::isfinite(checksum)) return 6;
    std::cout<<us.count()/100.;
    return out.good()?0:7;
}
`;
fs.writeFileSync(path.join(scratch,'solver.cpp'), 'namespace Shuihu {\n'+pose+'}\n'+core+'\n'+trail+driver);
const windows = process.platform==='win32';
const exe = path.join(scratch,windows?'solver.exe':'solver');
const run = (cmd,args) => cp.execFileSync(cmd,args,{cwd:scratch,encoding:'utf8'}).trim();
if(windows) {
  const vswhere = path.join(process.env['ProgramFiles(x86)'],'Microsoft Visual Studio','Installer','vswhere.exe');
  const vs = run(vswhere,['-latest','-products','*','-requires','Microsoft.VisualStudio.Component.VC.Tools.x86.x64','-property','installationPath']);
  const vcvars = path.join(vs,'VC','Auxiliary','Build','vcvars64.bat');
  assert(fs.existsSync(vcvars),'MSVC x64 tools required');
  fs.writeFileSync(path.join(scratch,'solver.cmd'), '@echo off\r\ncall "%FOLIO_VCVARS%" >nul || exit /b 1\r\ncl /nologo /std:c++20 /utf-8 /W4 /WX /EHsc /O2 solver.cpp\r\n');
  cp.execFileSync('cmd.exe',['/d','/c','solver.cmd'],{cwd:scratch,stdio:'inherit',env:{...process.env,FOLIO_VCVARS:vcvars}});
} else {
  run(process.env.CXX||'c++',['-std=c++20','-O2','-Wall','-Wextra','-o','solver','solver.cpp']);
}

const maxima = {bones:0, skins:0, normals:0, edges:0, grip:0, nock:0, soles:0, heels:0};
let vertices=0, triangles=0, traces=0;
for(const {id,detail} of roster) {
  const asset=exportCast(id,{check:true,detail});
  vertices+=asset.vertices;
  triangles+=asset.triangles;
  if(F.heroes[id].range===1) traces+=6;
  const file = path.join(content,detail?'Detail':'',id+'.cast');
  const micros = Number(run(exe,[file,id,F.heroes[id].range===1?'1':'0']));
  const bin = fs.readFileSync(path.join(scratch,'poses.bin'));
  const rig = nativeFigure(id,detail), mesh = rig.root.children[0];
  const count = mesh.geometry.attributes.position.count;
  const edgeCount = rig.edges.length;
  const stride = joints.length*12 + 6 + edgeCount*6 + Math.ceil(count/97)*6;
  assert.equal(bin.length,4*stride*cases.length,id+' native sample size');
  const values = new Float32Array(bin.buffer,bin.byteOffset,bin.byteLength/4);
  let cursor = 0;
  function compare(expected,type,limit,k,label) {
    for(const value of expected) {
      const got = values[cursor++];
      const error = Math.abs(value-got);
      maxima[type] = Math.max(maxima[type],error);
      if(!(error < limit)) {
        assert.fail(id+' '+type+' '+label+' pose '+k+' '+JSON.stringify(cases[k])+
            ' expected '+value+' actual '+got+' error '+error);
      }
    }
  }
  const parts = new Map(mesh.skeleton.bones.map(b => [b.name,b]));
  const vector = index => new T.Vector3().fromArray(values,index);
  for(let k=0; k<cases.length; k++) {
    const input = Object.fromEntries(fields.map(([key],i) => [key,poses[k*fields.length+i]]));
    const sample = snapshot(rig,input);
    const start = cursor, scale = mesh.scale.x;
    for(const name of joints) {
      const b = parts.get(name);
      if(!b) { cursor+=12; continue; }
      const a = b.matrixWorld.elements;
      compare([12,13,14,0,1,2,4,5,6,8,9,10].map(i=>a[i]/scale),'bones',.00025,k,name);
    }
    for(const foot of ['footR','footL']) {
      const heel = parts.get(foot).localToWorld(new T.Vector3(0,-.022,-.018));
      compare(ue(heel),'heels',.00025,k,foot);
    }
    if(parts.has('shaft')) {
      const shaft = start+joints.indexOf('shaft')*12;
      for(const left of [false,true]) {
        if(left && id==='oak') continue;
        const palm = vector(start+joints.indexOf(left?'palmL':'palmR')*12);
        let station=left?-.184:.184;
        if(rig.adult) {
          const settle=(v,a,b)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t**3*(10-15*t+6*t*t);};
          const u=input.cast>=0?input.cast:input.attack;
          const work=settle(u,.007,.323)*settle(u,.995,.629)*input.actionWeight;
          const carry=(1-work)*(1-.927*input.walk)*(1-.71*input.hit)*(1-input.win)*
                         (1-.88*input.chain)*settle(input.dead,.237,0);
          // The hand opposite the upright pole is free at rest.
          if(left && carry>.011)continue;
          station*=rig.adult.weapon.y;
          if(!left)station+=((id==='oak'?.492:.441)-station)*carry;
        }
        const grip = vector(shaft).addScaledVector(vector(shaft+6),station);
        const drift = grip.distanceTo(palm);
        maxima.grip = Math.max(maxima.grip,drift);
        assert(drift < .00008,id+' palm drift '+drift+' '+JSON.stringify(input));
      }
    }
    const phase=input.cast>=0?input.cast:input.attack;
    if(parts.has('draw') && phase>=.284 && phase<=.391 && input.actionWeight===1 && input.dead<0) {
      const drift=vector(start+joints.indexOf('draw')*12).distanceTo(vector(start+joints.indexOf('palmL')*12));
      maxima.nock=Math.max(maxima.nock,drift);
      assert(drift<.00008,id+' nock drift '+drift+' '+JSON.stringify(input));
    }
    if(rig.adult && phase<0 && input.walk===0 && input.dead<0 && !input.hit && !input.win) {
      for(const side of ['R','L']) {
        const ankle=vector(start+joints.indexOf('foot'+side)*12);
        const drift=Math.abs(ankle.y-.075);
        maxima.soles=Math.max(maxima.soles,drift);
        assert(drift<.00008,id+' ankle drift '+drift+' '+JSON.stringify(input));
      }
    }
    for(const e of rig.edges) {
      for(const key of ['guard','tip']) compare(ue(e.hand.localToWorld(e[key].clone())),'edges',.00025,k,key);
    }
    for(let i=0;i<count;i+=97) {
      const [p,n] = vertex(mesh,sample.skin,i);
      compare(ue(p),'skins',.00025,k,i);
      if(n.lengthSq()>.5) compare(ue(n),'normals',.001,k,i);
      else cursor+=3;
    }
    assert.equal(cursor,start+stride);
  }
  assert(bin.subarray(0,stride*4).equals(bin.subarray(-stride*4)),id+' seeking left state behind');
  console.log((id+(detail?'/detail':'')).padEnd(14), count, 'vertices,', edgeCount, 'weapon segments,',micros,'us/pose+skin (CPU only)');
  rig.dispose();
}
console.log('Verified',vertices,'vertices,',triangles,'triangles and',traces,'trail scenarios');
console.log('Checked contact of both soles and 5 continuous actions at 240 intervals in each adult rig');
console.log('Native vs Three.js,', roster.length,'rigs x',cases.length,'poses, maximum absolute errors',maxima);
