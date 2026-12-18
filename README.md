# Sword Brawl.io

A melee arena .io game for the browser. Wind up, swing, parry and dodge-roll against 20–36 bots. Collect orbs and knock out foes to gain might, with no ceiling: a bigger body, heavier hits and more health, but slower swings and an easier target. The weapon grows slower than the body. A giant one-shots fighters far smaller than itself (about a fifth of its might or less) and sends them flying, while evenly matched fighters trade about five hits at any size, and medium and large fighters resist knockback. Smaller attackers hit a giant extra hard, and bots gang up on the biggest fighter.

**Twist:** the edge of the arena crumbles, and the more hurt a fighter is, the farther a hit sends them. Knock a wounded foe off a falling edge for a ring-out.

**Arenas:** Classic (open ring), Hollow (a central pit to fall into), Pillars (solid pillars; a hard knock into one is a wall-slam), Moat (an island ringed by a chasm, crossed by four narrow bridges) Gale Peak (telegraphed gusts push everyone one way, small fighters hardest; hits carried downwind fly farther) and Frozen Lake (slick ice: you slide when you turn or stop, and knockback carries farther; near the edge a ring marks where your slide will stop, red if over).

**Blade, Spear or Maul:** pick a fighting class on the menu. The blade sweeps a wide arc. The spear thrusts in a narrow line with 35% more weapon reach, a slightly slower wind-up, and 70% damage when a foe is right up against you (the shaft). The maul is short and slow (45% longer wind-up) but hits 30% harder with 45% more knockback: the ring-out weapon. Warlords barely budge, so maul blows crack their armour for 25% extra damage instead. In Warlord mode the shaft lands at 85% instead: in the crush around a giant close jabs count for more. About 30% of bots carry spears and 15% mauls. Weapon skins in the Armory are looks only.

**King of the Hill:** a 3-minute match. Stand in the gold circle to score, 3 points a second alone and 1 when it's shared. The hill moves every 36 seconds, and a dashed ring shows where it goes next. You respawn after a knockout and keep your points.

**Team Brawl:** Blue (you) vs Red, equal sides. Teammates can't hurt each other. Every knockout scores for the other side; first to 25/40/50 (Easy/Normal/Hard) or the leader after 3 minutes wins.

**Warlord:** a 3-minute match against waves of giants. A Warlord rises near the middle (900 might, +300 each wave) with four times the health, a slow wide sweep and half the knockback taken. Everyone fights it, and the other fighters still fight each other. You score 1 point per 10 damage dealt to a Warlord and 30 for the felling blow; ring-outs count. Being knocked out costs 15% of your points. Most points at the bell wins.

**Daily arena:** one seeded arena per local date (Normal), with a rotating twist: Glass Floor, Heavy Blows, Spike Storm, Feast or Land of Giants. Records keep your top 10 lives, the best per arena and difficulty, and daily bests.

Play: https://zach-shirley.github.io/sword-brawl/

## Controls
- Desktop: WASD/arrows move, mouse aims, click or J swings, right-click/K/Shift parries, Space/L rolls, P/Esc pauses, M mutes.
- Touch: drag the left side to move; SWING (aims at the nearest foe), PARRY and ROLL buttons.

## Notes
- No build step: plain ES modules. Serve the folder with any static server.
- `npm test` runs the simulation tests (node's built-in runner).
- Saves live in localStorage under `sword-brawl.save`. No service worker.
- Difficulty changes only bot decision quality (reaction time, parry/roll use, spacing, edge sense) and arena density, never stats.

All rights reserved; source is public to read.
