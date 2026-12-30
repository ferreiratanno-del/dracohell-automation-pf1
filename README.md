# Dracohell Automation PF1 0.3.0 beta

Pacote local para Foundry 14.371 e PF1 12.1. Mantém o identificador e as preferências da 0.2.0. O manifesto aponta para a versão beta 0.3.0.

## Instalação e retorno

1. Teste em outra instância ou em uma cópia do servidor. Todos os mundos na mesma instância compartilham a pasta de módulos.
2. Com a instância parada, guarde fora de Data/modules a pasta original e faça backup do mundo. Extraia o ZIP em Data/modules. Confira se o caminho termina em dracohell-automation-pf1/module.json.
3. Inicie o Foundry, confirme a versão no gerenciamento e rode /draco. Mantenha os módulos conflitantes indicados no manifesto desativados. Para voltar, pare a instância e reponha a pasta original. A reserva de código foi reconstituída dos arquivos do repositório e não substitui um backup dos dados da Oracle.
4. Preserve Reroll Initiative no Monk’s Combat Details. Para testar morte automática, primeiro configure Automatically set defeated como No one. Só então ative Condições por pontos de vida e Morte por Constituição no Dracohell. Faça isso apenas no mundo de teste.

## Combate

O rastreador fornece avisos locais, sem bloquear ações extras. O STRICT continua controlando condições. A contagem acontece nas ações concluídas do PF1 classificáveis pelo tipo de ativação. Cada combatente tem contadores próprios. Movimento de token no mapa não implica gastar uma ação. Ações livres não geram avisos. Ações preparadas, surpresa, talentos especiais e turnos adicionais exigem decisão do mestre.

Ataques de oportunidade usam a ativação aoo ou a marca isAoO. Ataques completos usam full ou fullAttack. Quando o sistema envia apenas attack, conta como padrão. O rastreador não adivinha as intenções do jogador. Reflexos de Combate e Combat Reflexes concedem ataques adicionais pelo bônus de Destreza. A contagem é local e reinicia ao recarregar. Jogadores e mestre que alternem o controle devem conferir o total manualmente.

Morte automática é opcional e permanece desligada por padrão. Exige PV comuns, Constituição positiva e ausência de conflito com o Monk’s. A condição de morte não é removida automaticamente. Confira criaturas sem Constituição e exceções de classe, raça ou talentos manualmente. As fichas da campanha não são migradas por esta alteração.

## Validação

Com Node 24 na raiz do módulo, execute node tests/run.mjs e node tests/integration.mjs. Em cena temporária no Foundry, 23 verificações das funções isoladas passaram com dois goblins. Os cenários de turno e PV foram simulados. A integração completa dos hooks foi testada apenas com simulações em Node.

Antes de usar em produção, faça um combate real com dois clientes. Teste mudança de rodada, rerrolagem, ataque completo, AdO pela ficha e uma imediata antes do próximo turno. Confira o registro de PV em 0, -1 e -CON com NPC descartável e sem automação de derrota do Monk’s.
