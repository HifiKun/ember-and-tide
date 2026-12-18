// Ember & Tide — the card pool, as data. Every card is one record the engine's
// single effect interpreter reads: a cost in lantern-light, a suit that decides
// its colour and shape, and either a body (attack/health plus keywords) or a
// spell effect written as a list of small ops. Nothing here knows about the DOM.
//
// Power budget (the ruler every card was priced against):
//   1 light ≈ 2 points of stats, or 2 damage, or 3 healing.
//   Keywords cost about half a point of stats each; card draw costs 1 light.
// Suits: ember (fire, aggression), tide (water, control), grove (growth),
// storm (tempo). A deck mixes all four, so a hand always offers two plans.

export const SUITS = {
  ember: { name: 'Ember', glyph: '◆', hue: '#ff7a45', deep: '#7a2d12' },
  tide: { name: 'Tide', glyph: '●', hue: '#4fc3e8', deep: '#14425e' },
  grove: { name: 'Grove', glyph: '▲', hue: '#8fd45e', deep: '#2e5216' },
  storm: { name: 'Storm', glyph: '✦', hue: '#c9a2ff', deep: '#43266e' },
};

// Keywords, in the words the card face uses:
//   guard  — enemies must attack this creature before anything behind it
//   swift  — can attack the turn it is played
//   drain  — damage it deals also heals its hero
//   thorns — attackers take this much damage back
//   ward   — the first spell or effect that would hurt it is negated
export const KEYWORD_TEXT = {
  guard: 'Guard',
  swift: 'Swift',
  drain: 'Drain',
  thorns: 'Thorns 1',
  ward: 'Ward',
};

const creature = (id, name, suit, cost, attack, health, keywords, text, art, onPlay = []) =>
  ({ id, name, suit, cost, kind: 'creature', attack, health, keywords, text, art, onPlay });
const spell = (id, name, suit, cost, ops, text, art) =>
  ({ id, name, suit, cost, kind: 'spell', ops, text, art });

