# Dracohell | Resolver golpe

Macro independente para mestre no PF1 12.1. Crie uma macro do tipo Script e cole o código abaixo. A instalação do módulo não cria a macro.

1. Selecione o atacante e marque com T os alvos possíveis. Para distância, selecione apenas um atacante.
2. Escolha uma prioridade se houver vários candidatos. O cálculo usa distância entre centros, proporção de PV ou CA normal. Confira alcance e linha de efeito.
3. Confirme o acerto. Selecione um cartão recente de dano simples rolado pelo mestre ou informe o valor manualmente. Para críticos e parcelas mistas, use o valor manual e trate cada tipo separadamente. Desconte RD apenas uma vez por ataque físico.
4. Revise os valores sugeridos pelo bloco importado, incluindo imunidades e defesas temporárias. Sem bloco, informe as defesas manualmente. O cálculo considera metade, redução e vulnerabilidade simples. O PF1 recebe o valor líquido.
5. Escolha o teste, a CD, o resultado do sucesso e a condição opcional. A condição entra na falha ou sem teste. Duração e imunidade à condição são responsabilidade do mestre.
6. Revise a prévia e confirme. O resumo é privado. A proteção contra repetição cobre os últimos 80 cartões registrados por token. Valores manuais não têm essa proteção. Em caso de erro, confira PV e condições antes de repetir.

