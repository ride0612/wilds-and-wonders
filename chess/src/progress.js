/* Local single-player slots. A snapshot belongs to the file origin, so another
 * tab or WebView can advance it while this one is reading or in a replay. */
(function(C){
  'use strict';
  const parse=(mode,raw)=>{
    if(raw==null)return null;
    try{
      const g=JSON.parse(raw);
      if(!g||g.net||g.phase==='end')return null;
      const valid=mode==='story'?C.validCampaign(g):!g.campaign&&C.validGame(g);
      return valid?g:null;
    }catch{return null;}
  };
  const name=k=>k==='story'?'梁山夜渡':'八人会武';
  class Progress{
    constructor(a,prefix){
      this.a=a;this.prefix=prefix;
      this.raw={};this.backup={};this.unsaved=new Set();
      this.recent={};
      window.addEventListener('storage',e=>this.sibling(e));
      this.refresh();
    }
    // Across two renderers a successful setItem may still have been based on
    // the same parent revision as a write whose storage event was queued.
    sibling(e){
      if(e.key!==this.prefix+'solo'&&e.key!==this.prefix+'story')return;
      if(e.storageArea!==localStorage)return;
      const k=e.key.slice(this.prefix.length),a=this.a,chain=this.recent[k];
      if(!chain)return;
      // Both change and restoration can arrive together, after another local
      // action. Collapse the sequence before touching the slot. Returning to a
      // revision we already used is an acknowledgement, not a competing save.
      const prior=chain.pending;
      if(prior){clearTimeout(prior.timer);delete chain.pending;}
      const raw=e.newValue;
      if(!a.slots[k]||!raw||raw===this.raw[k]||chain.parents.some(p=>p.raw===raw))return;
      const prev=[prior,chain.restored].find(p=>p&&p.raw===e.oldValue);
      const base=prev?.base||chain.parents.find(p=>p.raw===e.oldValue);
      if(!base||!parse(k,base.raw))return;
      const earlier=parse(k,raw);
      if(!earlier)return;
      // A purchase and its subsequent combat may be delivered together.
      // Preserve the checkpoint from that branch just before the replay.
      const backup=earlier.replay?(prev?prev.backup:base.backup):raw;
      const pending={base,raw,backup,slot:a.slots[k]};
      chain.pending=pending;
      pending.timer=setTimeout(()=>{
        if(chain!==this.recent[k]||chain.pending!==pending)return;
        delete chain.pending;
        const mine=chain.restored?.raw??this.raw[k];
        if(pending.slot!==a.slots[k]||raw===mine||!chain.parents.includes(base)||
           chain.parents.some(p=>p.raw===raw)||
           (this.unsaved.has(k)&&!chain.restored)||this.read(k)!==mine)return;
        // Keep the first branch on disk. The normal comparison retains our
        // later branch in this window until the player has made a choice.
        if(!a.persist(k,earlier,raw))return;
        chain.restored={raw,base,backup};
        this.unsaved.add(k);
        this.checkpoint(k,backup);
        if(a.game&&a.mode===k)this.check(k);
      },100);
    }
    read(k){
      try{return localStorage.getItem(this.prefix+k);}
      catch{return undefined;} // storage unavailable, keep session progress
    }
    refresh(){
      const a=this.a;
      for(const k of Object.keys(a.slots)){
        const raw=this.read(k);
        if(raw===undefined||this.unsaved.has(k)||raw===this.raw[k])continue;
        const g=parse(k,raw);
        delete this.recent[k];this.raw[k]=raw;a.slots[k]=g;
        a.corrupt=a.corrupt.filter(x=>x!==k);delete this.backup[k];
        // Never revive a deleted or completed game from an orphaned backup.
        if(raw!==null&&!g){
          a.corrupt.push(k);
          this.backup[k]=parse(k,this.read(k+'.backup'));
        }
      }
    }
    changed(k){
      const raw=this.read(k);
      return raw!==undefined&&raw!==this.raw[k];
    }
    // Opening a new game or restoring a local backup is an explicit choice.
    // A stale confirmation must not replace a file the player hasn't seen.
    ready(k){
      if(!this.changed(k))return true;
      // The lobby cannot refresh a window-only game without losing it.
      // Resume it behind the comparison so either copy remains selectable.
      if(this.unsaved.has(k)&&this.a.slots[k]){
        this.a.enter(this.a.slots[k]);
        this.check(k);
        return false;
      }
      this.unsaved.delete(k);
      this.a.home();
      this.a.toast(name(k)+'的存档已更新，请在大厅重新选择',true);
      return false;
    }
    check(k){
      const a=this.a,raw=this.read(k);
      if(raw===undefined||raw===this.raw[k])return true;
      if(a.pages.current?.type!=='conflict')
        a.pages.open('conflict',{mode:k,raw,newer:parse(k,raw)});
      return false;
    }
    resolve(keep){
      const a=this.a,c=a.pages.current;
      if(c?.type!=='conflict'||a.mode!==c.mode)return;
      const k=c.mode,raw=this.read(k);
      if(raw===undefined){
        a.toast('暂时无法读取本机存档，请保留当前窗口',true);
        return;
      }
      if(!keep){
        // Invalidate the cached revision before home() tries to autosave.
        // This explicitly discards only the window the player declined.
        this.unsaved.delete(k);
        delete this.raw[k];
        a.home();
        return;
      }
      // "Keep this window" is the only action allowed to replace a different
      // revision. An updated slot needs a fresh confirmation.
      if(raw!==c.raw){
        c.raw=raw;c.newer=parse(k,raw);a.pages.repaint();
        a.toast('本机进度又有变化，请重新核对',true);
        return;
      }
      const previous=this.raw[k];delete this.recent[k];
      this.raw[k]=raw;
      this.save(a.game);
      if(this.unsaved.has(k)){
        this.raw[k]=previous;
        a.toast('写入失败，本机存档未替换。请保留此窗口再试',true);
        return;
      }
      a.pages.back();
      a.toast('已保留当前窗口的进度');
    }
    recover(k){
      const a=this.a,g=this.backup[k];
      if(!g||!this.ready(k))return;
      a.enter(g);
      if(!this.unsaved.has(k))a.toast('已恢复'+name(k)+'的备份');
    }
    save(g){
      const a=this.a,mode=g.campaign?'story':'solo';
      const slot=g.phase==='end'?null:g;
      // Passive pagehide, blur, replay and return-to-lobby paths must never
      // write an old window's snapshot over another window's newer save.
      if(this.changed(mode))return;
      const sameRun=slot&&a.slots[mode]===slot;
      if(!sameRun)delete this.recent[mode];
      a.slots[mode]=slot;
      const raw=slot?JSON.stringify(slot):null;
      if(raw===this.raw[mode]){this.unsaved.delete(mode);return;}
      if(!a.persist(mode,slot,raw)){this.unsaved.add(mode);return;}
      const prior=this.raw[mode];
      if(sameRun&&prior&&!this.unsaved.has(mode)){
        const chain=this.recent[mode]??={parents:[]};
        chain.parents.unshift({raw:prior,backup:this.read(mode+'.backup')});
        if(chain.parents.length>4)chain.parents.pop();
      }else delete this.recent[mode];
      this.raw[mode]=raw;this.unsaved.delete(mode);
      a.corrupt=a.corrupt.filter(k=>k!==mode);delete this.backup[mode];
      // One compact checkpoint per mode. Avoid duplicating large recordings.
      if(!slot?.replay)this.checkpoint(mode,raw);
    }
    checkpoint(mode,raw){
      if(raw===undefined)return;
      const key=this.prefix+mode+'.backup';
      try{
        if(raw===null)localStorage.removeItem(key);
        else localStorage.setItem(key,raw);
      }catch{
        // No room for a safety copy. A previous playthrough must not be
        // presented as this run's checkpoint.
        try{localStorage.removeItem(key);}catch{}
      }
    }
  }
  C.Progress=Progress;
})(globalThis.Folio);
