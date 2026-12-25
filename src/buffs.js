import {ID, getSetting, report} from "./shared.js";

const key = text => String(text || "").normalize("NFC").trim().toLowerCase();
const pending = new WeakSet();
const finished = new WeakSet();

export function buffMatches(use) {
  const name = key(use?.item?.name);
  if (!name || use.item.type !== "spell" || use.shared?.reject) return [];
  const tokens = Array.from(use.shared?.targets ?? []);
  const actors = tokens.length ? tokens.map(t => t?.actor) : [use.actor ?? use.token?.actor];
  const results = [];
  for (const actor of new Set(actors)) {
    if (!actor?.isOwner) continue;
    const matches = Array.from(actor.items ?? []).filter(i => i.type === "buff" && key(i.name) === name);
    if (matches.length !== 1) continue;
    const item = matches[0];
    if (item.activeState === false && typeof item.setActive === "function")
      results.push({actor,item});
  }
  return results;
}

export async function hitEffects(use){if(!getSetting('reactions')||!use?.item||use.shared?.reject)return;const condition=use.item.getFlag?.(ID,'hitCondition');if(!condition||!pf1.registry.conditions.has(condition))return;for(const token of Array.from(use.shared?.targets??[])){const actor=token?.actor;if(!actor?.isOwner)continue;const p=document.createElement('p');p.textContent='Aplicar condicao '+condition+' em '+actor.name+' pelo acerto de '+use.item.name+'?';const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Dracohell | Efeito ao acertar'},content:p.outerHTML,rejectClose:false,yes:{label:'Aplicar'},no:{label:'Cancelar'},defaultYes:false});if(ok&&getSetting('reactions'))await actor.setCondition(condition,true);}}
const __track=new Map();export function trackAction(use){if(!getSetting('tracker')||!use?.actor||use.shared?.reject)return;const type=use.action?.activation?.type||use.item?.system?.activation?.type||'';const map={standard:'padrao',attack:'padrao',spell:'padrao',move:'movimento',swift:'rapida',immediate:'rapida',full:'completa'};const k=map[type];if(!k)return;const id=use.actor.id;const cur=__track.get(id)||{padrao:0,movimento:0,rapida:0,completa:0};cur[k]++;__track.set(id,cur);const msg='Acoes de '+use.actor.name+': padrao '+cur.padrao+'/1 movimento '+cur.movimento+'/1 rapida '+cur.rapida+'/1'+(cur.completa?' completa '+cur.completa:'');if(cur.padrao>1||cur.movimento>1||cur.rapida>1||cur.completa>1)ui.notifications.warn('Dracohell | '+msg+' - passou do limite do turno.');else ui.notifications.info('Dracohell | '+msg);}
const METAS={Extend:1,Enlarge:1,Silent:1,Still:1,Reach:1,Empower:2,Maximize:3,Widen:3,Quicken:4};export async function metaDialog(){if(!getSetting('metamagic')){ui.notifications.warn('Dracohell | Ligue Metamagic nas configuracoes do modulo.');return;}const actor=canvas.tokens.controlled[0]?.actor;if(!actor){ui.notifications.warn('Dracohell | Selecione o token do conjurador.');return;}const spells=actor.items.filter(i=>i.type==='spell');if(!spells.length){ui.notifications.warn('Dracohell | Sem magias na ficha.');return;}const so=spells.map(s=>'<option value="'+s.id+'">'+s.name+' (nv '+s.system.level+')</option>').join('');const mo=Object.entries(METAS).map(([n,v])=>'<option value="'+n+'">'+n+' (+'+v+')</option>').join('');const r=await foundry.applications.api.DialogV2.prompt({window:{title:'Dracohell | Metamagic'},content:'<label>Magia <select name="spell">'+so+'</select></label><br><label>Talento <select name="meta">'+mo+'</select></label>',ok:{label:'Criar copia',callback:(e,btn)=>({spell:btn.form.elements.spell.value,meta:btn.form.elements.meta.value})},rejectClose:false});if(!r)return;const src=actor.items.get(r.spell);const data=src.toObject();delete data._id;data.name=src.name+' ('+r.meta+')';data.system.slOffset=(data.system.slOffset||0)+METAS[r.meta];const [copy]=await actor.createEmbeddedDocuments('Item',[data]);ui.notifications.info('Dracohell | Criada '+copy.name+' nivel efetivo '+(copy.system.level+copy.system.slOffset)+'.');}
export async function prepararDialog(){if(!getSetting('spellbook')){ui.notifications.warn('Dracohell | Ligue Preparacao de spellbook nas configuracoes.');return;}const actor=canvas.tokens.controlled[0]?.actor;if(!actor){ui.notifications.warn('Dracohell | Selecione o token do conjurador.');return;}const spells=actor.items.filter(i=>i.type==='spell');if(!spells.length){ui.notifications.warn('Dracohell | Sem magias na ficha.');return;}const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Dracohell | Preparar magias'},content:'<p>Restaurar preparacoes diarias de '+actor.name+' ('+spells.length+' magias)?</p>',rejectClose:false});if(!ok)return;const updates=spells.map(s=>({_id:s.id,'system.preparation.value':s.system.preparation?.max??1}));await actor.updateEmbeddedDocuments('Item',updates);const byLevel={};for(const s of spells)byLevel[s.system.level]=(byLevel[s.system.level]||0)+1;const resumo=Object.entries(byLevel).map(([l,n])=>'nv '+l+': '+n).join(', ');ui.notifications.info('Dracohell | '+actor.name+' preparou '+spells.length+' magias ('+resumo+').');}
const BUFFCATALOG={'Bless':[['1','attack','morale']],'Shield of Faith':[['2','ac','deflection']],'Mage Armor':[['4','ac','deflection']],'Haste':[['1','ac','dodge'],['1','attack','untyped']],'Prayer':[['1','attack','luck'],['1','allSavingThrow','luck']],'Barkskin':[['2','ac','deflection']],'Heroism':[['2','attack','morale'],['2','allSavingThrow','morale']]};export async function buffsDialog(){if(!getSetting('buffbook')){ui.notifications.warn('Dracohell | Ligue Compendio de buffs.');return;}const actor=canvas.tokens.controlled[0]?.actor;if(!actor){ui.notifications.warn('Dracohell | Selecione um token.');return;}const opts=Object.keys(BUFFCATALOG).map(n=>'<option value="'+n+'">'+n+'</option>').join('');const pick=await foundry.applications.api.DialogV2.prompt({window:{title:'Dracohell | Buffs'},content:'<label>Buff <select name="buff">'+opts+'</select></label>',ok:{label:'Aplicar',callback:(e,btn)=>btn.form.elements.buff.value},rejectClose:false});if(!pick)return;let item=actor.items.find(i=>i.type==='buff'&&i.name===pick);if(!item){const changes={};BUFFCATALOG[pick].forEach(([formula,target,type],idx)=>{const id='dh'+idx+Math.random().toString(36).slice(2,8);changes[id]={_id:id,formula,target,type};});let src=null;for(const a of game.actors){src=a.items.find(i=>i.type==='buff');if(src)break;}const data=src?src.toObject():{type:'buff',system:{}};delete data._id;data.name=pick;data.system.changes=changes;data.system.active=false;data.system.level=data.system.level||1;[item]=await actor.createEmbeddedDocuments('Item',[data]);}if(item.setActive)await item.setActive(true);else await item.update({'system.active':true});ui.notifications.info('Dracohell | Buff '+pick+' ativo em '+actor.name+'.');}

export async function afterAction(use) {
  if (!use || finished.has(use)) return;
  finished.add(use);
  try{trackAction(use);await hitEffects(use);}catch(e){report("Efeito ao acertar",e);}
  if (!getSetting("buffs")) return;
  for (const {actor,item} of buffMatches(use)) {
    if (pending.has(item)) continue;
    pending.add(item);
    try {
      // Keep names as plain text even if a document contains markup.
      const p = document.createElement("p");
      p.textContent = "Ativar o buff “" + item.name + "” na ficha de " + actor.name + "? Confira a duração na ficha.";
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window:{title:"Dracohell | Buff da ficha"},content:p.outerHTML, rejectClose:false,
        yes:{label:"Ativar"},no:{label:"Cancelar"},defaultYes:false
      });
      if (confirmed && actor.isOwner && item.activeState === false && actor.items.get(item.id) === item &&
          key(item.name) === key(use.item.name) && getSetting("buffs")) await item.setActive(true);
    } catch (err) {
      report("Não foi possível ativar o buff", err);
    } finally {
      pending.delete(item);
    }
  }
}

// Called by main.js only after the compatibility gate passes (Foundry 14 +
// PF1 12.1+, no conflicting module active). Nothing in this file registers
// hooks or chat commands at import time, so an incompatible system or a
// conflicting module leaves every automation below inactive.
let featuresRegistered = false;
export function registerBuffFeatures() {
  if (featuresRegistered) return;
  featuresRegistered = true;
  Hooks.on("updateCombat", c => { const a = c.combatant?.actor; if (a) __track.delete(a.id); });
  const cmds = globalThis.foundry?.applications?.sidebar?.tabs?.ChatLog?.CHAT_COMMANDS;
  if (cmds) {
    if (!cmds.meta) cmds.meta = {rgx:/^\/meta$/i, fn:async () => { await metaDialog(); return false; }};
    if (!cmds.preparar) cmds.preparar = {rgx:/^\/preparar$/i, fn:async () => { await prepararDialog(); return false; }};
    if (!cmds.buffs) cmds.buffs = {rgx:/^\/buffs$/i, fn:async () => { await buffsDialog(); return false; }};
    if (!cmds.atualizar) cmds.atualizar = {rgx:/^\/atualizar$/i, fn:async () => {
      const m = game.modules.get(ID);
      const url = m?.manifest || m?.data?.manifest;
      if (!url) { ui.notifications.warn("Dracohell v" + (m?.version || "?") + " | Sem canal de auto-update configurado (falta manifest no module.json)."); return false; }
      try { const j = await (await fetch(url)).json(); ui.notifications.info("Dracohell | Instalada v" + m.version + ", disponivel v" + j.version + "."); }
      catch { ui.notifications.error("Dracohell | Falha ao checar atualizacao."); }
      return false;
    }};
  }
}
export async function runMigration() {
  try {
    if (!game.user.isGM) return;
    const v = Number(game.settings.get(ID, "schemaVersion") || 0);
    if (v < 2) {
      await game.settings.set(ID, "schemaVersion", 2);
      ui.notifications.info("Dracohell | Migracao concluida: esquema " + v + " -> 2 (v0.2.0).");
    }
  } catch (e) { console.error(e); }
}
