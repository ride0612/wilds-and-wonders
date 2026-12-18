/* Local planning assists. No extra fields on the simulation, save files or LAN messages. */
(function(C){
  'use strict';
  const names={buy:'招募',sell:'出售',xp:'购买经验',move:'换位',deploy:'自动补位',lock:'锁店操作',equip:'穿戴',combine:'合成'};
  class PlanHistory {
    constructor(){this.clear();}
    clear(){this.game=null;this.steps=[];}
    get last(){return this.steps.at(-1)?.label;}
    act(g,action,x,y){
      if(g.net)return {ok:false,msg:'好友房由房主同步操作'};
      const planning=g.phase==='prepare';
      if(this.game!==g||!planning)this.clear();
      if(action==='undo'){
        const prev=this.steps.pop();
        if(!prev||prev.round!==g.round||prev.rng!==g.rng){
          this.clear();
          return {ok:false,msg:'本轮暂无可撤销的操作'};
        }
        // The whole local roster is restored together. This also reverses
        // chained merges, items sent back to the bag and returned shop cards.
        g.players[0]=prev.player;
        g.serial=prev.serial;
        g.pool=prev.pool;
        return {ok:true,msg:'已撤销'+prev.label};
      }
      let before;
      if(planning&&Object.hasOwn(names,action)){
        const player=g.players[0];
        const id=action==='buy'?player.shop[x]:action==='sell'?C.unitAt(player,x)?.id:null;
        before={player:structuredClone(player),pool:{...g.pool},serial:g.serial,round:g.round,rng:g.rng,
          label:names[action]+(id?' · '+C.heroes[id].name:'')};
      }
      const r=(g.campaign?C.campaignAct:C.act)(g,action,x,y);
      if(!r.ok)return r;
      // Never let undo expose a future roll, reset a timer or cross a round.
      if(!before||before.rng!==g.rng||g.phase!=='prepare')this.clear();
      else if(action!=='move'||x!==y){
        this.game=g;
        this.steps.push(before);
        if(this.steps.length>20)this.steps.shift();
      }
      return r;
    }
  }
  // Derive alternatives from the same income calculation as settlement.
  function projection(g){
    const p=g.players[0],campaign=!!g.campaign;
    const win=C.incomeInfo({...p,streak:campaign||!g.pve?Math.max(0,p.streak)+1:p.streak});
    const reward=campaign?(g.round%3?2:5):0;
    const loss=campaign?Math.max(0,8-p.gold):C.incomeInfo({...p,streak:g.pve?p.streak:Math.min(0,p.streak)-1}).total;
    const draw=campaign?loss:C.incomeInfo({...p,streak:g.pve?p.streak:0}).total;
    return {...win,reward,total:win.total+reward,loss,draw};
  }
  // A swap across the bench can turn OFF one synergy while enabling another.
  // Count distinct heroes via the engine, including duplicates left on the board.
  function bondChanges(board,next){
    const counts=b=>Object.fromEntries(C.bonds(b).map(v=>[v.id,v.count]));
    const a=counts(board),b=counts(next);
    return Object.keys(C.traits).map(id=>({id,from:a[id]||0,to:b[id]||0}))
      .filter(d=>d.from!==d.to&&Math.max(d.from,d.to)>=2)
      .sort((a,b)=>(b.to-b.from)-(a.to-a.from)||b.to-a.to);
  }
  function deployment(p,from,to){
    const u=C.unitAt(p,from),v=C.unitAt(p,to);
    if(!u||from===to||!Number.isInteger(to)||to<0||to>=37)return null;
    if(from>=28&&to<28&&!v&&p.board.filter(Boolean).length>=p.level)
      return {bad:true,label:'上阵人数已满',hint:'移到另一位好汉的格子上换位'};
    const dir=from<28 ? to<28?'移动':'下阵' : to<28?'上阵':'移动';
    const label=C.heroes[u.id].name+(v?' ⇄ '+C.heroes[v.id].name:' · '+dir);
    let changes=[];
    if((to<28)!==(from<28)){
      const board=p.board.slice();
      if(to<28)board[to]=u;else board[from]=v;
      changes=bondChanges(p.board,board);
    }
    return {label,changes};
  }
  Object.assign(C,{PlanHistory,projection,bondChanges,deployment});
})(globalThis.Folio);
