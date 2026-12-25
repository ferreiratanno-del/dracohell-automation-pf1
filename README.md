# Dracohell Automation PF1 · beta 0.2.0

Adaptação parcial do Nevela's Automation Suite 3.0.3 para testar com Foundry VTT 14.371 e Pathfinder 1 12.1. Validado em mundo de teste no Foundry VTT 14.371 com Pathfinder 1 12.1 (diagnóstico 8/8, cartão de dano, dano direto, efeitos ao acertar, rastreador, /meta, /preparar, /buffs e migração).

## Instalação na Oracle

1. Mantenha uma cópia de segurança da campanha. Combine uma pausa com os jogadores antes de reiniciar o serviço.
2. No servidor que hospeda o Foundry, extraia o ZIP dentro de `Data/modules/` na pasta de dados da instância. O resultado deve ser `Data/modules/dracohell-automation-pf1/module.json`. Evite uma pasta duplicada. Se já existir uma pasta com esse nome, preserve a cópia anterior separadamente.
3. Reinicie o serviço do Foundry. Crie um mundo de teste vazio com Pathfinder 1 12.1. Entre como mestre e abra **Gerenciar módulos**.
4. Deixe **Nevela's Automation Suite**, **PF1 Automate Damage** e **PF1 Improved Conditions** desligados nesse mundo. Ative **Dracohell Automation PF1 (beta)** e salve. Pode manter libWrapper e socketlib se outros módulos precisarem deles. Esta versão não os exige.
5. Digite `/draco` no chat. Espere **8/8** e **API de dano disponível**. O diagnóstico roda só no seu navegador. Ele tenta construir uma instância de dano de fogo em memória e confere os registros. Não altera fichas. Se aparecer aviso, pare o teste e guarde a mensagem.

