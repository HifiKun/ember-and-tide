# Ember & Tide 🏮

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/HifiKun/ember-and-tide/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/HifiKun/ember-and-tide/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Entered in the [make.fun best card game bounty](https://make.fun/bounty/best-card-game-20261218-0000).

A lantern-lit **card game** for the desktop browser: duel the Keeper of the
harbour light with a shared 42-card deck across four suits — **Ember** ◆,
**Tide** ●, **Grove** ▲ and **Storm** ✦. Built for the make.fun
*best card game* bounty (`best-card-game-20261218-0000`).

![The duel table](screenshots/2-duel.jpg)

## How to play

- Spend **lantern light** on creatures and spells. Light starts at 2 and
  grows by 1 every turn, up to 8. You draw a card each turn; hand cap 8,
  board cap 5.
- Creatures rest the turn they are played unless they are **Swift**.
  **Guard** must be attacked first. **Drain** heals your hero for the damage
  dealt, **Thorns** bites attackers back, **Ward** negates the first hit.
- The Keeper's **intent line** tells you its plan before it acts — a board
  clear gathering, a lethal push, a turn spent developing. Read it, hold
  your answers, and trade up.
- Bring the Keeper from 30 health to 0. An empty deck **burns**: every draw
  from nothing deals escalating fatigue damage, so stalling forever loses.
- Three difficulties: Casual (Keeper at 26, half asleep), Keeper (a fair
  duel), Nightmare (34 health and extra light every turn).

Mouse or keyboard: `1`–`8` play a card, `Space` ends the turn, `Esc`
cancels a target, `M` mutes. Sound is synthesised with WebAudio — no audio
files, no images, no network: every card's art is inline SVG painted by
`game/src/art.js`.

## Run it

```sh
node serve.ts          # then open http://127.0.0.1:8080/
```

Or serve `game/` with any static HTTP server and open `game/index.html`.
Screenshot scenes: `?shot=title|play|win|lose&seed=N` renders a real moment
of the game (the play scene is a genuine bot-played duel, seeded).

## Structure

| File | Job |
| --- | --- |
| `game/src/cards.js` | The card pool as data: suits, costs, keywords, effect ops, art recipes |
| `game/src/engine.js` | Rules: zones, light, combat, the one effect interpreter, Keeper AI + intent, greedy bot |
| `game/src/art.js` | Code-painted SVG card art and the harbour backdrop |
| `game/src/audio.js` | Synthesised WebAudio effects and the lantern pad |
| `game/src/main.js` | Table rendering, input, turn pacing, title/end screens, screenshot scenes |
| `game/src/style.css` | The lantern-lit table look |
| `main.ts` | Hands the entry in: copies `game/` + `screenshots/`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |

The engine is pure state transitions with a seeded PRNG, so the same seed
and choices replay the same duel — that is how the screenshots and the
balance checks (300 bot duels: Casual ~66% bot wins, Keeper ~1/3, every
game finishes, every card instance stays in exactly one zone) are produced.

## License

MIT — see [LICENSE](LICENSE).
