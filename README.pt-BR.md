<a href="https://clarqii.github.io/orbbis/"><img src=".github/readme/abertura.gif" width="100%" alt="Orbbis: crie seu bot de Discord sem programar. Partículas formam a logo, um quebra-cabeça, um escudo, um ticket e um presente."></a>

<p align="center">
  <a href="https://clarqii.github.io/orbbis/editor"><b>Abrir o editor</b></a> &nbsp;&nbsp;&nbsp;
  <a href="https://clarqii.github.io/orbbis/docs">Documentação</a> &nbsp;&nbsp;&nbsp;
  <a href="https://discord.gg/3ePFQtkdzm">Discord</a> &nbsp;&nbsp;&nbsp;
  <a href="https://ko-fi.com/xqops">Apoiar</a>
</p>

<p align="center"><a href="README.md">English</a> &nbsp;|&nbsp; Português</p>

Escolha o que o bot faz, veja como fica no Discord e baixe pronto para ligar. É grátis, não precisa de conta e funciona em português e inglês.

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/readme/editor-claro.png">
  <img src=".github/readme/editor-escuro.png" width="100%" alt="Editor do Orbbis com sistemas ligados, a prévia do aviso de nível e o chat de teste respondendo">
</picture>

## Quatorze sistemas para ligar

<table>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/welcome.svg" width="28" height="28" alt=""><br><b>Boas-vindas</b><br>Recebe cada pessoa que entra.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/goodbye.svg" width="28" height="28" alt=""><br><b>Despedida</b><br>Avisa quando alguém sai.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/levels.svg" width="28" height="28" alt=""><br><b>Níveis</b><br>Dá XP a quem conversa e cargos a quem sobe.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/economy.svg" width="28" height="28" alt=""><br><b>Economia</b><br>Moeda própria, prêmio diário e loja de cargos.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/automod.svg" width="28" height="28" alt=""><br><b>Auto-moderação</b><br>Apaga palavras proibidas, convites e spam.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/moderation.svg" width="28" height="28" alt=""><br><b>Moderação</b><br>Bane, silencia e avisa, com punição automática.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/logs.svg" width="28" height="28" alt=""><br><b>Registros</b><br>Guarda entradas, saídas e mensagens alteradas.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/autorole.svg" width="28" height="28" alt=""><br><b>Cargo automático</b><br>Dá um cargo a quem acabou de entrar.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/roles.svg" width="28" height="28" alt=""><br><b>Cargos por botão</b><br>Cada pessoa escolhe os seus clicando.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/verify.svg" width="28" height="28" alt=""><br><b>Verificação</b><br>Libera o servidor para quem clicar.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/tickets.svg" width="28" height="28" alt=""><br><b>Tickets</b><br>Abre um canal privado para cada pedido.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/giveaway.svg" width="28" height="28" alt=""><br><b>Sorteios</b><br>Sorteia um prêmio entre quem reagir.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/polls.svg" width="28" height="28" alt=""><br><b>Enquetes</b><br>Pergunta algo e conta os votos.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/info.svg" width="28" height="28" alt=""><br><b>Informações</b><br>Comandos sobre o servidor e os membros.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/command.svg" width="28" height="28" alt=""><br><b>Seus comandos</b><br>Com campos, botões, respostas sorteadas e espera.</td>
</tr>
</table>

## Banners com a foto de cada pessoa

<img src=".github/readme/banners.png" width="100%" alt="Quatro banners desenhados pelo bot: boas-vindas, subida de nível, rank com barra de XP e despedida, cada um com foto e nome">

O bot desenha um para quem entra, sai ou sobe de nível. Escolha um fundo e uma cor, ou use uma imagem sua. Cada pessoa pode mudar o próprio com `/banner`.

## Do zero ao bot ligado

1. **Cole o token** do bot que você criou no [Discord Developer Portal](https://discord.com/developers/applications).
2. **Monte** os comandos e ligue os sistemas. O chat de teste responde como o bot vai responder.
3. **Baixe o ZIP** já preparado para o lugar onde ele vai rodar.
4. **Convide** o bot para o servidor com o link pronto.

O ZIP sai com o passo a passo para o seu computador, Discloud, Railway, Render ou DigitalOcean.

## O seu token fica com você

O Orbbis não tem servidor. Tudo acontece no navegador, e o token só vai para o próprio Discord, para mostrar o nome e a foto do bot. Ele não é salvo e não entra no link de compartilhar. No ZIP, fica apenas no arquivo `.env`. As imagens que você enviar pelo editor ficam hospedadas no ImgBB. Mais detalhes na [página de privacidade](https://clarqii.github.io/orbbis/privacy).

## Por dentro

HTML, CSS e JavaScript puros, sem dependências e sem etapa de build.

| Arquivo | O que faz |
|---|---|
| `bot-core.js` | Sistemas, validação, permissões e o ZIP |
| `bot-runtime.js` | O código que roda dentro de cada bot, com [discord.js](https://discord.js.org) |
| `banner.js` | O desenho do banner, usado na prévia e no bot |
| `editor.js` | A tela do editor |
| `chat.js` | O chat de teste |
| `stage.js` | As partículas em 3D, em WebGL |
| `site.js` | Idioma, tema e a prévia do Discord |

## Créditos

Ícones do [Phosphor Icons](https://phosphoricons.com) (MIT) e logotipos do [Simple Icons](https://simpleicons.org) (CC0). Os banners usam a fonte [Host Grotesk](https://github.com/Element-Type/HostGrotesk) (OFL) e o [resvg-js](https://github.com/thx/resvg-js) (MPL 2.0). O Orbbis não é afiliado ao Discord.
