import {ID, registerSettings, blockedReason, report} from "./shared.js";
import {beforeAction, beforeConcentration, beforeMove, registerConditions, definitions} from "./conditions.js";
import {damageCommand, renderCard, macroRoll} from "./damage.js";
import {updateHealth} from "./healthConditions.js";
import {afterAction, registerBuffFeatures, runMigration} from "./buffs.js";

let registration = null;
let initialized = false;
let active = false;
let actionsSeen = 0;
let cardsSeen = 0;
let lastError = "";

function describe() {
  const pf = globalThis.pf1;
  const conditions = pf?.registry?.conditions;
  const registered = Object.keys(definitions).filter(key => conditions?.get?.(key)?.namespace === ID);
  const missing = Object.keys(definitions).filter(k => !registered.includes(k));
  let damage = typeof pf?.documents?.ActorPF?.applyDamage === "function" &&
    typeof pf?.models?.action?.DamagePartModel === "function" &&
    typeof pf?.registry?.damageTypes?.entries === "function" &&
    typeof globalThis.foundry?.dice?.Roll === "function" &&
    typeof globalThis.CONFIG?.ChatMessage?.documentClass?.applyMode === "function";
  if (damage) {
    // Probe the real model once without applying damage, making a roll or creating a document.
    try {
      const model = new pf.models.action.DamagePartModel({types:["fire"],formula:"5"});
      model.value = 5;
      damage = model.value === 5 && model.types?.has?.("fire") === true && pf.registry.damageTypes.has("fire");
    } catch (error) {
      damage = false;
      lastError = error.message;
    }
  }
  return {version:game.modules.get(ID)?.version, core:game.version, system:game.system.version,
    registered, missing, damage, actionsSeen, cardsSeen, lastError};
}

function diagnostic() {
  const d = describe();
  const {DialogV2} = foundry.applications.api;
  const section = document.createElement("section");
  const lines = [
    "Foundry " + d.core + " | PF1 " + d.system + " | Beta " + d.version,
    "Condições registradas " + d.registered.length + "/" + Object.keys(definitions).length + ".",
    ...(d.missing.length ? ["Ausentes ou em uso por outro módulo • " + d.missing.join(", ")] : []),
    "API de dano " + (d.damage ? "disponível." : "incompleta. Não aplique dano por esta beta."),
    "Nesta sessão, " + d.actionsSeen + " ações passaram pelo módulo e " + d.cardsSeen + " cartões de dano foram processados.",
    "Experimente /as 5 fogo. Selecione um token de teste, clique em Metade 2 e confira o alvo e o valor antes de confirmar.",
    "Os ataques de ficha usam os controles originais do PF1. Em Configurações de módulos você pode habilitar os recursos opcionais.",
    ...(lastError ? ["Última falha • " + lastError] : [])
  ];
  for (const line of lines) {
    const p = document.createElement("p");
    p.textContent = line;
    section.appendChild(p);
  }
  return DialogV2.prompt({window:{title:"Dracohell | Diagnóstico local"},content:section.outerHTML,ok:{label:"Fechar"},rejectClose:false});
}

function runCommand(command, args) {
  return Promise.resolve()
    .then(() => command === "draco" ? diagnostic() : damageCommand(args ?? ""))
    .catch(err => { lastError = err.message; report("Comando /" + command, err); });
}

function onChat(_log, message) {
  const match = /^\/(as|draco)(?:\s+([\s\S]+))?$/i.exec(message.trim());
  if (!match) return;
  void runCommand(match[1].toLowerCase(), match[2] ?? "");
  // Foundry checks for a synchronous false before processing regular messages.
  return false;
}

// Foundry 14 validates slash commands against ChatLog.CHAT_COMMANDS before the
// chatMessage hook runs, so /as and /draco must be registered there or the chat
// rejects them as invalid commands. Returning false keeps the command from
// also creating an empty chat message.
function registerChatCommands() {
  const commands = globalThis.foundry?.applications?.sidebar?.tabs?.ChatLog?.CHAT_COMMANDS;
  if (!commands) return false;
  for (const command of ["draco", "as"]) {
    if (commands[command]) continue;
    commands[command] = {
      rgx: new RegExp("^\\/(?<command>" + command + ")(?:\\s+(?<args>[\\s\\S]+))?$", "i"),
      fn: async (_cmdId, match) => {
        await runCommand(command, match?.groups?.args ?? "");
        return false;
      }
    };
  }
  return true;
}

// The PF1 registry can be constructed inside its init handler, before this module's init.
// Listen as soon as the module is imported. No side effects when an old suite is enabled.
Hooks.on("pf1.register.Conditions", registry => {
  if (blockedReason(globalThis.game)) return;
  try { registration = registerConditions(registry); }
  catch (err) { lastError = err.message; console.error(ID,err); }
});

Hooks.once("init", () => {
  if (blockedReason(globalThis.game)) return;
  try {
    registerSettings();
    registerChatCommands();
    // Bind before Foundry renders previously saved messages.
    Hooks.on("renderChatMessageHTML", (message,root) => {
      if (!message?.flags?.[ID]?.damageRoll || !globalThis.pf1?.registry?.damageTypes) return;
      cardsSeen++;
      renderCard(message,root);
    });
    initialized = true;
  } catch (err) {
    lastError = err.message;
    console.error(ID,err);
  }
});

Hooks.once("ready", () => {
  const stop = blockedReason(game);
  if (stop || !initialized) {
    if (game.user.isGM) ui.notifications.error("Dracohell inativo. " + (stop || lastError),{permanent:true});
    return;
  }
  if (active) return;
  active = true;
  registerBuffFeatures();
  void runMigration();
  Hooks.on("pf1.action.prepared", use => { actionsSeen++; return beforeAction(use); });
  Hooks.on("pf1.roll.concentration.configure", beforeConcentration);
  Hooks.on("pf1.action.finished", use => { void afterAction(use).catch(e => report("Buff",e)); });
  Hooks.on("preMoveToken", beforeMove);
  Hooks.on("updateActor", updateHealth);
  Hooks.on("chatMessage", onChat);
  const module = game.modules.get(ID);
  if (module) module.api = Object.freeze({diagnostic:describe,roll:macroRoll});
  if (!("ASDamage" in globalThis)) globalThis.ASDamage = Object.freeze({roll:macroRoll});
  const d = describe();
  if (game.user.isGM) {
    if (!registration || d.missing.length || !d.damage)
      ui.notifications.warn("Dracohell | Integração incompleta. Confira /draco no chat.", {permanent:true});
    else ui.notifications.info("Dracohell PF1 beta | Digite /draco para conferir as integrações.");
  }
});
