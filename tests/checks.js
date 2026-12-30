export function checks(makeLedger,classify,capacity,desiredConditions,actor,other,sword){
  const results=[];
  function test(name,ok){results.push([name,!!ok])}
  let c={started:true,id:"test",round:1,combatant:{id:"A"}};
  let l=makeLedger();
  const step=(key,id="A")=>l.step(c,id,key,actor);
  const reset=()=>{l.clear(c);c.round=1;c.combatant.id="A"};
  test("ataque PF1",classify({action:sword})==="standard");
  test("ataque completo",classify({action:sword,fullAttack:true})==="full");
  test("AdO",classify({action:sword,isAoO:true})==="aoo");
  test("sem combate",l.step(null,"A","standard",actor)===undefined);
  test("duplo movimento",!step("move").reason&&!step("move").reason);
  test("terceira ação",!!step("standard").reason);
  reset();step("full");test("completa e rápida",!step("swift").reason);
  test("completa e movimento",!!step("move").reason);
  reset();step("standard");test("padrão e completa",!!step("full").reason);
  reset();step("move");test("movimento e padrão",!step("standard").reason);
  reset();step("immediate");test("imediata no turno",!!step("swift").reason);
  reset();c.combatant.id="B";step("immediate");c.round++;c.combatant.id="A";l.turn(c,{round:2,turn:0});test("dívida",!!step("swift").reason);
  reset();step("standard");l.turn(c,{flags:{}});test("atualização sem troca",!!step("standard").reason);
  reset();step("aoo");l.turn(c,{turn:0});test("rerrolagem",!!step("aoo").reason);
  c.round++;l.turn(c,{round:2});test("nova rodada",!step("aoo").reason);
  test("outro combatente",!step("aoo","B").reason);
  test("reflexos em PT",capacity(other)===1+Math.max(0,other.system.abilities.dex.mod));
  const dummy={statuses:new Set(),items:[],system:{attributes:{hp:{value:0,max:30}},abilities:{con:{total:12}}}};
  const hp=(value,enabled=true)=>{dummy.system.attributes.hp.value=value;return desiredConditions(dummy,enabled)};
  test("zero",hp(0)?.has("disabled"));test("negativo",hp(-1)?.has("dying"));
  test("limiar anterior",!hp(-11)?.has("dead"));test("morte",hp(-12)?.has("dead"));test("proteção",hp(-12,false)===null);
  dummy.items=[{type:"feat",name:"Duro de Matar"}];test("exceção",hp(-2)===null);
  return results;
}
