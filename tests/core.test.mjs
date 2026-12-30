import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {ID,CONFLICTS,blockedReason} from "../src/shared.js";
import {registerConditions,definitions,beforeAction,beforeConcentration,beforeMove} from "../src/conditions.js";
import {desiredConditions,setHealthCondition,updateHealth} from "../src/healthConditions.js";
import {macroExpression,resolveType,parseDamage,splitDamage,cardParts,openDamage} from "../src/damage.js";
import {buffMatches,afterAction} from "../src/buffs.js";

class Registry extends Map {
  static TRACKS = Object.freeze(["dying","fear","lethargy","movement"]);
  trackedConditions() { return [["disabled","dying","stable","dead"]]; }
  register(namespace,id,value) {
    assert(!this.has(id));
    assert(value.track === null || Registry.TRACKS.includes(value.track));
    assert(value.texture.startsWith("modules/"+ID+"/src/icons/"));
    assert(Array.isArray(value.statuses));
    this.set(id,{...value,namespace,id,statuses:new Set(value.statuses)});
  }
}
const manifest = JSON.parse(fs.readFileSync(new URL("../module.json",import.meta.url)));
const types = new Map(["fire","cold","slashing","piercing","nonlethal","acid","bludgeoning"].map(id=>[id,{name:id}]));
let registry, settings, calls, messages, hooks, actor, target;
function character(hp=12,nl=0) {
  return {
    type:"character", name:"Z", isOwner:true, statuses:new Set(), effects:[], items:[],
    system:{attributes:{hp:{max:12,value:hp,nonlethal:nl},energyDrain:0},abilities:{con:{total:12}}},
    getConditionImmunities(){ return new Set(); },
    async setCondition(id,data) {
      assert.equal(data.flags[ID].healthCondition,id);
      this.statuses.add(id);
      this.effects.push({id,flags:data.flags,statuses:new Set([id]),parent:this,transfer:false});
    },
    async deleteEmbeddedDocuments(type,ids) {
      assert.equal(type,"ActiveEffect");
      this.effects=this.effects.filter(e=>!ids.includes(e.id));
      for(const id of ids) this.statuses.delete(id);
    }
  };
}
function card(values=[3,3]) {
  const damageInstances = values.map((value,i)=>({value,types:[i%2?"cold":"fire"]}));
  return {id:"id",uuid:"ChatMessage.id",isContentVisible:true,rolls:values.map(total=>({total})),flags:{
    [ID]:{source:"command",damageRoll:true,schema:1,damageInstances,damageTotal:values.reduce((a,b)=>a+b,0)}
  }};
}
beforeEach(() => {
  registry = new Registry(["disabled","dying","unconscious","staggered","stable","dead","burning","grappled","squeezing","invisible","entangled"]
    .map(id=>[id,{id,namespace:"pf1",statuses:new Set()}]));
  settings = {health:true,levels:true,restrictions:"warn",movement:true,buffs:true};
  actor=character(); target=character();
  calls=[]; messages=[]; hooks=new Map();
  const add = (key,fn) => hooks.set(key,[...(hooks.get(key)||[]),fn]);
  globalThis.Hooks = {on:add,once:add};
  globalThis.ui={notifications:Object.fromEntries(["info","warn","error"].map(k=>[k,x=>messages.push(x)]))};
  globalThis.game={
    user:{id:"gm",isGM:true},users:{activeGM:{id:"gm"}},system:{id:"pf1",version:"12.1"},version:"14.371",release:{generation:14},
    settings:{register:(_id,k,d)=>{settings[k]=d.default;},set:async(_id,k,v)=>{settings[k]=v;},get:(id,k)=>id==="pf1"?{getActorConfig:()=>({rules:{useWoundsAndVigor:false}})}:settings[k]},
    modules:new Map([[ID,{id:ID,active:true,version:manifest.version}]])
  };
  globalThis.canvas={tokens:{controlled:[{actor:target}]}};
  globalThis.pf1={registry:{conditions:registry,damageTypes:types},models:{action:{
    DamagePartModel:class { constructor({types,formula}){this.types=new Set(types);this.formula=formula;} }
  }},documents:{ActorPF:{applyDamage:async(...args)=>{calls.push(args); return "dialog";}}}};
  globalThis.CONFIG={ChatMessage:{documentClass:{applyMode:x=>x}}};
  globalThis.foundry={dice:{Roll:class{}},applications:{api:{DialogV2:{confirm:async()=>true}},sidebar:{tabs:{ChatLog:{CHAT_COMMANDS:{}}}}}};
  globalThis.document={createElement:()=>({outerHTML:"<p>test</p>"})};
});