// `art` is a tiny scene recipe the renderer paints as layered shapes:
// a sky pair, a silhouette kind, and an accent. Original, code-drawn, no images.
export const CARD_POOL = [
  // --- Ember: burn bright, trade up, finish fast ---
  creature('cinder-imp', 'Cinder Imp', 'ember', 1, 2, 1, ['swift'],
    'Swift. A spark with somewhere to be.', { sky: ['#3a1408', '#8a3410'], shape: 'imp', accent: '#ffb347' }),
  creature('ash-hound', 'Ash Hound', 'ember', 2, 3, 2, [],
    'It fetches whatever is still burning.', { sky: ['#2b0f06', '#6e2a10'], shape: 'hound', accent: '#ff8c42' }),
  creature('kiln-golem', 'Kiln Golem', 'ember', 4, 4, 5, ['guard'],
    'Guard. The kiln door learned to walk.', { sky: ['#33150a', '#7c3a16'], shape: 'golem', accent: '#ffd166' }),
  creature('phoenix-warden', 'Phoenix Warden', 'ember', 6, 6, 5, ['swift', 'drain'],
    'Swift, Drain. Every ending feeds a beginning.', { sky: ['#40160a', '#a34a18'], shape: 'phoenix', accent: '#ffe29a' }),
  spell('spark-lash', 'Spark Lash', 'ember', 1, [{ op: 'damage', amount: 2, target: 'any' }],
    'Deal 2 damage to anything.', { sky: ['#2b0f06', '#8a3410'], shape: 'bolt', accent: '#ffd166' }),
  spell('cinder-rain', 'Cinder Rain', 'ember', 3, [{ op: 'damageAll', amount: 2, side: 'enemy' }],
    'Deal 2 damage to every enemy creature.', { sky: ['#33150a', '#6e2a10'], shape: 'rain', accent: '#ffb347' }),

  // --- Tide: stall, freeze, outlast ---
  creature('tide-sprite', 'Tide Sprite', 'tide', 1, 1, 3, ['ward'],
    'Ward. Hard to hold, harder to hurt.', { sky: ['#08222e', '#14506e'], shape: 'sprite', accent: '#a8e6ff' }),
  creature('reef-sentinel', 'Reef Sentinel', 'tide', 3, 2, 6, ['guard', 'thorns'],
    'Guard, Thorns 1. The reef does not move. You do.', { sky: ['#06202c', '#0f4a63'], shape: 'reef', accent: '#7fe0d4' }),
  creature('mist-serpent', 'Mist Serpent', 'tide', 5, 5, 6, ['drain'],
    'Drain. It drinks the fog and the fight alike.', { sky: ['#0a2733', '#1a5d7a'], shape: 'serpent', accent: '#c8f4ff' }),
  spell('frost-bind', 'Frost Bind', 'tide', 2, [{ op: 'freeze', target: 'creature' }],
    'Freeze an enemy creature: it skips its next attack.', { sky: ['#08222e', '#1a5d7a'], shape: 'crystal', accent: '#dff7ff' }),
  spell('deep-current', 'Deep Current', 'tide', 2, [{ op: 'draw', amount: 2 }],
    'Draw 2 cards.', { sky: ['#06202c', '#14506e'], shape: 'wave', accent: '#a8e6ff' }),
  spell('undertow', 'Undertow', 'tide', 4, [{ op: 'damage', amount: 5, target: 'creature' }, { op: 'heal', amount: 3 }],
    'Deal 5 damage to a creature. Heal your hero 3.', { sky: ['#0a2733', '#0f4a63'], shape: 'wave', accent: '#7fe0d4' }),

  // --- Grove: grow wide, grow tall, mend ---
  creature('sprout-keeper', 'Sprout Keeper', 'grove', 1, 1, 2, [],
    'On play: heal your hero 2.', { sky: ['#12260a', '#2e5216'], shape: 'sprout', accent: '#d8ffb0' }, [{ op: 'heal', amount: 2 }]),
  creature('bramble-bear', 'Bramble Bear', 'grove', 3, 3, 4, ['thorns'],
    'Thorns 1. Hug at your own risk.', { sky: ['#162b0c', '#3a641c'], shape: 'bear', accent: '#b6e388' }),
  creature('elder-oakheart', 'Elder Oakheart', 'grove', 7, 7, 9, ['guard'],
    'Guard. Older than the lantern, and twice as patient.', { sky: ['#10220a', '#2e5216'], shape: 'oak', accent: '#e8ffc8' }),
  spell('wild-growth', 'Wild Growth', 'grove', 2, [{ op: 'buff', attack: 2, health: 3, target: 'friendly' }],
    'Give a friendly creature +2/+3.', { sky: ['#12260a', '#3a641c'], shape: 'sprout', accent: '#d8ffb0' }),
  spell('mending-rain', 'Mending Rain', 'grove', 3, [{ op: 'heal', amount: 6 }, { op: 'draw', amount: 1 }],
    'Heal your hero 6. Draw a card.', { sky: ['#162b0c', '#2e5216'], shape: 'rain', accent: '#b6e388' }),

  // --- Storm: tempo, tricks, sudden arithmetic ---
  creature('gale-dancer', 'Gale Dancer', 'storm', 2, 2, 2, ['swift'],
    'Swift. On play: draw a card.', { sky: ['#1d1033', '#43266e'], shape: 'dancer', accent: '#e6d4ff' }, [{ op: 'draw', amount: 1 }]),
  creature('thunder-roc', 'Thunder Roc', 'storm', 5, 6, 4, ['swift'],
    'Swift. The sky files its complaint in person.', { sky: ['#241243', '#55307e'], shape: 'roc', accent: '#f0e2ff' }),
  spell('static-surge', 'Static Surge', 'storm', 2, [{ op: 'damage', amount: 3, target: 'any' }],
    'Deal 3 damage to anything.', { sky: ['#1d1033', '#55307e'], shape: 'bolt', accent: '#e6d4ff' }),
  spell('second-wind', 'Second Wind', 'storm', 1, [{ op: 'ready', target: 'friendly' }, { op: 'draw', amount: 1 }],
    'A friendly creature may attack again. Draw a card.', { sky: ['#241243', '#43266e'], shape: 'wave', accent: '#c9a2ff' }),
  spell('lantern-flare', 'Lantern Flare', 'storm', 3, [{ op: 'light', amount: 2 }, { op: 'draw', amount: 1 }],
    'Gain 2 light this turn. Draw a card.', { sky: ['#1d1033', '#6a3fa0'], shape: 'lantern', accent: '#ffe29a' }),
];

export const CARD_BY_ID = Object.fromEntries(CARD_POOL.map((card) => [card.id, card]));

// Both duelists draw from the same 42-card lantern deck (two copies of the
// cheap cards, one of the legends), so the matchup is about sequencing and
// trades, never about who brought the better collection.
export function buildDeckList() {
  const list = [];
  for (const card of CARD_POOL) {
    const copies = card.cost >= 6 ? 1 : 2;
    for (let i = 0; i < copies; i += 1) list.push(card.id);
  }
  return list;
}
