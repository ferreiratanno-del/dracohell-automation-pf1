// Dracohell Automation PF1 0.4.0 beta • ferramentas do mestre
function judge(d,total,ac,range=20){
 if(![d,total,ac,range].every(Number.isFinite)||!Number.isInteger(d)||d<1||d>20)throw Error('Confira o d20 e a CA')
 const hit=d===20||d!==1&&total>=ac
 return {hit,threat:hit&&d>=range}
}
function die(r){return r?.terms?.find(t=>t.faces===20)?.results?.find(v=>v.active!==false&&!v.discarded)?.result}
function net(n,rd=0,res=0,immune=false,vulnerable=false,half=false){
 if(![n,rd,res].every(x=>Number.isInteger(x)&&x>=0)||rd&&res)throw Error('Use uma parcela de dano por vez.')
 if(immune)return 0
 return Math.floor(Math.max(0,Math.floor(n/(half?2:1))-rd-res)*(vulnerable?1.5:1))
}
function defenses(raw){
const section=raw.split(/\bOFFENSE\b/i)[0].replace(/\s+/g,' ')
const get=re=>section.match(re)?.[1]?.trim()||''
return {rd:get(/\bDR\s+([^;]+?)(?=;| Immune| Resist| SR | Weaknesses|$)/i),immune:get(/\bImmune\s+([^;]+?)(?=;| Resist| SR | Weaknesses|$)/i),res:get(/\bResist\s+([^;]+?)(?=;| SR | Weaknesses|$)/i),weak:get(/\bWeaknesses\s+(.+)/i)}
}
function mitigation(raw,type){
const d=defenses(raw)
const amount=Number(d.res.match(new RegExp('\\b'+type+'\\s+(\\d+)','i'))?.[1]||0)
return {res:amount,immune:d.immune.toLowerCase().split(/,\s*/).includes(type),vuln:d.weak.toLowerCase().includes('vulnerability to '+type)}
}
export {judge,die,net,defenses,mitigation}
export async function fullAttack(){
function routines(a){
const raw=a.flags['dracohell-automation-pf1']?.bestiarySource?.raw
if(!raw)throw Error('Selecione uma criatura do Dracohell Bestiário.')
const groups=new Map()
for(const i of a.items.filter(i=>i.type==='attack')){
for(const t of i.actions.values()){
if(!/ [+-]\d+ \(\d+\)$/.test(t.name)||!['mwak','rwak'].includes(t.actionType))continue
const k=(t.actionType==='rwak'?'Distância':'Corpo a corpo')+(i.name.match(/^Opção \d+/)?.[0]?.replace('Opção ',' • ')||'')
if(!groups.has(k))groups.set(k,[])
groups.get(k).push(t)
}}
return [...groups]
}
async function fire(list,test=false,targets=[...game.user.targets],mode='auto'){
const rows=[]
for(const t of list){
const ids=new Set(game.messages.map(m=>m.id))
await t.use({skipDialog:true,...(test?{rollMode:'selfroll'}:{})})
const matches=game.messages.filter(m=>!ids.has(m.id)&&m.speaker.actor===a.id&&m.author?.id===game.user.id&&m.system.action?.id===t.id&&m.system.rolls?.attacks?.length)
if(matches.length!==1){rows.push('Interrompido em '+esc(t.name)+' • confira o chat e o STRICT.');break}
for(const r of matches[0].system.rolls.attacks){
const roll=r.attack,d=die(roll),range=roll.options?.critical??t.ability.critRange
const crit=r.critConfirm??r.confirm??r.criticalConfirmation??r.critRoll
const damages=(r.damage||[]).filter(x=>x.options?.type==='normal').map(x=>x.total)
const results=[]
for(const target of targets){
const key=mode==='auto'?(t.touch?'touch':'normal'):mode
const ac=target.actor?.system.attributes.ac[key]?.total
if(!Number.isFinite(ac)||!Number.isFinite(d)){results.push('Conferir manualmente');continue}
const j=judge(d,roll.total,ac,range)
let verdict=j.hit?'Acerto':'Erro'
if(j.threat)verdict=die(crit)?(judge(die(crit),crit.total,ac).hit?'Crítico confirmado':'Acerto sem crítico'):'Ameaça • confira confirmação PF1'
results.push(esc(target.name)+' • CA '+ac+' • <b>'+verdict+'</b>')
}
rows.push(esc(t.name)+' • d20 '+d+' • total '+roll.total+' • dano base '+(damages.join(' + ')||'ver cartão')+'<br>'+results.join('<br>'))
}}
if(!test&&rows.length)await ChatMessage.create({whisper:[game.user.id],content:'<h3>'+esc(a.name)+'</h3>'+rows.join('<hr>')+'<p>Comparação de CA sem cobertura ou camuflagem. Não apliquei dano. Com vários alvos, escolha a quem pertence cada golpe.</p>'})
return rows
}
if(!game.user.isGM||canvas.tokens.controlled.length!==1)return ui.notifications.warn('Mestre, selecione um único token importado.')
const a=canvas.tokens.controlled[0].actor
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
if(a.dhFullBusy)return ui.notifications.warn('Ataques em andamento.')
a.dhFullBusy=true
try{
const groups=routines(a)
if(!groups.length)throw Error('Sem ataques reconhecidos pelo Bestiário.')
const n=groups.length===1?0:await foundry.applications.api.DialogV2.wait({window:{title:'Ataque completo'},content:'<style>#dh-rotinas{width:100%} .dialog:has(#dh-rotinas) footer{flex-direction:column}</style><p id="dh-rotinas">Escolha uma sequência</p>',buttons:groups.map(([key,list],j)=>({action:'g'+j,label:esc(key+' • '+list.length+' ataques • '+[...new Set(list.map(t=>t.name.replace(/ [+-]\d+ \(\d+\)$/,'')))].join(' + ')),callback:()=>j})),rejectClose:false})
if(!Number.isInteger(n))return
const targets=[...game.user.targets]
let mode='auto'
if(targets.length)mode=await foundry.applications.api.DialogV2.prompt({window:{title:'Defesa dos alvos'},content:'<p>'+targets.map(x=>esc(x.name)).join(', ')+'</p><select name="def"><option value="auto">Automática pelo ataque</option><option value="normal">Normal</option><option value="touch">Toque</option><option value="flatFooted">Surpresa</option></select>',ok:{label:'Atacar',callback:(e,b)=>b.form.elements.def.value},rejectClose:false})
if(mode)await fire(groups[n][1],false,targets,mode)
}catch(e){ui.notifications.warn(e.message)}finally{delete a.dhFullBusy}
}
export async function specialAttack(){
if(!game.user.isGM||canvas.tokens.controlled.length!==1)return ui.notifications.warn('Mestre, selecione um único token importado.')
const a=canvas.tokens.controlled[0].actor
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function specials(raw){
const s=raw.replace(/\s+/g,' '),options=[]
const b=s.match(/breath weapon\s*\(([^)]{1,85}?)DC (\d+),?\s+(\d{1,2}d\d{1,2}(?:[+-]\d+)?)\s+(\w+)/i)
if(b)options.push(['Sopro • '+b[4]+' • '+b[1]+' Reflexos CD '+b[2]+' para metade',b[3]])
const tr=s.match(/trample\s*\((\d{1,2}d\d{1,2}(?:[+-]\d+)?),?\s*DC (\d+)/i)
if(tr)options.push(['Atropelar • Reflexos CD '+tr[2]+' para metade se abrir mão do ataque de oportunidade',tr[1]])
const poison=s.match(/\bpoison\b.{0,100}?Fortitude DC (\d+).{0,120}?effect (.{1,75}?)(?:;| cure)/i)
if(poison)options.push(['Veneno • Fortitude CD '+poison[1]+' • '+poison[2],poison[2].match(/^\d{1,2}d\d{1,2}(?:[+-]\d+)?/i)?.[0]])
if(/\bplus trip\b/i.test(s)&&Number.isFinite(a.system.attributes.cmb?.total))options.push(['Derrubar após acerto • compare com a DMC e ajuste modificadores específicos','1d20+'+a.system.attributes.cmb.total])
return options
}
const raw=a.flags['dracohell-automation-pf1']?.bestiarySource?.raw
if(!raw)return ui.notifications.warn('Selecione um NPC do Bestiário.')
const opts=specials(raw)
if(!opts.length)return ui.notifications.warn('Nenhuma habilidade compatível. Consulte o bloco original.')
const n=await foundry.applications.api.DialogV2.prompt({window:{title:'Dracohell | Especiais'},content:'<p>Confirme alcance, recarga e alvos. Resolva resistências e efeitos manualmente.</p><select name="pick">'+opts.map(([l,f],i)=>'<option value="'+i+'">'+esc(l+' '+(f||''))+'</option>').join('')+'</select>',ok:{label:'Rolar',callback:(e,b)=>Number(b.form.elements.pick.value)},rejectClose:false})
if(!Number.isInteger(n))return
const [label,f]=opts[n],speaker=ChatMessage.getSpeaker({token:canvas.tokens.controlled[0].document})
if(f)await new Roll(f).toMessage({speaker,flavor:esc(label)})
else await ChatMessage.create({speaker,content:esc(label)})
}
export async function panel(){

if(!game.user.isGM)return
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const src=a=>a?.flags['dracohell-automation-pf1']?.bestiarySource
const targets=[...game.user.targets],sel=canvas.tokens.controlled,one=sel[0],combat=game.combat
const active=targets.length?targets:sel
const D=foundry.applications.api.DialogV2
const ask=(title,content,label='Abrir')=>D.prompt({window:{title},content,ok:{label,callback:(e,b)=>Object.fromEntries(new FormData(b.form))},rejectClose:false})
const choose=(name,arr)=>'<select name="'+name+'">'+arr.map(([v,l])=>'<option value="'+v+'">'+esc(l)+'</option>').join('')+'</select>'
const num=(n,l,v)=>'<label>'+l+'<input name="'+n+'" type="number" min="0" step="1" required value="'+v+'"></label>'
const show=(title,html)=>ask(title,'<div style="max-height:340px;overflow:auto">'+html+'</div>','Fechar')
const table=(headers,rows)=>'<table><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</table>'
try{
const choice=await ask('Dracohell | Painel do mestre','<p>Rodada '+(combat?.round??'livre')+' • '+active.map(t=>esc(t.name)).join(', ')+'</p>'+choose('op',[['audit','Auditar bestiário'],['save','Resistências dos alvos'],['damage','Calcular dano por parcela'],['cond','Aplicar ou remover condição'],['tactic','Distância e prioridade'],['xp','Encontro e divisão de XP'],['log','Relatório de combate'],['cd','Recarga do sopro']]))
if(!choice)return
const op=choice.op
if(op==='audit'){
const rows=game.actors.filter(a=>src(a)).map(a=>{
const x=a.system.attributes,p={PV:x.hp.max,CA:x.ac.normal.total,Toque:x.ac.touch.total,Surpresa:x.ac.flatFooted.total,BBA:x.bab.total,Inic:x.init.total,Fort:x.savingThrows.fort.total,Ref:x.savingThrows.ref.total,Von:x.savingThrows.will.total}
const delta=Object.keys(p).filter(k=>src(a).expected?.[k]!=null&&src(a).expected[k]!==p[k])
return [a.name+' • '+a.id.slice(-4),a.items.filter(i=>i.type==='attack').length,delta.join(', ')||'Sem divergência nos campos disponíveis',Object.values(defenses(src(a).raw)).filter(Boolean).join(' • ')]})
return show('Auditoria',table(['NPC','Itens','Revisar','Defesas do livro'],rows))}
if(op==='log'){
const msgs=game.messages.filter(m=>m.system?.rolls?.attacks?.length&&(!combat?.started||!combat.combatant||m.system.combat?.id===combat.id||m.system.combat?.combatId===combat.id)).slice(-50)
return show('Até 50 cartões • '+(combat?.started?'combate atual':'chat recente'),table(['Nome','Ataque','Confirmação','Dano base'],msgs.flatMap(m=>m.system.rolls.attacks.map(r=>[m.speaker.alias,r.attack?.total??'?',r.critConfirm?.total??' ',r.damage?.map(x=>x.total).join(' + ')||' ']))))}
if(!active.length)throw Error('Marque alvos ou selecione tokens.')
if(op==='xp'){
const x=await ask('Marque apenas inimigos',num('n','Heróis',4)+num('apl','Nível médio ajustado',7),'Calcular')
if(!x||+x.n<1)return
const vals=active.map(t=>t.actor.system.details.xp?.value)
if(!vals.every(Number.isFinite))throw Error('Há fichas sem XP.')
const sum=vals.reduce((s,n)=>s+n,0),budget=[0,400,600,800,1200,1600,2400,3200,4800,6400,9600,12800,19200,25600,38400,51200,76800,102400,153600,204800,307200]
return show('Encontro',table(['Inimigo','XP'],active.map((t,i)=>[t.name,vals[i]]))+'<p>Total '+sum+' XP • '+Math.floor(sum/x.n)+' por herói • sobra '+sum%x.n+'</p><p>Orçamento para o nível informado '+(budget[x.apl]||'indisponível')+' XP. Nenhuma ficha alterada.</p>')}
if(op==='tactic'){
if(sel.length!==1||!targets.length)throw Error('Selecione o atacante e marque candidatos.')
const rows=targets.map(t=>[t.name,canvas.grid.measurePath([one.center,t.center]).distance,t.actor.system.attributes.ac.normal.total,t.actor.system.attributes.hp.value]).sort((a,b)=>a[1]-b[1]||a[2]-b[2])
return show('Mais próximos • desempate pela menor CA',table(['Alvo','Centro a centro','CA','PV'],rows)+'<p>Confira obstáculos, alcance e altura.</p>')}
if(op==='save'){
const f=await ask('Resistências',choose('s',[['fort','Fortitude'],['ref','Reflexos'],['will','Vontade']])+num('dc','CD',15),'Rolar')
if(!f)return
const rows=[]
for(const t of active){const bonus=t.actor.system.attributes.savingThrows[f.s].total
const r=await new Roll('1d20 + @bonus',{bonus}).evaluate()
rows.push([t.name,r.total,judge(r.dice[0].total,r.total,+f.dc).hit?'Passou':'Falhou'])}
return show('CD '+f.dc+' • sem modificadores situacionais',table(['Alvo','Total','Resultado'],rows))}
if(active.length!==1)throw Error('Escolha um único alvo.')
const t=active[0],a=t.actor,raw=src(a)?.raw||''
if(op==='cond'){
const f=await ask(t.name,choose('s',[['shaken','Abalado'],['prone','Caído'],['stunned','Atordoado'],['fatigued','Fatigado'],['sickened','Enjoado']])+choose('state',[['on','Aplicar'],['off','Remover']]),'Confirmar')
if(f)await a.setCondition(f.s,f.state==='on')
return}
if(op==='cd'){
if(!combat?.started||!combat.combatants.some(c=>c.tokenId===t.id))throw Error('Use no combate do token.')
const old=t.document.getFlag('dracohell-automation-pf1','breath')
if(old?.id===combat.id&&old.round>combat.round)return show('Recarga','Disponível na rodada '+old.round)
if(!await ask(t.name,'Registrar uso do sopro com recarga de 1d4 rodadas?','Registrar'))return
const round=combat.round+(await new Roll('1d4').evaluate()).total
await t.document.setFlag('dracohell-automation-pf1','breath',{id:combat.id,round})
return show('Sopro','Disponível na rodada '+round)}
if(op==='damage'){
const f=await ask(t.name,'<p>'+esc(Object.values(defenses(raw)).filter(Boolean).join(' • ')||'Confira defesas na ficha')+'</p>'+num('n','Dano bruto',0)+choose('type',['physical','fire','electricity','cold','acid','sonic'].map(k=>[k,k]))+num('rd','RD aplicável se físico',0)+'<label><input type="checkbox" name="half">Metade</label>','Calcular')
if(!f)return
const m=mitigation(raw,f.type)
const n=net(+f.n,f.type==='physical'?+f.rd:0,m.res,m.immune,m.vuln,!!f.half)
return show('Prévia • sem alterar PV','<p>'+esc(t.name)+' • '+n+' de dano. Resistência '+m.res+' • imunidade '+(m.immune?'sim':'não identificada')+' • vulnerabilidade '+(m.vuln?'sim':'não identificada')+'</p><p>Usa o bloco importado. Confira efeitos ativos, exceções e defesas da ficha.</p>')}
}catch(e){ui.notifications.warn(e.message)}
}
export async function batch(){

function strikes(a,raw){
 const s=raw.replace(/[−–]/g,'-').replace(/\s+/g,' '),items=[],miss=[]
 const size=[8,4,2,1,0,-1,-2,-4,-8][a.system.traits.size.value]
 for(const mode of ['Melee','Ranged']){
 const ranged=mode==='Ranged',ab=ranged?'dex':'str'
 const block=s.match(new RegExp('\\b'+mode+'\\s+(.*?)(?=\\s+(?:Ranged|Space|Reach|Special Attacks|Spell-Like|Spells|STATISTICS|Tactics|[A-Za-z]+ Spells)\\b|$)','i'))?.[1]
 if(!block)continue
 const groups=block.split(/\s+or\s+(?![^()]*\))/i)
 groups.forEach((group,g)=>{
 for(const part of group.split(/(?:,\s*|\s+and\s+)(?![^()]*\))/i)){
 const m=part.trim().match(/^(?:(\d+)\s+)?([^<>]+?)\s+([+-]\d+(?:\/[+-]?\d+)*)\s*\(([^)]*)\)(.*)$/)
 const dmg=m?.[4].match(/^\s*(\d{1,3}d\d{1,4}(?:\s*[+-]\s*\d{1,4})?|\d+)(?![\dd])/i)?.[1]?.replace(/\s/g,'')
 if(!dmg||!Number.isFinite(size)){if(part.trim())miss.push(part);continue}
 const [,count,label,hits,detail]=m,bs=hits.split('/').map(Number)
 if(+count>12||bs.length>12){miss.push(part);continue}
 if(/plus| and | or /i.test(detail)||m[5].trim())miss.push(part)
 const types=/bite/i.test(label)?['piercing','slashing','bludgeoning']:/claw/i.test(label)?['piercing','slashing']:/axe/i.test(label)?['slashing']:/rock|wing|tail slap|slam/i.test(label)?['bludgeoning']:[]
 const name=(groups.length>1?'Opção '+(g+1)+' | ':'')+(count?count+'× ':'')+label
 const actions=Array.from({length:Number(count)||1},()=>bs).flat().map((b,j)=>({
 _id:foundry.utils.randomID(),name:label+' '+(b>=0?'+':'')+b+' ('+(j+1)+')',sort:j*1000,
 activation:{type:'attack'},actionType:ranged?'rwak':'mwak',range:{units:ranged?'ft':'melee',value:ranged?String(/rock/i.test(label)?Number(s.match(/rock-throwing\s*\((\d+)/i)?.[1]||0):0):'0'},
 attackBonus:String(b-a.system.attributes.attack.shared-a.system.abilities[ab].mod-size),
 ability:{attack:ab,damage:'',damageMult:0,critRange:Number(detail.match(/(\d+)-20/)?.[1]||20),critMult:Number(detail.match(/[x×](\d+)/i)?.[1]||2)},
 damage:{parts:[{formula:dmg,types}]},extraAttacks:{type:''}}))
 items.push({name,type:'attack',system:{subType:/bite|claw|wing|tail slap|slam/i.test(label)?'natural':'weapon',proficient:true,actions}})
 }
 })
 }
 return {items,miss}
}
async function importNPC(q,previewOnly=false){
 function parse(raw,title=''){
 const s=raw.replace(/[−–]/g,'-').replace(/\s+/g,' ').trim()
 const num=re=>{let m=s.match(re);return m?Number(m[1]):null}
 const cr=(title+' '+s).match(/\bCR\s*(\d+(?:\/\d+)?)/i)?.[1]
 const name=(title||s.split(/\bCR\s*/i)[0]).replace(/\s*\(?CR\s*[\d/]+\)?.*$/i,'').trim()
 const size=s.match(/\b(fine|diminutive|tiny|small|medium|large|huge|gargantuan|colossal)\b/i)?.[1].toLowerCase()
 const sizes={fine:'fine',diminutive:'dim',tiny:'tiny',small:'sm',medium:'med',large:'lg',huge:'huge',gargantuan:'grg',colossal:'col'}
 const stats=Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>[k,num(new RegExp('\\b'+k+'\\s+(\\d+)','i'))]))
 const values={PV:num(/\bhp\s+(\d+)/i),CA:num(/\bAC\s+(\d+)/i),Toque:num(/\btouch\s+(\d+)/i),Surpresa:num(/flat-footed\s+(\d+)/i),Fort:num(/\bFort\s*([+-]?\d+)/i),Ref:num(/\bRef\s*([+-]?\d+)/i),Von:num(/\bWill\s*([+-]?\d+)/i),BBA:num(/Base Atk\s*([+-]?\d+)/i),Inic:num(/\bInit\s*([+-]?\d+)/i)}
 if(!name||name.length>120||!cr||cr.endsWith('/0')||!sizes[size]||!values.PV||!values.CA||Object.values(stats).includes(null)||!s.match(/\bCR\s*\d/i)&&!title)throw Error('Selecione uma criatura em inglês com nome, CR, tamanho, AC, hp e seis atributos numéricos. Blocos incompletos ou com atributos ausentes não são aceitos.')
 return {name,cr,size:sizes[size],stats,values,speed:num(/\bSpeed\s+(\d+)\s*ft/i)}
 }
 const mod=game.modules.get('dracohell-automation-pf1')
 if(!game.user.isGM||game.system.id!=='pf1'||!/^12\.1(?:\.|$)/.test(game.system.version)||!mod?.active)throw Error('Requer mestre, PF1 12.1 e Dracohell ativo.')
 const diagnostic=mod.api?.diagnostic?.()
 const D=foundry.applications.api.DialogV2
 const ask=(title,content,label,fn)=>D.prompt({window:{title},content,ok:{label,callback:(e,b)=>fn(b.form.elements)},rejectClose:false})
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const plain=html=>{const t=document.createElement('template');t.innerHTML=html;t.content.querySelectorAll('script,style').forEach(n=>n.remove());t.content.querySelectorAll('br,p,div,tr,li,h1,h2,h3').forEach(n=>n.after('\n'));return t.content.textContent.trim()}
 const packs=[...game.packs].filter(p=>p.metadata.packageName==='statblock-library'&&p.documentName==='JournalEntry')
 let raw='',title='',uuid=''
 if(!raw){
 if(q.length<3)throw Error('Informe pelo menos três letras ou cole o bloco.')
 const matches=[]
 for(const p of packs){
 const index=await p.getIndex()
 for(const e of index.values())if(e.name.toLowerCase().includes(q.toLowerCase()))matches.push([p,e])
 }
 if(!matches.length)throw Error('Nenhuma entrada. Confira a biblioteca ou cole o bloco.')

 const exact=matches.map(([,e],j)=>[e.name.replace(/\s*\(?CR\s*[\d/]+\)?.*$/i,"").trim().toLowerCase(),j]).filter(([n])=>n===q.toLowerCase())
 if(matches.length>100&&exact.length!==1){const names=new Set(exact.map(([,j])=>matches[j]));if(!names.size)throw Error('Mais de 100 resultados. Especifique o nome.');matches.splice(0,matches.length,...names)}
 const i=exact.length===1?exact[0][1]:await ask('Escolher criatura','<select name="pick">'+matches.map(([p,e],j)=>'<option value="'+j+'">'+esc(e.name+' | '+p.title)+'</option>').join('')+'</select>','Abrir',f=>Number(f.pick.value))
 if(i==null||i===false)return
 const [p,e]=matches[i],journal=await p.getDocument(e._id)
 title=journal.name;uuid=journal.uuid
 raw=journal.pages.contents.map(pg=>plain(pg.text?.content||'')).join('\n')
 }
 const x=parse(raw,title)
 if(game.actors.some(a=>a.name.toLowerCase()===x.name.toLowerCase()))throw Error('Já existe um ator com esse nome. Nenhuma alteração.')
 const A=CONFIG.Actor.documentClass
 const data={name:x.name,type:'npc',system:{abilities:Object.fromEntries(Object.entries(x.stats).map(([k,value])=>[k,{value}])),traits:{size:x.size},details:{cr:{base:x.cr.includes('/')?Number(x.cr.split('/')[0])/Number(x.cr.split('/')[1]):Number(x.cr)},biography:{value:'<pre style="white-space:pre-wrap">'+esc(raw)+'</pre>'}},attributes:{hp:{value:x.values.PV}}},flags:{'dracohell-automation-pf1':{bestiarySource:{uuid,raw,expected:x.values}}}}
 if(x.speed!=null)data.system.attributes.speed={land:{base:x.speed}}
 const paths={PV:'hp.max',CA:'ac.normal.total',Toque:'ac.touch.total',Surpresa:'ac.flatFooted.total',Fort:'savingThrows.fort.total',Ref:'savingThrows.ref.total',Von:'savingThrows.will.total',BBA:'bab.total',Inic:'init.total'}
 const read=(a,k)=>foundry.utils.getProperty(a.system.attributes,paths[k])
 const temp=async()=>A.create(foundry.utils.deepClone(data),{temporary:true,renderSheet:false})
 let a=await temp()
 const targets={PV:'mhp',CA:'aac',Fort:'fort',Ref:'ref',Von:'will',BBA:'bab',Inic:'init'}
 const changes={}
 for(const [key,target] of Object.entries(targets)){
 const v=read(a,key),want=x.values[key]
 if(!Number.isFinite(v)||want==null||v===want)continue
 const id=foundry.utils.randomID()
 changes[id]={_id:id,target,type:'untyped',formula:String(want-v)}
 }
 if(Object.keys(changes).length){
 data.items=[{name:'Dracohell | Ajustes do bestiário',type:'buff',system:{active:true,changes}}]
 try{a=await temp()}catch(error){delete data.items;ui.notifications.warn("Ajustes recusados pelo PF1. Confira a prévia sem bônus.")}
 }
 const diff=actor=>Object.keys(paths).filter(k=>x.values[k]!=null&&x.values[k]!==read(actor,k))
 const report=actor=>'<table><tr><th>Campo</th><th>Livro</th><th>PF1</th></tr>'+Object.keys(paths).map(k=>'<tr><td>'+k+'</td><td>'+(x.values[k]??'?')+'</td><td>'+esc(read(actor,k)??'?')+(diff(actor).includes(k)?' ⚠':'')+'</td></tr>').join('')+'</table>'
 if(!a||a.type!=='npc'||Object.entries(x.stats).some(([k,v])=>a.system.abilities[k]?.value!==v))throw Error('O PF1 rejeitou os atributos. Nada gravado.')
 const {items,miss}=strikes(a,raw)
 data.items=[...(data.items||[]),...items]
 const preview=items.map(i=>esc(i.name+' | '+i.system.actions.map(t=>t.name).join(', ')+' | '+i.system.actions[0].damage.parts[0].formula)).join('<br>')
 const extra={}
 for(const k of ['Feats','Skills','Spell-Like Abilities','Spells Known','Spells Prepared','Special Attacks']){
 const match=raw.replace(/\s+/g,' ').match(new RegExp('\\b'+k+'\\b\\s*(.+?)(?=\\s+(?:Skills|Languages|SQ|Gear|Racial Modifiers|Spell-Like Abilities|Spells Known|Spells Prepared|TACTICS|STATISTICS|ECOLOGY|SPECIAL ABILITIES)\\b|$)','i'))
 if(match)extra[k]=match[1].slice(0,3500)
 }
 const source=data.flags['dracohell-automation-pf1'].bestiarySource
 source.reference=extra;source.defenses=defenses(raw)
 data.system.details.biography.value=Object.entries({...extra,...source.defenses}).filter(([,v])=>v).map(([k,v])=>'<p><b>'+esc(k)+'</b> '+esc(v)+'</p>').join('')+data.system.details.biography.value
 for(const p of game.packs.filter(p=>p.documentName==='Actor'&&p.visible)){
 const idx=await p.getIndex({fields:['img','prototypeToken.texture.src']})
 const ref=idx.find(i=>i.name.toLowerCase()===x.name.toLowerCase()&&i.img&&!i.img.includes('mystery-man'))
 if(ref){data.img=ref.img;data.prototypeToken={texture:{src:ref.prototypeToken?.texture?.src||ref.img}};break}
 }
 const note=x.name+' • '+items.length+' itens • '+(data.img?'arte encontrada':'sem arte correspondente')+' • '+Object.keys(extra).join(', ')+' • '+(diff(a).join(', ')||'campos conferidos')+' • '+miss.length+' observações'
 if(previewOnly||diff(a).length||!items.length)return note+' • só prévia'
 
 if(game.actors.some(b=>b.name.toLowerCase()===x.name.toLowerCase()))throw Error('Nome já existente.')
 const actor=await A.create(data,{renderSheet:false})
 if(!actor)throw Error('Criação cancelada pelo sistema.')
 const delta=diff(actor)
 if(delta.length)ui.notifications.warn('Revise '+delta.join(', '),{permanent:true})
 return note+" • criado"
}


