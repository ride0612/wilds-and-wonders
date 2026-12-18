'use strict';
// Reference 9v9 for action-load.cjs. The slot and item lists here deliberately
// stand alone so gameplay changes cannot silently redefine the comparison.
// Use setup/finish in a blank test browser context only. The battle uses the
// game's own roster, targeting, timing, damage and settlement rules.
function setup(){
  const C=Folio,a=C.app,seed=20261218,g=C.newCampaign({seed}),p=g.players[0],e=g.pve;
  const blue=[[1,'wolf'],[3,'warden'],[5,'page'],[8,'swift'],[15,'frost'],[18,'shen'],[21,'rime'],[24,'lyra'],[26,'moon']];
  const red=[[1,'knight'],[3,'lion','clock'],[5,'oak','bell'],[12,'thorn'],[16,'solar','clock'],[18,'ember','spring'],[21,'halo','spring'],[23,'sage'],[26,'falcon','book']];
  g.phase='prepare';g.campaign.scene=null;
  p.bench.fill(null);p.shop=['wolf','moon','oak','sage','thorn'];p.gold=19;
  for(const [who,team,side] of [[p,blue,'A'],[e,red,'B']]){
    who.level=9;who.board.fill(null);
    for(const [slot,id,...items] of team)who.board[slot]={uid:side+slot,id,star:2,items};
  }
  a.save=()=>{};a.enter(g);a.hud.clearTip();
  document.getElementById('toast').replaceChildren();
  return {g,seed};
}
module.exports={setup,finish:require('./three-v-three.cjs').finish};
