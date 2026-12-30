export const ID = "dracohell-automation-pf1";
export const MODULE = Object.freeze({ID});
export const CONFLICTS = ["nevelas-automation-suite", "pf1-automate-damage", "pf1-improved-conditions"];
export const getSetting = key => game.settings.get(ID, key);
export const warn = message => ui.notifications.warn("Dracohell | " + message);
export function report(place, error) {
  console.error(ID, place, error);
  ui.notifications.error("Dracohell | " + place + ". " + (error?.message || "Verifique o console."));
}

export function blockedReason(world) {
  const system = world?.system;
  const [major,minor] = String(system?.version ?? "").split(".").map(Number);
  const generation = Number(world?.release?.generation ?? String(world?.version).split(".")[0]);
  if (generation !== 14 || system?.id !== "pf1" || major !== 12 || !(minor >= 1))
    return "Esta beta requer Foundry 14 e Pathfinder 1 na versão 12.1 ou superior da série 12.";
  if (typeof world?.modules?.get !== "function") return "Ainda não foi possível verificar os módulos.";
  const enabled = CONFLICTS.map(id => world.modules.get(id)).filter(m => m?.active);
  return enabled.length ? "Para evitar automações duplicadas, desative " + enabled.map(m => m.title || m.id).join(", ") + "." : "";
}

export function registerSettings() {
  const setting = (name, hint, value, choices) => ({
    scope:"world", config:true, name, hint,
    type: choices ? String : Boolean, default:value, ...(choices ? {choices} : {})
  });
  const settings = {
    restrictions: setting("Ações durante condições", "Avisa sobre náusea, agonia e compressão severa. No modo restrito, a ação incompatível é cancelada.", "warn",
      {off:"Desligado", warn:"Só avisar", strict:"Bloquear ações incompatíveis"}),
    health: setting("Condições por pontos de vida", "Opcional. O mestre ativo controla incapacitado, morrendo, inconsciente e cambaleante. Use com PV comuns, sem regras especiais. A morte tem configuração separada.", false),
    levels: setting("Níveis negativos", "Marca ou remove o indicador de drenagem de energia quando o total mudar. As penalidades ficam a cargo do sistema.", false),
    buffs: setting("Sugerir buffs já presentes na ficha", "Ao concluir uma magia, procura nos alvos um único buff inativo com o mesmo nome. Pede confirmação antes de ativar. Sem alvos, procura no conjurador.", false),
    directDamage: setting("Dano direto, sem diálogo", "Aplicar/Metade aplica na hora, sem abrir a janela do PF1. ATENÇÃO: sem o diálogo, o PF1 não desconta resistências, RD nem imunidades — use só em alvos sem essas defesas. Desligado, pede confirmação no diálogo, onde o PF1 calcula tudo.", false),
    reactions: setting("Efeitos ao acertar","Se o item tiver flag hitCondition do modulo, pede confirmacao e aplica a condicao no alvo.",false),
    death: setting("Morte por Constituição", "Apenas com saúde automática ativa e derrota automática do Monk desligada. Não ressuscita nem remove morte manual.",false),
    tracker: setting("Rastreador de acoes","Alertas locais por combatente em combate. Não bloqueia ações extras.",false),
    metamagic: setting("Metamagic (/meta)","Comando /meta cria copia da magia com talento metamagic e nivel ajustado.",false),
    spellbook: setting("Preparacao de spellbook (/preparar)","Comando /preparar restaura as preparacoes diarias das magias do token selecionado.",false),
    buffbook: setting("Compendio de buffs (/buffs)","Comando /buffs aplica buff comum do catalogo no token selecionado.",false),
    schemaVersion:{name:'Versao do esquema',hint:'Uso interno da migracao.',scope:'world',config:false,type:Number,default:0},movement: setting("Restringir deslocamento de jogadores", "Impede jogadores de mover fichas com Ancorado ou Imobilizado. O mestre continua podendo mover os tokens.", false)
  };
  for (const [key,data] of Object.entries(settings)) game.settings.register(ID, key, data);
}

