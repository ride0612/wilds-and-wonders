'use strict';
// Browser-side helpers for the one fixed review battle. This fixture is
// intentionally separate from player saves and from the random balance suite.
function setup(){
  const C=Folio,a=C.app,seed=20261218,g=C.newCampaign({seed}),p=g.players[0],e=g.pve;
  g.phase='prepare';g.campaign.scene=null;
  p.board.fill(null);e.board.fill(null);p.bench.fill(null);
  p.shop=['wolf','moon','oak','sage','thorn'];p.gold=19;p.level=e.level=6;
  for(const [who,team] of [[p,[['wolf',9],['warden',11],['moon',24]]],[e,[['oak',12],['thorn',8],['sage',22]]]]){
    for(const [id,n] of team)who.board[n]={uid:(who===p?'A':'B')+n,id,star:2,items:[]};
  }
  a.save=()=>{};a.enter(g);a.hud.clearTip();
  document.getElementById('toast').replaceChildren();
  return {g,seed};
}
function finish({g,seed}){
  const C=Folio,a=C.app,rules=C._campaignRules,draw=rules.random;
  const reference=C.fight(g.players[0],g.pve,seed,true);
  // Only fix the initial battle seed. Simulation, settlement, awards,
  // attribution and all report rendering run through production code.
  try{
    rules.random=()=>seed/4294967296;
    if(!C.campaignAct(a.game,'start').ok)throw Error('Start failed');
  }finally{rules.random=draw;}
  if(JSON.stringify(reference)!==JSON.stringify(a.game.replay))throw Error('Restored battle differs');
  if(!C.campaignAct(a.game,'finish').ok)throw Error('Finish failed');
  a.transition('finish');
  return {replay:a.game.replay,models:!!a.board.active3D()};
}
module.exports={setup,finish};