test("Manifesto isolado, sem atualizador do original, todos os arquivos existem",()=>{
  assert.equal(manifest.id,ID); assert.equal(manifest.manifest,"https://raw.githubusercontent.com/ferreiratanno-del/dracohell-automation-pf1/beta-0.4.0/module.json");
  assert.equal(manifest.download,"https://github.com/ferreiratanno-del/dracohell-automation-pf1/archive/refs/heads/beta-0.4.0.zip");
  assert.equal(manifest.relationships.systems[0].id,"pf1");
  assert.deepEqual(manifest.relationships.conflicts.map(m=>m.id),CONFLICTS);
  const all=[...manifest.esmodules,manifest.license,...manifest.languages.map(l=>l.path)];
  for(const file of all) assert(fs.existsSync(new URL("../"+file,import.meta.url)));
  registerConditions(registry);
  for (const key of Object.keys(definitions)) {
    const item = registry.get(key);
    assert(fs.existsSync(new URL("../"+item.texture.split(ID+"/")[1],import.meta.url)));
    for(const entry of manifest.languages)
      assert(JSON.parse(fs.readFileSync(new URL("../"+entry.path,import.meta.url))).DracohellPF1.conditions[key]);
  }
});
test("Módulos antigos ou sistema incorreto impedem a execução",()=>{
  assert.equal(blockedReason(game),"");
  for (const id of CONFLICTS) {
    game.modules.set(id,{active:true,id});
    assert(blockedReason(game).includes(id));
    game.modules.delete(id);
  }
  for(const [id,version] of [["dnd5e","12.1"],["pf1","11.11"],["pf1","12.0"],["pf1","13.0"]])
    assert(blockedReason({...game,system:{id,version}}));
  assert(blockedReason({...game,release:{generation:13}}));
});
test("Registro repetido não toca nas condições nativas e não depende de tracks",()=>{
  const snapshot=[...registry.entries()];
  assert.equal(registerConditions(registry).added.length,8);
  assert.equal(registerConditions(registry).reused.length,8);
  for(const [key,value] of snapshot) assert.equal(registry.get(key),value);
  assert.equal(registry.get("fascinated").mechanics.changes[0].formula,"-4");
  assert.equal(registry.get("squeezed").mechanics.changes.length,2);
});
test("Condição de terceiro com o mesmo nome é preservada",()=>{
  const other={namespace:"other"};registry.set("energyDrained",other);
  assert.deepEqual(registerConditions(registry).conflicts,["energyDrained"]);
  assert.equal(registry.get("energyDrained"),other);
});
test("Ações e concentração usam cancelamento síncrono somente no modo restrito",()=>{
  actor.statuses.add("nauseated");
  const use = {actor,action:{activation:{type:"standard"}}};
  assert.equal(beforeAction(use),undefined);
  assert.equal(beforeConcentration(actor,{},{}),undefined);
  assert.equal(messages.length,2);settings.restrictions="strict";
  assert.equal(beforeAction(use),false);
  assert.equal(beforeConcentration(actor,{},{}),false);
  use.action.activation.type="move";
  assert.equal(beforeAction(use),undefined);
  actor.statuses.clear();use.action.hasAttack=true;
  registerConditions(registry);actor.statuses.add("squeezed");
  assert.equal(beforeAction(use),false);
  settings.restrictions="off";assert.equal(beforeAction(use),undefined);
});
test("Mestre pode mover uma ficha ancorada e o jogador recebe aviso",()=>{
  registerConditions(registry);actor.statuses.add("anchored");
  assert.equal(beforeMove({actor}),undefined);game.user.isGM=false;
  assert.equal(beforeMove({actor}),false);settings.movement=false;
  assert.equal(beforeMove({actor}),undefined);
});
test("Dano misto, modificadores, abreviações e tipos compostos",()=>{
  assert.deepEqual(parseDamage("1d8+2 corte/perfurante + 1d6 fogo",types),[
    {formula:"1d8+2",types:["slashing","piercing"]},{formula:"1d6",types:["fire"]}]);
  assert.equal(resolveType("ácido",types),"acid");
  assert.equal(resolveType("não letal",types),"nonlethal");
  assert.deepEqual(parseDamage("5 fire",types),[{formula:"5",types:["fire"]}]);
});
test("Fórmula inválida ou tipo desconhecido não viram dano sem tipo",()=>{
  for(const value of ["", "2d6", "1d10000 fire", "101d6 fire","d0 fire","1d8 <b>","1d6 inválido","2d6 fogo + erro","-3 fire","0d20 cold"])
    assert.throws(()=>parseDamage(value,types));
});
test("O total da metade coincide com o inteiro arredondado para baixo, inclusive em danos mistos",()=>{
  for(let a=0;a<40;a++) for(let b=0;b<36;b++) {
    const parts = [{value:a,types:["fire"]},{value:b,types:["cold"]},{value:3,types:["acid"]}];
    const sum = xs => xs.reduce((z,p)=>z+p.value,0);
    assert.equal(sum(splitDamage(parts,true)),Math.floor((a+b+3)/2));
    assert.equal(sum(splitDamage(parts,false)),a+b+3);
  }
});
test("Não lê rolagem secreta, alheia ao módulo ou adulterada",()=>{
  assert.equal(cardParts({flags:{}},types),null);
  const hidden=card();hidden.isContentVisible=false;assert.equal(cardParts(hidden,types),null);
  const changed=card();changed.rolls[0].total=80;assert.equal(cardParts(changed,types),null);
  const bad=card();bad.flags[ID].damageInstances[0].types=["?"];assert.equal(cardParts(bad,types),null);
});
test("Diálogo nativo recebe o dano uma vez, com as instâncias tipadas e sem multiplicador extra",async()=>{
  const message=card();canvas.tokens.controlled.push({actor:target});
  const r=await openDamage(message,true,{shiftKey:true},{});
  assert.equal(r,"dialog");assert.equal(calls.length,1);
  const [n,opt]=calls[0];assert.equal(n,3);assert.equal(opt.dialog,true);assert.equal(opt.interactive,true);
  assert.equal(opt.ratio,undefined);assert.equal(opt.targets.length,1);
  assert.deepEqual(opt.instances.map(i=>[i.value,...i.types]),[[1,"fire"],[2,"cold"]]);
  assert.equal(message.flags[ID].damageInstances[0].value,3);
});
test("Recusa dano sem seleção, sem propriedade ou com resultado zero",async()=>{
  canvas.tokens.controlled=[];game.user.character=actor;await openDamage(card(),false);
  target.isOwner=false;canvas.tokens.controlled=[{actor:target}];await openDamage(card(),false);
  target.isOwner=true;await openDamage(card([1]),true);
  assert.equal(calls.length,0);assert.equal(messages.length,3);
});
test("Duplo clique, cancelamento e falha não disparam nova aplicação automática",async()=>{
  let count=0, release;
  pf1.documents.ActorPF.applyDamage=async()=>{count++;return new Promise(resolve=>{release=resolve;});};
  const one=openDamage(card(),false);await openDamage(card(),true);assert.equal(count,1);
  release(false);assert.equal(await one,false);
  pf1.documents.ActorPF.applyDamage=async()=>{count++;throw new Error("falha");};
  await assert.rejects(openDamage(card(),true),/falha/);assert.equal(count,2);
  pf1.documents.ActorPF.applyDamage=async()=>{count++;return true;};
  await openDamage(card(),true);assert.equal(count,3);
});
test("PV zero, dano letal e não letal, exceções e estabilização",()=>{
  assert.deepEqual([...desiredConditions(character(0))],["disabled"]);
  assert.deepEqual([...desiredConditions(character(-2))],["dying","unconscious"]);
  assert.deepEqual([...desiredConditions(character(4,4))],["staggered"]);
  assert.deepEqual([...desiredConditions(character(4,5))],["unconscious"]);
  assert.equal(desiredConditions(character(-12)),null);
  const a=character(-1);a.statuses.add("stable");assert.equal(desiredConditions(a),null);
  a.statuses.clear();a.items.push({type:"feat",name:"Duro de Matar"});assert.equal(desiredConditions(a),null);
});
test("Mestre ativo sincroniza uma vez e só apaga os efeitos próprios após cura",async()=>{
  const change={system:{attributes:{hp:{value:0}}}};
  actor.system.attributes.hp.value=0;
  await Promise.all([updateHealth(actor,change),updateHealth(actor,change)]);
  assert.equal(actor.effects.length,1);
  actor.system.attributes.hp.value=-1;await updateHealth(actor,change);
  assert.deepEqual([...actor.statuses],["dying","unconscious"]);
  actor.system.attributes.hp.value=10;await updateHealth(actor,change);
  assert.deepEqual([...actor.statuses],[]);
  actor.statuses.add("unconscious");actor.effects.push({parent:actor,id:"manual",statuses:new Set(["unconscious"])});
  await updateHealth(actor,change);assert.equal(actor.effects[0].id,"manual");
});
test("Imunidade ou um efeito manual do mesmo grupo não é atropelado",async()=>{
  actor.getConditionImmunities=()=>new Set(["disabled"]);
  await setHealthCondition(actor,"disabled",true);assert.equal(actor.effects.length,0);
  actor.statuses.add("stable");await setHealthCondition(actor,"dying",true);assert.equal(actor.effects.length,0);
});
test("Níveis negativos e somente um mestre fazem a atualização",async()=>{
  registerConditions(registry);
  actor.system.attributes.energyDrain=2;
  const change={"system.attributes.energyDrain":2};
  game.users.activeGM.id="other";await updateHealth(actor,change);assert.equal(actor.effects.length,0);
  game.users.activeGM.id="gm";await updateHealth(actor,change);assert(actor.statuses.has("energyDrained"));
  actor.system.attributes.energyDrain=0;await updateHealth(actor,change);assert(!actor.statuses.has("energyDrained"));
});
test("Buff só aparece com alvo permitido, nome único, magia concluída e confirmação",async()=>{
  let count=0;
  const item={id:"b",type:"buff",name:"Bênção",activeState:false,setActive:async()=>{count++;}};
  target.items=new Map([["b",item]]);
  target.items[Symbol.iterator]=target.items.values;
  const use={actor,item:{type:"spell",name:"bênção"},shared:{targets:new Set([{actor:target},{actor:target}])}};
  assert.equal(buffMatches(use).length,1);
  target.isOwner=false;assert.equal(buffMatches(use).length,0);target.isOwner=true;
  target.items.set("other",{...item});assert.equal(buffMatches(use).length,0);target.items.delete("other");
  foundry.applications.api.DialogV2.confirm=async()=>false;
  await afterAction({...use});assert.equal(count,0);
  foundry.applications.api.DialogV2.confirm=async()=>true;
  await afterAction(use);await afterAction(use);assert.equal(count,1);
  item.activeState=true;assert.equal(buffMatches(use).length,0);
});
test("Inicialização sem funções removidas, com parâmetros seguros e comandos isolados",async()=>{
  await import("../src/main.js?load-normal");
  assert.deepEqual([...hooks.keys()],["pf1.register.Conditions","init","ready"]);
  hooks.get("pf1.register.Conditions")[0](registry);hooks.get("init")[0]();hooks.get("ready")[0]();
  assert(!settings.health && !settings.buffs && !settings.movement && !settings.levels);
  assert.equal(settings.restrictions,"warn");
  assert.equal(hooks.get("chatMessage")[0](null,"/r 1d20"),undefined);
  assert.equal(hooks.get("chatMessage")[0](null,"/assunto"),undefined);
  assert.equal(hooks.get("pf1.action.prepared")[0]({actor,action:{}}),undefined);
  assert.deepEqual(Object.keys(foundry.applications.sidebar.tabs.ChatLog.CHAT_COMMANDS).sort(),
    ["as","atualizar","buffs","draco","meta","preparar"]);
  assert(hooks.has("updateCombat"));
  await new Promise(r=>setTimeout(r,0));
  assert.equal(settings.schemaVersion,2);
  const info=game.modules.get(ID).api.diagnostic();
  assert.equal(info.damage,true);assert.equal(info.registered.length,8);assert.equal(info.actionsSeen,1);
  assert(!hooks.has("pf1RegisterConditions") && !hooks.has("pf1PreActionUse"));
});
test("Na presença do Nevela original nenhuma automação da beta é iniciada",async()=>{
  game.modules.set(CONFLICTS[0],{id:CONFLICTS[0],active:true});
  await import("../src/main.js?load-conflict");
  hooks.get("pf1.register.Conditions")[0](registry);hooks.get("init")[0]();hooks.get("ready")[0]();
  assert(!registry.has("anchored"));assert(!hooks.has("chatMessage"));assert(!hooks.has("updateActor"));
  assert.deepEqual(Object.keys(foundry.applications.sidebar.tabs.ChatLog.CHAT_COMMANDS),[]);
  for(const h of ["updateCombat","pf1.action.prepared","pf1.action.finished","preMoveToken","renderChatMessageHTML"]) assert(!hooks.has(h),h);
  assert.equal(messages.length,1);
});

