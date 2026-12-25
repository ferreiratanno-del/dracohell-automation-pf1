// Adapted from NAS 3.0.3, src/features/automation/conditions/registry.js.
// The system provides burning and squeezing. The separate severe condition is optional.
import {ID, getSetting, warn} from "./shared.js";

const penalty = (target, value) => ({formula:String(value), operator:"add", target, type:"untyped", priority:0});
export const definitions = {
  anchored: {},
  concealed: {},
  energyDrained: {icon:"drained"},
  fascinated: {changes:[penalty("skill.per", -4)]},
  dracoGrappling: {icon:"grappling", changes:[penalty("dexPen",-4),penalty("attack",-2),penalty("cmb.grapple",2)]},
  squeezed: {changes:[penalty("attack",-4),penalty("ac",-4)], flags:["loseDexToAC"]},
  immobilized: {},
  slowed: {}
};

export function registerConditions(registry) {
  if (!registry || typeof registry.has !== "function" || typeof registry.register !== "function")
    throw new Error("O PF1 não entregou o registro de condições.");
  const result = {added:[], reused:[], conflicts:[], errors:[]};
  for (const [key, data] of Object.entries(definitions)) {
    if (registry.has(key)) {
      (registry.get(key)?.namespace === ID ? result.reused : result.conflicts).push(key);
      continue;
    }
    // A blank track is invalid in PF1 12. Do not rewrite an existing track or change native statuses.
    const value = {
      name:"DracohellPF1.conditions." + key,
      texture:"modules/" + ID + "/src/icons/" + (data.icon ?? key) + ".svg",
      track:null,
      mechanics:{changes:structuredClone(data.changes || []), flags:[...(data.flags || [])], contexts:[]},
      statuses:[], showInAction:true, showInDefense:true
    };
    try {
      registry.register(ID, key, value);
      result.added.push(key);
    } catch (error) {
      console.error(ID, "Falha no registro", key, error);
      result.errors.push(key);
    }
  }
  return result;
}

// NAS checks, moved from the old ActionUse pipeline to cancellable, synchronous hooks.
const hasOurs = (actor,id) => actor?.statuses?.has(id) && pf1.registry.conditions.get(id)?.namespace === ID;
function restrict(actor, reason) {
  const mode = getSetting("restrictions");
  if (mode === "off") return;
  warn((actor.name || "Personagem") + ". " + reason + (mode === "strict" ? " Ação cancelada." : ""));
  if (mode === "strict") return false;
}
export function beforeAction(use) {
  const actor = use?.actor ?? use?.token?.actor;
  if (!actor?.statuses || !use.action) return;
  const type = use.action.activation?.type;
  if (actor.statuses.has("dying") && !actor.statuses.has("stable") && actor.statuses.has("unconscious"))
    return restrict(actor,"Está morrendo e inconsciente.");
  if (actor.statuses.has("nauseated") && type && !["move","nonaction","passive"].includes(type))
    return restrict(actor,"Durante a náusea, só cabe uma ação de movimento.");
  if (hasOurs(actor,"squeezed") && (use.action.hasAttack || ["attack","aoo"].includes(type)))
    return restrict(actor,"Está espremido demais para atacar.");
}
export function beforeConcentration(actor, _profile, _options) {
  if (actor?.statuses?.has("nauseated")) return restrict(actor, "A náusea impede a concentração.");
}
export function beforeMove(token) {
  if (!getSetting("movement") || game.user.isGM) return;
  if (hasOurs(token.actor,"anchored") || hasOurs(token.actor,"immobilized")) {
    warn("Ficha imobilizada. O mestre pode deslocar o token.");
    return false;
  }
}
