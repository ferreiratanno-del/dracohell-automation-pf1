# Validação da beta 0.2.0

O pacote concentra os recursos que podem ser testados isoladamente. A suíte original tem 212 arquivos JavaScript e cobre vários outros sistemas de regras. A beta não carrega o código legado em segundo plano.

| Integração antiga | Implementação da beta |
| --- | --- |
| `pf1RegisterConditions` e alteração de `registry.tracks` | Registra no evento `pf1.register.Conditions`, usa grupos nulos permitidos pelo modelo e preserva chaves existentes. |
| `ActionUse.prototype.alterRollData` | Para as restrições, usa `pf1.action.prepared` e `pf1.roll.concentration.configure`. Os buffs acompanham `pf1.action.finished`. A metamagia que dependia da alteração dos dados de rolagem ficou de fora; a 0.2.0 inclui `/meta`, que cria uma cópia preparada da magia com `slOffset` ajustado (sem verificar talento, sem Heighten, sem recalcular dano/CD/duração). |
| `pf1.utils.chat.onButton` | Cria botões próprios em `renderChatMessageHTML` somente para mensagens da beta. Envia instâncias tipadas ao diálogo de `pf1.documents.ActorPF.applyDamage`. |
| Coordenação de mudanças na ficha | Somente o mestre ativo processa a sincronização opcional de PV. Os efeitos recebem uma marca de origem. |

## Testes reproduzíveis

A suíte roda em Node.js 20+ (validada em Node 24), sem dependências externas: os objetos do Foundry/PF1 e o DOM da interface são simulados dentro dos próprios testes. São 23 testes de código e 4 de interface. Os arquivos em `tests/` ficam fora da inicialização do Foundry.

Após extrair o ZIP, entre na pasta do módulo e rode, sem ajustes manuais:

- `node --test tests/core.test.mjs` — código, ciclo de registro/init/ready e gate de compatibilidade (sistema incompatível ou módulo conflitante: nenhum comando ou automação registrado).
- `node --test tests/chat.integration.mjs` — interface do cartão de dano (botões, aviso sem token, aplicação tipada, clique duplo/cancelamento).

Os testes cobrem inicialização, colisões, condições, ações, movimento, atualização de PV, efeitos manuais, buffs, fórmulas, macros, arredondamento, permissões de alvo, privacidade de rolagem, cancelamento e clique duplo. Não comprovam sozinhos o comportamento do servidor nem a convivência com os demais módulos. O cálculo de resistências do PF1 e os fluxos ponta a ponta foram conferidos em mundo de teste no Foundry 14.371/PF1 12.1 (ver relatório da revisão 0.2.0).

## Código consultado e créditos

- [Nevela's Automation Suite](https://github.com/Nevela-0/Nevelas-Automation-Suite/tree/5645d8b8aaa1a225484a146949176057b2764c25), versão 3.0.3, de Nevela-0. Adaptação independente sem vínculo oficial. A rotina de efeitos de saúde deriva de `src/features/automation/conditions/healthConditions.js`. Os registros de condições, restrições, lógica de PV e comandos de dano foram adaptados ou reimplementados.
- [PF1 12.1](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1/-/tree/v12.1/module) e arquivos de [condições](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1/-/blob/v12.1/module/registry/conditions.mjs), [ações](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1/-/blob/v12.1/module/components/action-use.mjs), [chat](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1/-/blob/v12.1/module/chat/chat-actions.mjs) e [atores](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1/-/blob/v12.1/module/documents/actor.mjs).
- [Eventos do Foundry 14](https://foundryvtt.com/api/v14/functions/hookEvents.chatMessage.html) e [renderização do chat](https://foundryvtt.com/api/v14/functions/hookEvents.renderChatMessageHTML.html).
- A licença MIT do código original está em [LICENSE](LICENSE). O conteúdo aberto de regras de condições e buffs derivado da suíte mantém os termos da [Open Game License](ogl.md). Os ícones são cópias sem modificação do conjunto selecionado pelo autor da suíte em [Game-icons.net](https://game-icons.net/about.html), com crédito aos respectivos artistas, conforme [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