test("Macros do NAS mantêm os formatos básicos e passam pelo mesmo validador",()=>{
  const parse = input => parseDamage(macroExpression(input),types);
  const expected = [{formula:"1d8+5",types:["fire"]}];
  assert.deepEqual(parse("type: fire, for: 1d8+5"),expected);
  assert.deepEqual(parse({formula:"1d8 + 5",damageTypes:["fire"]}),expected);
  assert.deepEqual(parse({components:[{formula:"1d8+5",damageType:"fire"},{formula:"2",damageTypes:["cold","acid"]}]}),
    [...expected,{formula:"2",types:["cold","acid"]}]);
  assert.deepEqual(parse({mixedDamage:"1d8+5 fogo"}),expected);
  assert.throws(()=>parse({formula:"d20",damageTypes:["desconhecido"]}));
});
test("Preserva uma API de macro já registrada e acusa modelo de dano incompatível",async()=>{
  const custom = {roll:()=>null};
  globalThis.ASDamage=custom;
  pf1.models.action.DamagePartModel=class {constructor(){this.types=[];}};
  await import("../src/main.js?broken-model");
  hooks.get("pf1.register.Conditions")[0](registry);
  hooks.get("init")[0]();hooks.get("ready")[0]();
  assert.equal(globalThis.ASDamage,custom);
  assert.equal(game.modules.get(ID).api.diagnostic().damage,false);
  assert(messages[0].includes("incompleta"));
});