```js
function compute(p){
 const {base,block,immune,vulnerable,half}=p
 if(![base,block].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=99999))throw Error('Confira o dano e a redução.')
 if(immune)return 0
 return Math.floor(Math.max(0,Math.floor(base/(half?2:1))-block)*(vulnerable?1.5:1))
}
function saveResult(face,total,dc){return face===20||face!==1&&total>=dc}
function prioritize(rows,strategy){
 const metric=r=>strategy==='weak'?r.ratio:strategy==='easy'?r.ac:r.dist
 return [...rows].sort((a,b)=>metric(a)-metric(b)||a.dist-b.dist||a.ac-b.ac)
}
async function resolveHit(actor,damage,condition){
 const hp=()=>actor.system.attributes.hp
 const before=hp().value,temp=hp().temp||0
 if(damage>0){
 const part=new pf1.models.action.DamagePartModel({types:[],formula:String(damage)})
 part.value=damage
 await pf1.documents.ActorPF.applyDamage(damage,{targets:[actor],instances:[part],dialog:false,interactive:false})
 if(before===hp().value&&temp===(hp().temp||0))throw Error('PV sem alteração. Confira o registro antes de repetir.')
 }
 if(condition&&!actor.statuses.has(condition))await actor.setCondition(condition,true)
 return [before,hp().value,temp,hp().temp||0,condition?actor.statuses.has(condition):null]
}
if(!game.user.isGM||game.system.id!=='pf1')return
const D=foundry.applications.api.DialogV2
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ask=(title,html,label='Continuar')=>D.prompt({window:{title},content:html,ok:{label,callback:(e,b)=>Object.fromEntries(new FormData(b.form))},rejectClose:false})
const select=(k,arr)=>'<select name="'+k+'">'+arr.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select>'
const num=(k,l,v)=>'<label>'+l+'<input type="number" name="'+k+'" value="'+v+'" min="0" max="99999" required step="1"></label>'
const check=(k,l,b)=>'<label><input type="checkbox" name="'+k+'" '+(b?'checked':'')+'>'+l+'</label>'
const targetList=[...game.user.targets],attacker=canvas.tokens.controlled[0]
if(!targetList.length)return ui.notifications.warn('Marque pelo menos um alvo com T.')
if(game.user.dhResolving)return ui.notifications.warn('Já existe uma resolução aberta.')
game.user.dhResolving=true
try{
const rows=targetList.filter(t=>t.actor).map(t=>{
const x=t.actor.system.attributes
return {t,dist:attacker?canvas.grid.measurePath([attacker.center,t.center]).distance:0,ac:x.ac.normal.total,ratio:x.hp.value/Math.max(1,x.hp.max)}
})
if(!rows.length)throw Error('Alvos sem ficha.')
let ordered=rows
if(rows.length>1){
const sort=await ask('Prioridade dos alvos',select('s',[['near','Mais próximo'],['weak','Menor proporção de PV'],['easy','Menor CA normal']])+'<p>Distância entre centros. Confira alcance, obstáculos, altura e aliados.</p>')
if(!sort)return
ordered=prioritize(rows,sort.s)
}
const recent=game.messages.contents.slice(-100).reverse().filter(m=>m.isContentVisible!==false&&m.author?.id===game.user.id&&(!attacker||m.speaker.actor===attacker.actor?.id)&&m.system?.rolls?.attacks?.length)
const hits=[]
for(const m of recent)for(const [j,r] of Array.from(m.system.rolls.attacks).entries()){
const parts=r.damage?.filter(x=>x.options?.type==='normal')||[]
if(parts.length!==1||!Number.isInteger(parts[0].total))continue
hits.push({key:m.id+'-'+j,base:parts[0].total,total:r.attack?.total,types:parts[0].options?.damageType||[],name:m.speaker.alias,crit:!!r.critConfirm,time:new Date(m.timestamp).toLocaleTimeString('pt-BR')})
}
const form=await ask('Dracohell | Resolver golpe','<b>Destinatário</b>'+select('who',ordered.map(({t,dist,ratio,ac},i)=>[i,t.name+' • CA '+ac+' • '+Math.round(ratio*100)+'% PV'+(attacker?' • '+dist+' '+canvas.scene.grid.units:'')]))+'<b>Origem do dano</b>'+select('index',[[-1,'Valor manual ou condição sem dano'],...hits.slice(0,15).map((h,i)=>[i,h.time+' '+h.name+' • ataque '+h.total+' • dano '+h.base+(h.crit?' • conferir crítico':'')])])+'<p>Confirme o acerto antes de aplicar. Para críticos ou dano misto, informe o valor por parcela.</p>'+select('type',[['physical','Físico'],['electricity','Eletricidade'],['fire','Fogo'],['acid','Ácido'],['cold','Frio'],['sonic','Sônico'],['other','Outro']]))
if(!form)return
const t=ordered[+form.who].t,a=t.actor,h=hits[+form.index],type=form.type
const key=h?.key,mod='dracohell-automation-pf1',past=()=>t.document.getFlag(mod,'resolvedHits')||[]
if(key&&past().includes(key))throw Error('Este cartão já foi usado nesse alvo.')
const raw=(a.flags[mod]?.bestiarySource?.raw||'').split(/\bOFFENSE\b/i)[0].replace(/\s+/g,' ')
const defense=raw.match(/\b(?:DR|Immune|Resist|Weaknesses)\b.{0,240}/i)?.[0]||'Confira as defesas da ficha.'
const rd=Number(raw.match(/\bDR\s+(\d+)\//i)?.[1]||0)
const res=Number(raw.match(/\bResist\s+([^;]+)/i)?.[1].match(new RegExp('\\b'+type+'\\s+(\\d+)','i'))?.[1]||0)
const immune=raw.match(/\bImmune\s+([^;]+)/i)?.[1].toLowerCase().split(/,\s*/).includes(type)
const weak=raw.toLowerCase().includes('vulnerability to '+type)
const f=await ask(t.name+' • '+type,'<div style="max-height:330px;overflow:auto"><p>'+esc(defense)+'</p><p>Verifique defesas ativas e exceções. Zere a RD se a arma superar a proteção. Nenhuma outra defesa será descontada.</p>'+num('base','Dano bruto',h?.base??0)+num('block','RD ou resistência aplicável',type==='physical'?rd:res)+check('immune','Imune',immune)+check('vuln','Vulnerável',weak)+select('save',[['','Sem teste'],['ref','Reflexos'],['fort','Fortitude'],['will','Vontade']])+num('dc','CD',15)+select('onpass',[['half','Sucesso reduz à metade'],['zero','Sucesso anula'],['full','Sucesso evita apenas a condição']])+select('condition',[['','Sem condição'],['prone','Caído'],['shaken','Abalado'],['stunned','Atordoado'],['fatigued','Fatigado'],['sickened','Enjoado']])+'<p>Condição na falha ou automaticamente se não houver teste. Confira imunidades a condições.</p></div>','Calcular')
if(!f)return
let passed=false,summary='Sem teste'
if(f.save){
const bonus=a.system.attributes.savingThrows[f.save].total
const roll=await new Roll('1d20 + @bonus',{bonus}).evaluate()
const face=roll.dice[0].total
passed=saveResult(face,roll.total,+f.dc)
summary=f.save+' • d20 '+face+' • total '+roll.total+' contra CD '+f.dc+' • '+(passed?'sucesso':'falha')
}
const damage=compute({base:+f.base,block:+f.block,half:passed&&f.onpass==='half',immune:f.immune||passed&&f.onpass==='zero',vulnerable:f.vuln})
const condition=passed?'':f.condition
const snapshot=()=>JSON.stringify([a.system.attributes.hp.value,a.system.attributes.hp.temp,[...a.statuses].sort()])
const old=snapshot()
const report='<b>'+esc(t.name)+'</b> • '+a.system.attributes.hp.value+' PV<p>'+esc(summary)+'</p><p>Dano final <b>'+damage+'</b> • condição '+esc(condition||'nenhuma')+'</p>'
if(!damage&&!condition){await ask('Sem alteração',report,'Fechar');return}
const ok=await ask('Confirmar alteração na ficha',report+check('yes','Confirmo o alvo e os efeitos',false),'Aplicar')
if(!ok?.yes)return
if(canvas.tokens.get(t.id)!==t||t.actor!==a||old!==snapshot()||key&&past().includes(key))throw Error('Alvo ou estado alterado. Recalcule.')
const result=await resolveHit(a,damage,condition)
if(key)await t.document.setFlag(mod,'resolvedHits',[...past(),key].slice(-80))
await ChatMessage.create({whisper:[game.user.id],content:report+'<p>PV '+result[0]+' → '+result[1]+' • temporários '+result[2]+' → '+result[3]+'</p>'})
}catch(e){ui.notifications.warn(e.message+' Confira a ficha antes de repetir.')}finally{delete game.user.dhResolving}
```
