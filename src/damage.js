// Port of the typed damage command, component rolls and half-damage cards in NAS 3.0.3.
// PF1 12.1 handles target-specific immunities, resistance, DR and HP in its own dialog.
import {ID, warn, report, getSetting} from "./shared.js";

const inputExample = "Use /as 2d6+3 fogo ou /as 1d8 corte + 1d6 fogo.";
const normalize = ref => String(ref ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/gu,"");
const aliases = new Map(Object.entries({
  fogo:"fire", frio:"cold", gelo:"cold", eletrico:"electricity", eletricidade:"electricity",
  acido:"acid", sonico:"sonic", corte:"slashing", cortante:"slashing", perfuracao:"piercing",
  perfurante:"piercing", impacto:"bludgeoning", contundente:"bludgeoning", forca:"force",
  negativo:"negative", positivo:"positive", "nao letal":"nonlethal", "sem tipo":"untyped"
}));

export function resolveType(ref, registry) {
  const token = normalize(ref);
  if (!token) throw new Error(inputExample);
  const alias = aliases.get(token) ?? token;
  if (alias === "untyped") return alias;
  for (const [id, type] of registry.entries()) {
    if ([id, type.name, type.shortName].some(t => t && [token,alias].includes(normalize(t)))) return id;
  }
  throw new Error("Tipo de dano desconhecido. Confira “" + String(ref).slice(0,40) + "”.");
}

export function parseDamage(text, registry) {
  const input = String(text || "").trim();
  if (!input || input.length > 240) throw new Error(inputExample);
  // Spaces separate components. A bare + or - inside a dice expression denotes a modifier.
  const groups = input.split(/\s+\+\s+(?=\d|d\d)/i);
  if (groups.length > 12) throw new Error("Use até 12 componentes de dano.");
  return groups.map(group => {
    const match = /^((?:\d{0,3}d\d{1,4}|\d{1,5})(?:[+-](?:\d{0,3}d\d{1,4}|\d{1,5}))*)\s+(.+)$/i.exec(group);
    if (!match || !/^[\p{L}\p{N} .,/_+-]+$/u.test(match[2])) throw new Error(inputExample);
    const formula = match[1].toLowerCase();
    let diceCount = 0;
    for (const m of formula.matchAll(/(\d*)d(\d+)/g)) {
      const number = Number(m[1] || 1);
      diceCount += number;
      if (number < 1 || diceCount > 100 || Number(m[2]) < 1 || Number(m[2]) > 1000)
        throw new Error("Cada componente aceita até 100 dados de 1 a 1000 faces.");
    }
    const types = [...new Set(match[2].split(/[,/+]/).map(type => resolveType(type,registry)))];
    if (types.length > 8) throw new Error("Use até 8 tipos por componente.");
    return {formula, types};
  });
}

export async function createCard(expr) {
  const registry = pf1.registry.damageTypes;
  const parts = parseDamage(expr,registry);
  const Roll = foundry.dice.Roll;
  const Chat = CONFIG.ChatMessage.documentClass;
  const rolls = [], damageInstances = [], snippets = [];
  for (const {formula,types} of parts) {
    const roll = await new Roll(formula).evaluate();
    if (!Number.isSafeInteger(roll.total) || roll.total < 0)
      throw new Error("O dano deve ser inteiro e não pode ser negativo.");
    rolls.push(roll);
    damageInstances.push({types, value:roll.total});
    const label = document.createElement("strong");
    label.textContent = types.map(t => registry.get(t)?.name || t).join(", ");
    snippets.push(label.outerHTML + await roll.render());
  }
  const damageTotal = damageInstances.reduce((n,p) => n + p.value, 0);
  const data = {
    speaker:Chat.getSpeaker(), rolls,
    content:snippets.join("") + "<p><strong>Total de dano " + damageTotal + "</strong></p>",
    flags:{[ID]:{source:"command", damageRoll:true, damageInstances, damageTotal, schema:1}}
  };
  // Do not force a private or blind roll into public chat.
  return Chat.create(Chat.applyMode(data));
}

export async function damageCommand(args) {
  let expr = args.trim();
  if (!expr) {
    expr = await foundry.applications.api.DialogV2.prompt({
      window:{title:"Dracohell | Rolar dano"},
      content:'<p>Digite a rolagem e o tipo. Para misturar tipos, use 1d8 corte + 1d6 fogo.</p><input required name="damage" maxlength="240" value="2d6 fogo" autofocus>',
      ok:{label:"Rolar", callback:(_event,button) => button.form.elements.damage.value},
      rejectClose:false
    });
    if (!expr) return;
  }
  return createCard(expr);
}

