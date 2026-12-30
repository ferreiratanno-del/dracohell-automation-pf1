import {getSetting,warn} from "./shared.js";

const norm=s=>String(s??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
export function classify(use) {
  const type=norm(use.action?.activation?.type || use.item?.system?.activation?.type);
  if (use.isAoO===true || use.options?.isAoO===true ||
      ["aoo","attackofopportunity","attack-of-opportunity"].includes(type)) return "aoo";
  if (["immediate","swift","move","free"].includes(type)) return type;
  if (["full","fullround","full-round"].includes(type) ||
      use.fullAttack===true || use.options?.fullAttack===true || use.shared?.fullAttack===true) return "full";
  if (["standard","attack","spell"].includes(type)) return "standard";
}
export function capacity(actor) {
  const feats=Array.from(actor.items??[]).filter(i=>i.type==="feat");
  const reflexes=feats.some(i=>[i.name,i.system?.identifiedName,i.system?.tag].some(n=>
    /^(combat ?reflexes|reflexos de combate)(?:\s*\(.*\))?$/.test(norm(n))));
  const flat=actor.statuses?.has("flatFooted")||actor.statuses?.has("flat-footed");
  const dex=Number(actor.system?.abilities?.dex?.mod);
  return reflexes ? 1+Math.max(0,Number.isFinite(dex)?Math.floor(dex):0) : flat?0:1;
}
export function makeLedger(){
  const entries=new Map();
  function clear(combat){entries.delete(combat.id)}
  function step(combat,id,kind,actor){
    if(!combat?.started||!combat.round||!id||!kind||kind==="free")return;
    if(!entries.has(combat.id))entries.set(combat.id,new Map());
    const group=entries.get(combat.id);
    const old=group.get(id);
    const own=combat.combatant?.id===id;
    const state=old&&old.round===combat.round?old:{
      round:combat.round,standard:0,move:0,full:0,swift:0,aoo:0,
      debt:!!old?.debt&&old.round+1>=combat.round&&old.round<=combat.round
    };
    group.set(id,state);
    const max=capacity(actor);
    let reason="";
    if(kind==="aoo"){
      state.aoo++;
      if(state.aoo>max)reason="Limite de ataques de oportunidade excedido.";
    }else if(kind==="immediate"&&!own){
      if(state.debt)reason="Outra imediata já consumiu a próxima rápida.";
      state.debt=true;
    }else if(!own){
      return {reason:"Ação fora do turno. Confira se é uma ação preparada ou de oportunidade.",...state,max};
    }else{
      if(kind==="immediate")kind="swift";
      state[kind]++;
      if(kind==="swift"&&state.swift>1)reason="Ação rápida já utilizada.";
      if(["full","move","standard"].includes(kind)&&
         (state.standard>1||state.standard+state.move+2*state.full>2))
        reason="Combinação de ações excede o turno normal.";
      if(actor.statuses?.has("nauseated")&&kind==="move"&&state.move>1)reason="Náusea limita o turno a um movimento.";
    }
    return {...state,reason,max};
  }
  function turn(c,delta){
    if(!c.started){clear(c);return}
    if(!("turn" in delta||"round" in delta))return;
    const group=entries.get(c.id);
    if(!group)return;
    const id=c.combatant?.id;
    for(const [key,s] of group){
      if(c.round<s.round){group.delete(key);continue}
      if(c.round!==s.round){
        const debt=s.debt&&c.round===s.round+1;
        Object.assign(s,{round:c.round,standard:0,move:0,full:0,swift:0,aoo:0,debt});
      }
      if(key===id&&s.debt){s.swift=1;s.debt=false}
    }
  }
  return {step,turn,clear};
}
const ledger=makeLedger();
export function registerEconomy(){
  Hooks.on("updateCombat",(combat,delta)=>ledger.turn(combat,delta));
  Hooks.on("deleteCombat",ledger.clear);
}
export function trackAction(use){
  const c=game.combat;
  if(!getSetting("tracker")||!c?.started||!use?.actor||use.shared?.reject||use.cancelled)return;
  const token=use.token?.document??use.token??use.actor.token;
  if(token?.parent?.id&&c.scene?.id&&token.parent.id!==c.scene.id)return;
  const matches=c.combatants.filter(b=>token?.id?b.tokenId===token.id:b.actor?.id===use.actor.id);
  if(matches.length!==1)return;
  const r=ledger.step(c,matches[0].id,classify(use),use.actor);
  if(!r)return;
  const line=use.actor.name+" | padrão "+r.standard+", movimento "+r.move+", completa "+r.full+", rápida "+r.swift+", AdO "+r.aoo+"/"+r.max+(r.debt?" | próxima rápida comprometida":"");
  if(r.reason)warn(line+" | "+r.reason);
  else ui.notifications.info("Dracohell | "+line);
}