test("Sistema incompatível (dnd5e): nenhum comando ou automação é registrado",async()=>{
  game.system={id:"dnd5e",version:"3.0"};
  await import("../src/main.js?load-dnd5e");
  assert.deepEqual([...hooks.keys()],["pf1.register.Conditions","init","ready"]);
  hooks.get("pf1.register.Conditions")[0](registry);hooks.get("init")[0]();hooks.get("ready")[0]();
  assert.deepEqual(Object.keys(foundry.applications.sidebar.tabs.ChatLog.CHAT_COMMANDS),[]);
  for(const h of ["chatMessage","updateActor","updateCombat","pf1.action.prepared","pf1.action.finished","preMoveToken","renderChatMessageHTML"])
    assert(!hooks.has(h),h);
  assert(!registry.has("anchored"));
  assert.equal(game.modules.get(ID).api,undefined);
});

import {judge,net,mitigation,die} from "../operations.js";
test("CA e críticos",()=>{
 assert.equal(judge(1,80,10).hit,false);
 assert.deepEqual(judge(20,20,80),{hit:true,threat:true});
 assert.equal(judge(19,24,25,19).threat,false);
 assert.equal(judge(19,25,25,19).threat,true);
 assert.equal(die({terms:[{faces:20,results:[{result:19,active:false},{result:7}]}]}),7);
 assert.throws(()=>judge(0,0,5));
});
test("Defesas e arredondamento por parcela",()=>{
 const raw="DR 5/magic; Immune electricity, sleep; Resist fire 10; SR 24 Weaknesses vulnerability to cold OFFENSE";
 assert.equal(mitigation(raw,"fire").res,10);
 assert(mitigation(raw,"electricity").immune);
 assert(mitigation(raw,"cold").vuln);
 assert.equal(net(11,5),6);
 assert.equal(net(11,0,10,false,false,true),0);
 assert.equal(net(11,0,0,true),0);
 assert.equal(net(11,0,0,false,true),16);
 assert.throws(()=>net(5,2,3));
});
