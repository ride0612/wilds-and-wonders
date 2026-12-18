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
      this.refresh();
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
        this.raw[k]=raw;a.slots[k]=g;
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
      const previous=this.raw[k];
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
      a.slots[mode]=slot;
      const raw=slot?JSON.stringify(slot):null;
      if(raw===this.raw[mode]){this.unsaved.delete(mode);return;}
      if(!a.persist(mode,slot,raw)){this.unsaved.add(mode);return;}
      this.raw[mode]=raw;this.unsaved.delete(mode);
      a.corrupt=a.corrupt.filter(k=>k!==mode);delete this.backup[mode];
      // One compact checkpoint per mode. Avoid duplicating large recordings.
      const key=this.prefix+mode+'.backup';
      try{
        if(!slot)localStorage.removeItem(key);
        else if(!slot.replay)localStorage.setItem(key,raw);
      }catch{
        // No room for a safety copy. A previous playthrough must not be
        // presented as this run's checkpoint.
        try{localStorage.removeItem(key);}catch{}
      }
    }
  }
  C.Progress=Progress;
})(globalThis.Folio);