// Do not take amounts from an HTML button. Check the message against the evaluated rolls.
export function cardParts(message, registry) {
  const flags = message?.flags?.[ID];
  if (message?.isContentVisible !== true || flags?.schema !== 1 || flags?.damageRoll !== true ||
      flags.source !== "command" || !Array.isArray(flags.damageInstances) ||
      !flags.damageInstances.length || flags.damageInstances.length > 12 ||
      message.rolls?.length !== flags.damageInstances.length) return null;
  let total = 0;
  const parts = [];
  for (const [i,p] of flags.damageInstances.entries()) {
    if (!Number.isSafeInteger(p?.value) || p.value < 0 || p.value !== message.rolls[i]?.total ||
        !Array.isArray(p.types) || !p.types.length || p.types.length > 8 ||
        p.types.some(t => typeof t !== "string" || (t !== "untyped" && !registry.has(t)))) return null;
    total += p.value;
    parts.push({types:[...p.types],value:p.value});
  }
  return Number.isSafeInteger(total) && total > 0 && total === flags.damageTotal ? parts : null;
}

// Distribute rounding in roll order. For 3 + 3, half is 1 + 2, preserving floor(total/2).
export function splitDamage(parts, half) {
  let accumulated = 0;
  return parts.map(({types,value}) => {
    const prior = accumulated;
    accumulated += value;
    return {types:[...types], value:half ? Math.floor(accumulated/2) - Math.floor(prior/2) : value};
  }).filter(p => p.value > 0);
}

const inFlight = new Set();
export async function openDamage(message, half, event, button) {
  const parts = cardParts(message, pf1.registry.damageTypes);
  if (!parts || !message.id || inFlight.has(message.id)) return;
  const targets = [...new Set((globalThis.canvas?.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean))];
  if (!targets.length) return warn("Selecione no mapa quem vai receber o dano.");
  if (targets.some(a => !a.isOwner)) return warn("Você precisa controlar as fichas selecionadas. Peça ao mestre para aplicar.");
  const scaled = splitDamage(parts,half);
  if (!scaled.length) return warn("O dano arredondado é zero.");
  inFlight.add(message.id);
  try {
    const instances = scaled.map(({types,value}) => {
      const part = new pf1.models.action.DamagePartModel({types,formula:String(value)});
      part.value = value;
      if (part.value !== value || !types.every(t => part.types?.has?.(t)))
        throw new Error("O modelo de dano do PF1 não preservou os dados. A aplicação foi interrompida.");
      return part;
    });
    const amount = scaled.reduce((sum,p) => sum+p.value,0);
    // Default: PF1 interactive confirmation. Direct mode skips the dialog;
    // Verified live: without the dialog PF1 does NOT subtract resistance/DR/immunity.
    const direct = getSetting("directDamage") === true;
    return await pf1.documents.ActorPF.applyDamage(amount,{
      targets, instances, message, reference:message.uuid, element:button, event,
      dialog:!direct, interactive:!direct
    });
  } finally {
    inFlight.delete(message.id);
  }
}

export function renderCard(message,root) {
  if (!message?.flags?.[ID]) return;
  const parts = cardParts(message,pf1.registry.damageTypes);
  if (!parts || !root?.querySelector || root.querySelector(".dracohell-pf1-controls")) return;
  const box = root.querySelector(".message-content") || root;
  const panel = document.createElement("div");
  panel.className = "dracohell-pf1-controls flexrow";
  const total = parts.reduce((sum,p) => sum + p.value,0);
  for (const half of [false,true]) {
    const amount = half ? Math.floor(total/2) : total;
    if (!amount) continue;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = (half ? "Metade " : "Aplicar ") + amount;
    btn.title = splitDamage(parts,half).map(p => p.value + " " + p.types.join("/")).join(" + ");
    btn.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      if (inFlight.has(message.id)) return;
      for (const b of panel.children) b.disabled = true;
      try { await openDamage(message,half,event,btn); }
      catch (error) { report("Falha no diálogo de dano. Confira os PV antes de repetir", error); }
      finally { for (const b of panel.children) b.disabled = false; }
    });
    panel.appendChild(btn);
  }
  box.appendChild(panel);
}

// Accept the common ASDamage.roll input forms from the original NAS module.
// The output still takes the exact same limited formula and confirmation path as /as.
export function macroExpression(input) {
  if (typeof input === "string") {
    const m = /^\s*type\s*:\s*([^,]+)\s*,\s*for\s*:\s*([^,]+)\s*$/i.exec(input);
    return m ? m[2].trim().replace(/\s/g,"") + " " + m[1].trim() : input;
  }
  if (typeof input?.mixedDamage === "string") return input.mixedDamage;
  const parts = input?.components ?? [input];
  if (!Array.isArray(parts) || !parts.length || parts.length > 12) throw new Error(inputExample);
  return parts.map(p=>{
    const types = p?.damageTypes ?? p?.damageType ?? ["untyped"];
    const names = Array.isArray(types) ? types : [types];
    if (!names.length || names.some(n=>typeof n !== "string" || !n.trim())) throw new Error(inputExample);
    return String(p?.formula ?? "").replace(/\s/g,"") + " " + names.join("/");
  }).join(" + ");
}
export function macroRoll(input) {
  return createCard(macroExpression(input));
}