if(!game.user.isGM)return
const D=foundry.applications.api.DialogV2
const input=await D.prompt({window:{title:'Bestiário em lote'},content:'<p>Um nome em inglês por linha. Ignora duplicatas, fichas divergentes e criaturas sem ataques. Magias, talentos, defesas e perícias ficam como referência na biografia.</p><textarea name="names" rows="6" placeholder="Goblin"></textarea><label><input type="checkbox" name="dry" checked> Só prévia</label>',ok:{label:'Processar',callback:(e,b)=>[b.form.elements.names.value,b.form.elements.dry.checked]},rejectClose:false})
if(!input)return
const out=[]
for(const name of new Set(input[0].split('\n').map(s=>s.trim()).filter(Boolean))){
try{out.push(await importNPC(name,input[1])||name+' cancelado')}catch(e){out.push(name+' • '+e.message)}
}
await D.prompt({window:{title:'Resultado do lote'},content:'<div style="max-height:300px;overflow:auto">'+out.map(v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;')).join('<hr>')+'</div>',ok:{label:'Fechar'}})
}
if(typeof Hooks!=='undefined') Hooks.once('ready',()=>{
 if(!game.user.isGM||game.system.id!=='pf1'||!/^12\.1(?:\.|$)/.test(game.system.version)||!game.modules.get('dracohell-automation-pf1')?.api)return
 Hooks.on('renderActorDirectory',(_app,root)=>{
 const header=root.querySelector('.directory-header,header')
 if(!header||header.querySelector('.dh04'))return
 const b=document.createElement('button')
 b.type='button';b.className='dh04';b.textContent='Dracohell PF1'
 b.onclick=async()=>{
 try{
 const actions=[['Painel do mestre',panel],['Ataque completo',fullAttack],['Ataques especiais',specialAttack],['Bestiário em lote',batch]]
 const index=await foundry.applications.api.DialogV2.prompt({window:{title:'Dracohell PF1'},content:'<select name="op">'+actions.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select>',ok:{label:'Abrir',callback:(e,b)=>Number(b.form.elements.op.value)},rejectClose:false})
 if(Number.isInteger(index))await actions[index][1]()
 }catch(e){ui.notifications.warn(e.message)}
 }
 header.append(b)
 })
 if(ui.actors?.rendered)ui.actors.render({force:true})
})