A caixa para instalar por URL precisa de um manifesto hospedado. O ZIP é para extração direta na pasta de módulos. Veja a [orientação oficial do Foundry](https://foundryvtt.com/article/modules/).

## Teste rápido

Use duas fichas descartáveis no mapa. Para o primeiro teste, use uma ficha com 12 PV, sem resistências, imunidades, vulnerabilidades ou PV temporários.

| O que fazer | Resultado esperado |
| --- | --- |
| Digitar `/as 5 fogo` sem selecionar ninguém. Clicar em **Aplicar 5** | Aviso de seleção. A ficha fica com 12 PV. |
| Selecionar só essa ficha. Clicar em **Metade 2** e cancelar | Uma janela do PF1, com o alvo correto. A ficha continua com 12 PV. |
| Repetir **Metade 2** e confirmar com o multiplicador normal | A ficha fica com 10 PV. A metade já foi calculada pelo botão. |
| Digitar `/as 3 corte + 3 fogo` | Dano total 6. A metade distribui 1 de corte e 2 de fogo. Confira os tipos e cancele. |
| Usar o ataque comum da ficha e consultar `/draco` | O ataque conserva os controles do PF1. A contagem de ações deve subir. |
| Marcar náusea e tentar uma ação padrão | O padrão é avisar. Só o modo restrito pede ao PF1 para cancelar. |
| Recarregar o mundo e reabrir um cartão da beta | O cartão visível deve apresentar apenas um par de botões. |

Repita com uma ficha que tenha resistência a fogo. Confira no diálogo do PF1 quanto será descontado. Antes de considerar a campanha principal, repita como jogador e acrescente os outros módulos da mesa em pequenos grupos. Se houver erro, guarde o texto do diagnóstico e a primeira mensagem de erro do console, sem dados de acesso.

## Recursos e limites

- **Dano.** Digite `/as` para abrir o formulário ou `/as 1d8+2 corte + 1d6 fogo` para rolar. A fórmula admite dados e valores inteiros, com modificadores sem espaços. Use barra para dois tipos no mesmo componente, como `/as 5 corte/perfurante`. A metade arredonda para baixo no total, distribuindo sobras na ordem dos componentes. Confira o valor na janela, especialmente com resistências diferentes. O seletor usa os tokens controlados com permissão de dono. O PF1 faz o cálculo final. Ataques, críticos, dano não letal e cura das fichas continuam no fluxo nativo. A proteção contra clique duplo vale no mesmo cliente enquanto o diálogo está aberto.
- **Condições.** Oito registros extras incluem Ancorado, Sob camuflagem, Drenagem de energia, Fascinado, Agarrando, Espremido (severo), Imobilizado e Movimento reduzido. A condição de fogo existente é preservada. A versão severa de compressão é distinta da condição normal do sistema. Evite aplicar as duas juntas. Fascinado, Agarrando e Espremido incluem modificadores. Camuflagem e movimento reduzido são indicadores. Não há rolagem automática de chance de falha nem recálculo da velocidade.
- **Ações.** O modo inicial só avisa sobre ações incompatíveis com náusea, agonia com inconsciência e compressão severa. O bloqueio é opcional. Há uma opção separada para impedir jogadores de mover tokens com Ancorado ou Imobilizado.
- **PV.** Desligado por padrão. Com a opção ligada, o mestre ativo sincroniza as condições de incapacitado, morrendo, inconsciente e cambaleante quando os PV ou o dano não letal mudam. Remove apenas efeitos identificados como próprios. Não reduz PV por conta própria nem decide morte ou estabilização. Use apenas com PV comuns. Não confie nessa automação para fichas com regras especiais, talentos que permitem agir abaixo de zero, mortos-vivos ou construtos. O indicador de níveis negativos tem opção própria.
- **Buffs.** Desligados por padrão. Ao terminar uma magia, pede confirmação para ativar um buff já existente, inativo e com nome igual ao da magia, nos alvos sob controle do usuário. Sem alvos, verifica o conjurador. Se houver duas correspondências na ficha, não escolhe. A duração continua a cargo da ficha. Não importa itens nem automatiza salvamentos.
- **Macros.** Oferece os formatos simples de `ASDamage.roll` do Nevela se esse nome estiver livre. Não cria ou migra macros. Fórmulas avançadas com referências de ficha e expressões arbitrárias não são aceitas.
- **Recursos opcionais (desligados por padrão).** Dano direto sem diálogo (sem desconto de resistência/RD/imunidade — o PF1 só calcula isso no diálogo); efeitos ao acertar (flag `hitCondition` no item, com confirmação); rastreador de ações por turno; `/meta`; `/preparar` (restaura preparações diárias); `/buffs` (catálogo Bless, Shield of Faith, Mage Armor, Haste, Prayer, Barkskin, Heroism); migração de esquema ao abrir o mundo; `/atualizar` (checa um manifesto se configurado — sem canal hospedado, apenas avisa).
- **Metamagia (/meta).** Cria uma cópia preparada da magia escolhida com o talento aplicado ao nível efetivo (`slOffset`): Extend/Enlarge/Silent/Still/Reach +1, Empower +2, Maximize/Widen +3, Quicken +4. Não verifica se o conjurador possui o talento, não inclui Heighten e não recalcula dano/CD/duração — o comportamento antigo da suíte, que alterava os dados de rolagem da ação original via `ActionUse.prototype.alterRollData`, ficou de fora.
- **Fora desta beta.** Demais recursos avançados da suíte original e envio de dados a serviços externos. A atualização automática real depende de hospedar manifesto/download (ex.: GitHub Releases).

## Como voltar atrás

No mundo de teste, use **Gerenciar módulos**, desmarque a beta e salve. Os controles e as automações param ao recarregar. Desativar um módulo não desfaz um dano confirmado nem um efeito salvo. Use fichas descartáveis ou restaure o backup do mundo de teste se necessário. A pasta do Nevela original é independente.

As verificações técnicas, os links para o código de referência e os créditos estão em [VALIDACAO.md](VALIDACAO.md).
