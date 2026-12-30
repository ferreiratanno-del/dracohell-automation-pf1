import { MODULE, ID, getSetting, report } from './shared.js';

const HEALTH_CONDITION_FLAG = 'healthCondition';
const HEALTH_CONDITIONS = new Set(['dead','unconscious', 'staggered', 'dying', 'stable', 'disabled', 'energyDrained']);

export async function setHealthCondition(actor, conditionId, enabled) {
  if (!HEALTH_CONDITIONS.has(conditionId)) throw new Error(`Unsupported health condition: ${conditionId}`);

  if (enabled) {
    if (actor.statuses?.has(conditionId)) return;

    if (actor.getConditionImmunities().has(conditionId)) return;
    const tracks = pf1.registry.conditions.trackedConditions();
    const peers = tracks.filter(track => track.includes(conditionId))
      .flatMap(track => track.filter(id => id !== conditionId));

    for (const id of peers) {
      if (HEALTH_CONDITIONS.has(id)) await setHealthCondition(actor, id, false);
    }
    if (peers.some(id => actor.statuses?.has(id))) return;

    return actor.setCondition(conditionId, {
      transfer: false,
      flags: { [MODULE.ID]: { [HEALTH_CONDITION_FLAG]: conditionId } }
    });
  }

  const allowedStatuses = new Set([conditionId, ...(pf1.registry.conditions.get(conditionId)?.statuses ?? [])]);
  const ids = Array.from(actor.effects ?? []).filter(effect =>
    effect.parent === actor && !effect.origin && !effect.transfer &&
    effect.flags?.[MODULE.ID]?.[HEALTH_CONDITION_FLAG] === conditionId &&
    effect.statuses?.has(conditionId) &&
    Array.from(effect.statuses).every(id => allowedStatuses.has(id))
  ).map(effect => effect.id);
  if (ids.length) return actor.deleteEmbeddedDocuments('ActiveEffect', ids);
}

// Process the latest document state only on one GM client. Writes are serialized per actor.
const queues = new WeakMap();
const healthIds = ["disabled", "dying", "unconscious", "staggered"];
export function desiredConditions(actor, death=false) {
  const hp = actor.system?.attributes?.hp;
  const lethal = hp?.value;
  const nonlethal = hp?.nonlethal ?? 0;
  const con = actor.system?.abilities?.con?.total;
  if (!Number.isFinite(lethal) || !Number.isFinite(nonlethal) || nonlethal < 0 ||
      !(hp?.max > 0) || !Number.isFinite(con) || con <= 0) return null;
  if (actor.statuses.has("dead")) return null;
  if (lethal <= -con) {
    if (!death || actor.system?.abilities?.con?.isAbsent || actor.getConditionImmunities?.()?.has("dead")) return null;
    if (Array.from(actor.items ?? []).some(i=>/hard to kill|difícil de matar|deathless|beyond morality/i.test(i.name)))return null;
    return new Set(["dead"]);
  }
  if(actor.statuses.has("stable"))return null;
  if (lethal < 0) {
    // Do not guess an exception when an actor may stay conscious at negative HP.
    if (Array.from(actor.items ?? []).some(i => i.type === "feat" &&
        /diehard|duro de matar|deathless|ferocidade|ferocity|hard to kill/i.test(i.name))) return null;
    return new Set(["dying","unconscious"]);
  }
  if (nonlethal > lethal) return new Set(["unconscious"]);
  if (lethal === 0) return new Set(["disabled"]);
  return new Set(nonlethal === lethal ? ["staggered"] : []);
}

async function reconcile(actor, hpChanged, levelsChanged) {
  if (game.users?.activeGM?.id !== game.user.id || !game.user.isGM || !actor.isOwner) return;
  if (levelsChanged && getSetting("levels") &&
      pf1.registry.conditions.get("energyDrained")?.namespace === ID) {
    const levels = actor.system?.attributes?.energyDrain;
    if (Number.isFinite(levels)) await setHealthCondition(actor, "energyDrained", levels > 0);
  }
  if (!hpChanged || !getSetting("health")) return;
  const rules = game.settings.get("pf1", "healthConfig")?.getActorConfig?.(actor)?.rules;
  if (!rules || rules.useWoundsAndVigor) return;
  const monk="monks-combat-details";
  const conflict=game.modules.get(monk)?.active && game.settings.get(monk,"auto-defeated")!=="none";
  const desired = desiredConditions(actor,getSetting("death")&&!conflict);
  if (desired === null) return;
  for (const id of healthIds) if (!desired.has(id)) await setHealthCondition(actor,id,false);
  for (const id of desired) await setHealthCondition(actor,id,true);
}

export function updateHealth(actor, change) {
  if (!game.user.isGM || game.users?.activeGM?.id !== game.user.id || !actor?.isOwner ||
      !["character","npc"].includes(actor.type)) return;
  const attrs = change?.system?.attributes;
  const hpChanged = getSetting("health") && (change?.system?.abilities?.con !== undefined || ["value","offset","nonlethal"].some(k =>
    attrs?.hp?.[k] !== undefined || change?.["system.attributes.hp." + k] !== undefined));
  const levelChanged = getSetting("levels") &&
    (attrs?.energyDrain !== undefined || change?.["system.attributes.energyDrain"] !== undefined);
  if (!hpChanged && !levelChanged) return;
  const task = (queues.get(actor) ?? Promise.resolve())
    .then(() => reconcile(actor, hpChanged, levelChanged))
    .catch(err => report("Não foi possível sincronizar as condições",err));
  queues.set(actor, task);
  return task;
}

