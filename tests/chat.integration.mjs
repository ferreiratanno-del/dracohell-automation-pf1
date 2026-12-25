// Interface tests for the damage card. No external dependencies: a minimal
// fake DOM stands in for the browser, so this runs anywhere Node 20+ runs:
//   node --test tests/chat.integration.mjs
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {ID} from "../src/shared.js";
import {renderCard} from "../src/damage.js";

class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.className = ""; this.listeners = {}; this.disabled = false; }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  querySelector(sel) {
    const cls = sel.replace(".", "");
    const walk = el => el.children.flatMap(c => [c, ...walk(c)]);
    return walk(this).find(el => el.className.split(" ").includes(cls)) ?? null;
  }
  async click() {
    const event = {preventDefault() {}, stopPropagation() {}};
    for (const fn of this.listeners.click ?? []) await fn(event);
  }
}

const types = new Map(["fire", "slashing"].map(id => [id, {name: id}]));
let calls, messages, root, message;
function card(values = [5]) {
  const damageInstances = values.map((value, i) => ({value, types: [i ? "slashing" : "fire"]}));
  return {id: "m" + Math.random(), uuid: "ChatMessage.x", isContentVisible: true,
    rolls: values.map(total => ({total})),
    flags: {[ID]: {source: "command", damageRoll: true, schema: 1, damageInstances,
      damageTotal: values.reduce((a, b) => a + b, 0)}}};
}
function buttons() { return root.querySelector(".dracohell-pf1-controls")?.children ?? []; }

beforeEach(() => {
  calls = []; messages = [];
  globalThis.document = {createElement: tag => new El(tag)};
  globalThis.ui = {notifications: Object.fromEntries(["info", "warn", "error"].map(k => [k, x => messages.push(x)]))};
  globalThis.game = {settings: {get: () => false}};
  globalThis.canvas = {tokens: {controlled: []}};
  globalThis.pf1 = {registry: {damageTypes: types},
    models: {action: {DamagePartModel: class { constructor({types, formula}) { this.types = new Set(types); this.formula = formula; } }}},
    documents: {ActorPF: {applyDamage: async (...args) => { calls.push(args); return true; }}}};
  root = new El("li");
  const content = new El("div"); content.className = "message-content"; root.appendChild(content);
  message = card();
});

test("Cartão /as 5 fogo mostra Aplicar 5 e Metade 2, sem duplicar ao re-renderizar", () => {
  renderCard(message, root);
  assert.deepEqual(buttons().map(b => b.textContent), ["Aplicar 5", "Metade 2"]);
  renderCard(message, root);
  assert.equal(buttons().length, 2);
});

test("Metade 2 sem token selecionado orienta a selecionar e não aplica dano", async () => {
  renderCard(message, root);
  await buttons()[1].click();
  assert.equal(calls.length, 0);
  assert(messages.some(m => m.includes("Selecione no mapa quem vai receber o dano")));
});

test("Aplicar com token controlado envia o total e as instâncias tipadas ao PF1", async () => {
  const actor = {name: "Alvo", isOwner: true};
  canvas.tokens.controlled = [{actor}];
  message = card([3, 3]);
  renderCard(message, root);
  assert.deepEqual(buttons().map(b => b.textContent), ["Aplicar 6", "Metade 3"]);
  await buttons()[1].click();
  assert.equal(calls.length, 1);
  const [amount, opt] = calls[0];
  assert.equal(amount, 3);
  assert.deepEqual(opt.instances.map(i => [i.value, ...i.types]), [[1, "fire"], [2, "slashing"]]);
  assert.deepEqual(opt.targets, [actor]);
  assert.equal(opt.dialog, true);
});

test("Clique duplo durante a aplicação não dispara uma segunda vez; cancelar libera o botão", async () => {
  const actor = {name: "Alvo", isOwner: true};
  canvas.tokens.controlled = [{actor}];
  let release;
  pf1.documents.ActorPF.applyDamage = () => { calls.push(1); return new Promise(r => { release = r; }); };
  renderCard(message, root);
  const first = buttons()[0].click();
  await buttons()[0].click();
  assert.equal(calls.length, 1);
  release(false); // PF1 dialog cancelled
  await first;
  assert.equal(buttons()[0].disabled, false);
  pf1.documents.ActorPF.applyDamage = async (...args) => { calls.push(args); return true; };
  await buttons()[0].click();
  assert.equal(calls.length, 2);
});
