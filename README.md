<a href="https://clarqii.github.io/orbbis/"><img src=".github/readme/banner.gif" width="100%" alt="Orbbis: make your Discord bot without coding. Particles form the logo, a puzzle piece, a shield, a ticket and a gift."></a>

<p align="center">
  <a href="https://clarqii.github.io/orbbis/editor"><b>Open the editor</b></a> &nbsp;&nbsp;&nbsp;
  <a href="https://clarqii.github.io/orbbis/docs">Docs</a> &nbsp;&nbsp;&nbsp;
  <a href="https://discord.gg/3ePFQtkdzm">Discord</a> &nbsp;&nbsp;&nbsp;
  <a href="https://ko-fi.com/xqops">Donate</a>
</p>

<p align="center">English &nbsp;|&nbsp; <a href="README.pt-BR.md">Português</a></p>

Choose what the bot does, see how it looks on Discord and download it ready to run. It is free, needs no account and works in English and Portuguese.

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/readme/editor-light.png">
  <img src=".github/readme/editor-dark.png" width="100%" alt="Orbbis editor with systems turned on, a preview of the level up message and the test chat replying">
</picture>

## Fourteen systems to turn on

<table>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/welcome.svg" width="28" height="28" alt=""><br><b>Welcome</b><br>Greets everyone who joins.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/goodbye.svg" width="28" height="28" alt=""><br><b>Goodbye</b><br>Lets you know when someone leaves.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/levels.svg" width="28" height="28" alt=""><br><b>Levels</b><br>XP for chatting and roles for leveling up.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/economy.svg" width="28" height="28" alt=""><br><b>Economy</b><br>Your own currency, daily reward and role shop.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/automod.svg" width="28" height="28" alt=""><br><b>Auto-moderation</b><br>Removes banned words, invites and spam.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/moderation.svg" width="28" height="28" alt=""><br><b>Moderation</b><br>Ban, mute and warn, with automatic punishment.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/logs.svg" width="28" height="28" alt=""><br><b>Server logs</b><br>Records joins, leaves and changed messages.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/autorole.svg" width="28" height="28" alt=""><br><b>Auto role</b><br>Gives a role to new members.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/roles.svg" width="28" height="28" alt=""><br><b>Button roles</b><br>Members pick their own roles with a click.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/verify.svg" width="28" height="28" alt=""><br><b>Verification</b><br>Opens the server to whoever clicks.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/tickets.svg" width="28" height="28" alt=""><br><b>Tickets</b><br>A private channel for each request.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/giveaway.svg" width="28" height="28" alt=""><br><b>Giveaways</b><br>Picks a winner among people who react.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src=".github/readme/icons/polls.svg" width="28" height="28" alt=""><br><b>Polls</b><br>Asks a question and counts the votes.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/info.svg" width="28" height="28" alt=""><br><b>Server info</b><br>Commands about the server and its members.</td>
<td width="33%" valign="top"><img src=".github/readme/icons/command.svg" width="28" height="28" alt=""><br><b>Your commands</b><br>With fields, buttons, random replies and cooldowns.</td>
</tr>
</table>

## Banners with each member's picture

<img src=".github/readme/banners.png" width="100%" alt="Four banners drawn by the bot: welcome, level up, rank with an XP bar and goodbye, each with a picture and a name">

The bot draws one for everyone who joins, leaves or levels up. Pick a background and a color, or use your own image. Members can change theirs with `/banner`.

## From zero to a running bot

1. **Paste the token** of the bot you created in the [Discord Developer Portal](https://discord.com/developers/applications).
2. **Build it**: write your commands and turn on systems. The test chat replies the way your bot will.
3. **Download the ZIP**, already set up for the place where it will run.
4. **Invite** the bot to your server with the ready-made link.

The ZIP comes with step-by-step instructions for your computer, Discloud, Railway, Render or DigitalOcean.

## Your token stays with you

Orbbis has no server. Everything happens in your browser, and the token only goes to Discord itself, to show the bot name and picture. It is not saved and it is not part of share links. In the ZIP, it lives only in the `.env` file. Images you upload in the editor are hosted on ImgBB. See the [privacy page](https://clarqii.github.io/orbbis/privacy) for details.

## Under the hood

Plain HTML, CSS and JavaScript, with no dependencies and no build step.

| File | What it does |
|---|---|
| `bot-core.js` | Systems, validation, permissions and the ZIP |
| `bot-runtime.js` | The code that runs inside each bot, with [discord.js](https://discord.js.org) |
| `banner.js` | The banner drawing, used by the preview and by the bot |
| `editor.js` | The editor screen |
| `chat.js` | The test chat |
| `stage.js` | The 3D particles, in WebGL |
| `site.js` | Language, theme and the Discord preview |

## Credits

Icons by [Phosphor Icons](https://phosphoricons.com) (MIT) and logos by [Simple Icons](https://simpleicons.org) (CC0). Banners use [Host Grotesk](https://github.com/Element-Type/HostGrotesk) (OFL) and [resvg-js](https://github.com/thx/resvg-js) (MPL 2.0). Orbbis is not affiliated with Discord.
