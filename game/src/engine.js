// Ember & Tide — the rules engine. Pure state transitions, no DOM: the same
// functions drive the player's clicks, the Keeper's AI, the screenshot scenes
// and the headless balance tests. Every card instance lives in exactly one
// zone (deck, hand, board, graveyard) and carries a unique id, so a card can
// never be duplicated or lost between zones.
//
// Frame: 42-card decks, opening hand 4 (the Keeper draws 5, going second),
// light starts at 2 and grows by 1 each of your turns up to 8, board cap 5,
// hand cap 8, hero 30 health. An empty deck burns: each draw from nothing
// deals escalating fatigue damage, so every duel ends.

import { CARD_BY_ID, buildDeckList } from './cards.js';

export const HERO_HEALTH = 30;
export const BOARD_CAP = 5;
export const HAND_CAP = 8;
export const LIGHT_CAP = 8;

export const DIFFICULTIES = {
  casual: { name: 'Casual', keeperHealth: 26, keeperLight: 0, blunder: 0.35, blurb: 'The Keeper is half asleep.' },
  keeper: { name: 'Keeper', keeperHealth: 30, keeperLight: 0, blunder: 0.14, blurb: 'A fair duel by lantern light.' },
  nightmare: { name: 'Nightmare', keeperHealth: 34, keeperLight: 1, blunder: 0, blurb: 'The Keeper brought extra light.' },
};

// Seeded PRNG (mulberry32): same seed + same choices = same duel, which is
// what makes the screenshot scenes and balance tests reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

let nextInstanceId = 1;
function instantiate(cardId, owner) {
  const card = CARD_BY_ID[cardId];
  return {
    uid: nextInstanceId++,
    cardId,
    owner,
    attack: card.attack ?? 0,
    health: card.health ?? 0,
    maxHealth: card.health ?? 0,
    keywords: [...(card.keywords ?? [])],
    exhausted: true, // summoning sickness, cleared at the owner's turn start
    frozen: false,
    wardUp: (card.keywords ?? []).includes('ward'),
  };
}

function makeSide(owner, health, rng) {
  return {
    owner,
    health,
    maxHealth: health,
    light: 0,
    lightCap: 1,
    deck: shuffle(buildDeckList(), rng).map((id) => instantiate(id, owner)),
    hand: [],
    board: [],
    graveyard: [],
    fatigue: 0,
  };
}

export function newGame(seed = 1, difficulty = 'keeper') {
  const rng = makeRng(seed);
  const diff = DIFFICULTIES[difficulty] ?? DIFFICULTIES.keeper;
  const state = {
    seed,
    difficulty,
    rng,
    turn: 1,
    active: 'player',
    phase: 'play', // play | over
    winner: null,
    player: makeSide('player', HERO_HEALTH, rng),
    keeper: makeSide('keeper', diff.keeperHealth, rng),
    log: [],
    stats: { cardsPlayed: 0, damageDealt: 0, creaturesLost: 0, turnsTaken: 0 },
  };
  drawCards(state, 'player', 4);
  drawCards(state, 'keeper', 5);
  beginTurn(state, 'player');
  log(state, 'The lantern is lit. Your move.');
  return state;
}

export function other(side) {
  return side === 'player' ? 'keeper' : 'player';
}

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function drawCards(state, side, count) {
  const me = state[side];
  const drawn = [];
  for (let i = 0; i < count; i += 1) {
    if (me.deck.length === 0) {
      me.fatigue += 1;
      damageHero(state, side, me.fatigue, 'fatigue');
      log(state, `${side === 'player' ? 'You reach' : 'The Keeper reaches'} into an empty deck — fatigue ${me.fatigue}.`);
      continue;
    }
    const card = me.deck.pop();
    if (me.hand.length >= HAND_CAP) {
      me.graveyard.push(card);
      log(state, `A card burns away — ${side === 'player' ? 'your' : "the Keeper's"} hand is full.`);
    } else {
      me.hand.push(card);
      drawn.push(card);
    }
  }
  return drawn;
}

function beginTurn(state, side) {
  const me = state[side];
  me.lightCap = Math.min(LIGHT_CAP, me.lightCap + 1);
  me.light = me.lightCap + (side === 'keeper' ? (DIFFICULTIES[state.difficulty]?.keeperLight ?? 0) : 0);
  for (const creature of me.board) {
    if (creature.frozen) {
      creature.frozen = false;
      creature.exhausted = true; // frozen: sits this turn out, thaws after
    } else {
      creature.exhausted = false;
    }
  }
  if (state.turn > 1 || side === 'keeper') drawCards(state, side, 1);
}

export function endTurn(state) {
  if (state.phase === 'over') return;
  state.stats.turnsTaken += state.active === 'player' ? 1 : 0;
  state.active = other(state.active);
  if (state.active === 'player') state.turn += 1;
  beginTurn(state, state.active);
  checkWinner(state);
}

function damageHero(state, side, amount, source) {
  const me = state[side];
  me.health -= amount;
  if (side === 'keeper' && source !== 'fatigue') state.stats.damageDealt += amount;
  checkWinner(state);
}

function healHero(state, side, amount) {
  const me = state[side];
  me.health = Math.min(me.maxHealth, me.health + amount);
}

// Damage to a creature, honouring Ward. Returns the damage actually dealt.
function damageCreature(state, creature, amount) {
  if (amount <= 0) return 0;
  if (creature.wardUp) {
    creature.wardUp = false;
    log(state, `${CARD_BY_ID[creature.cardId].name}'s ward shatters — no damage.`);
    return 0;
  }
  creature.health -= amount;
  return amount;
}

function sweepDead(state) {
  for (const side of ['player', 'keeper']) {
    const me = state[side];
    const dead = me.board.filter((c) => c.health <= 0);
    for (const corpse of dead) {
      me.board = me.board.filter((c) => c !== corpse);
      me.graveyard.push(corpse);
      if (side === 'player') state.stats.creaturesLost += 1;
      log(state, `${CARD_BY_ID[corpse.cardId].name} falls.`);
    }
  }
}

function checkWinner(state) {
  if (state.phase === 'over') return;
  if (state.keeper.health <= 0 && state.player.health > 0) {
    state.phase = 'over';
    state.winner = 'player';
  } else if (state.player.health <= 0) {
    state.phase = 'over';
    state.winner = 'keeper';
  }
}

// --- Playing cards -------------------------------------------------------

export function canPlay(state, side, handIndex) {
  const me = state[side];
  const instance = me.hand[handIndex];
  if (!instance || state.phase === 'over' || state.active !== side) return false;
  const card = CARD_BY_ID[instance.cardId];
  if (card.cost > me.light) return false;
  if (card.kind === 'creature' && me.board.length >= BOARD_CAP) return false;
  return true;
}

// Which targets a card needs before it can be played: null = plays at once.
export function targetNeed(card) {
  if (card.kind === 'creature') return null;
  const targeted = card.ops.find((op) => op.target);
  return targeted ? targeted.target : null;
}

export function legalTargets(state, side, need) {
  const foe = state[other(side)];
  const me = state[side];
  const guards = foe.board.filter((c) => c.keywords.includes('guard'));
  switch (need) {
    case 'any': return [...foe.board, ...me.board, 'keeperHero', 'playerHero'];
    case 'creature': return [...foe.board, ...me.board];
    case 'friendly': return [...me.board];
    case 'attack': return guards.length ? guards : [...foe.board, 'hero'];
    default: return [];
  }
}

// The one effect interpreter: every spell and on-play trigger is a list of
// these ops, resolved in order, active player's effects first.
function resolveOps(state, side, ops, target) {
  const me = state[side];
  const foeSide = other(side);
  for (const op of ops) {
    if (state.phase === 'over') return;
    switch (op.op) {
      case 'damage': {
        if (target === 'keeperHero' || target === 'playerHero') {
          damageHero(state, target === 'keeperHero' ? 'keeper' : 'player', op.amount, 'spell');
        } else if (target && typeof target === 'object') {
          damageCreature(state, target, op.amount);
        }
        break;
      }
      case 'damageAll': {
        const victims = op.side === 'enemy' ? state[foeSide].board : me.board;
        for (const victim of [...victims]) damageCreature(state, victim, op.amount);
        break;
      }
      case 'heal': healHero(state, side, op.amount); break;
      case 'draw': drawCards(state, side, op.amount); break;
      case 'freeze':
        if (target && typeof target === 'object') {
          target.frozen = true;
          target.exhausted = true;
          log(state, `${CARD_BY_ID[target.cardId].name} is frozen solid.`);
        }
        break;
      case 'buff':
        if (target && typeof target === 'object') {
          target.attack += op.attack;
          target.health += op.health;
          target.maxHealth += op.health;
        }
        break;
      case 'ready':
        if (target && typeof target === 'object') target.exhausted = false;
        break;
      case 'light': me.light += op.amount; break;
      default: break;
    }
    sweepDead(state);
  }
}

export function playCard(state, side, handIndex, target = null) {
  if (!canPlay(state, side, handIndex)) return { ok: false, reason: 'cannot play' };
  const me = state[side];
  const [instance] = me.hand.splice(handIndex, 1);
  const card = CARD_BY_ID[instance.cardId];
  me.light -= card.cost;
  if (side === 'player') state.stats.cardsPlayed += 1;
  if (card.kind === 'creature') {
    instance.exhausted = !card.keywords.includes('swift');
    me.board.push(instance);
    log(state, `${side === 'player' ? 'You play' : 'The Keeper plays'} ${card.name}.`);
    resolveOps(state, side, card.onPlay, null);
  } else {
    me.graveyard.push(instance);
    log(state, `${side === 'player' ? 'You cast' : 'The Keeper casts'} ${card.name}.`);
    resolveOps(state, side, card.ops, target);
  }
  sweepDead(state);
  checkWinner(state);
  return { ok: true, card };
}

// --- Combat --------------------------------------------------------------

export function canAttack(state, side, creature) {
  return state.phase !== 'over' && state.active === side
    && !creature.exhausted && !creature.frozen && creature.attack > 0;
}

// target is an enemy creature instance, or 'hero'.
export function attack(state, side, attacker, target) {
  if (!canAttack(state, side, attacker)) return { ok: false };
  const foeSide = other(side);
  const legal = legalTargets(state, side, 'attack');
  const wanted = target === 'hero' ? 'hero' : target;
  if (!legal.includes(wanted)) return { ok: false, reason: 'guard blocks' };
  attacker.exhausted = true;
  const attackerName = CARD_BY_ID[attacker.cardId].name;
  if (target === 'hero') {
    damageHero(state, foeSide, attacker.attack, 'attack');
    log(state, `${attackerName} strikes ${foeSide === 'keeper' ? 'the Keeper' : 'you'} for ${attacker.attack}.`);
    if (attacker.keywords.includes('drain')) healHero(state, side, attacker.attack);
  } else {
    const defenderName = CARD_BY_ID[target.cardId].name;
    const dealt = damageCreature(state, target, attacker.attack);
    const taken = damageCreature(state, attacker, target.attack);
    if (target.keywords.includes('thorns')) damageCreature(state, attacker, 1);
    if (attacker.keywords.includes('drain') && dealt > 0) healHero(state, side, dealt);
    log(state, `${attackerName} attacks ${defenderName} (${dealt} dealt, ${taken} taken).`);
  }
  sweepDead(state);
  checkWinner(state);
  return { ok: true };
}

// --- The Keeper's AI -----------------------------------------------------
// Readable on purpose: the Keeper develops its board, removes your biggest
// threat when it can, trades up, and goes for the hero when ahead or when
// you are low. `intent` states the plan in words before it acts, so the
// player can plan around it — counterplay beats surprise.

export function keeperIntent(state) {
  const me = state.keeper;
  const foe = state.player;
  const playable = me.hand.filter((c) => CARD_BY_ID[c.cardId].cost <= me.light);
  const myPower = me.board.reduce((sum, c) => sum + c.attack, 0);
  const yourPower = foe.board.reduce((sum, c) => sum + c.attack, 0);
  if (foe.health <= myPower && myPower > 0) return 'The Keeper smells the finish — every creature is coming for you.';
  if (playable.some((c) => CARD_BY_ID[c.cardId].kind === 'spell' && CARD_BY_ID[c.cardId].ops.some((op) => op.op === 'damageAll'))
    && foe.board.length >= 3) return 'Cinders gather above the lantern — a board-clearing spell is coming.';
  if (yourPower > myPower + 3) return 'The Keeper is behind and will trade into your creatures.';
  if (playable.length >= 2) return 'The Keeper is developing its board this turn.';
  if (myPower > yourPower) return 'The Keeper is ahead and pressing your hero.';
  return 'The Keeper is weighing its options.';
}

function scorePlay(state, side, instance) {
  const card = CARD_BY_ID[instance.cardId];
  const foe = state[other(side)];
  if (card.kind === 'creature') {
    let score = card.attack * 1.2 + card.health + card.keywords.length * 1.5;
    if (card.keywords.includes('guard') && state[side].health <= 12) score += 3;
    return score;
  }
  let score = 0;
  for (const op of card.ops) {
    if (op.op === 'damage') score += Math.min(op.amount, 4) * 1.4;
    if (op.op === 'damageAll') score += foe.board.length * 2.2;
    if (op.op === 'draw') score += op.amount * 2;
    if (op.op === 'heal') score += state[side].health <= 16 ? op.amount * 0.8 : 0.5;
    if (op.op === 'freeze') score += foe.board.length ? 3.5 : 0;
    if (op.op === 'buff') score += state[side].board.length ? 4 : 0;
    if (op.op === 'ready') score += state[side].board.some((c) => c.exhausted && c.attack >= 3) ? 4 : 0;
    if (op.op === 'light') score += 2.5;
  }
  return score;
}

function pickSpellTarget(state, side, card) {
  const need = targetNeed(card);
  if (!need) return null;
  const foe = state[other(side)];
  const me = state[side];
  const biggest = (list) => [...list].sort((a, b) => (b.attack + b.health) - (a.attack + a.health))[0] ?? null;
  if (need === 'friendly') return biggest(me.board);
  if (need === 'creature') return biggest(foe.board) ?? biggest(me.board);
  if (need === 'any') {
    const damage = card.ops.find((op) => op.op === 'damage')?.amount ?? 0;
    if (foe.health <= damage) return foe === state.keeper ? 'keeperHero' : 'playerHero';
    const killable = foe.board.filter((c) => c.health <= damage && !c.wardUp);
    return biggest(killable) ?? biggest(foe.board)
      ?? (foe === state.keeper ? 'keeperHero' : 'playerHero');
  }
  return null;
}

// One Keeper action at a time, so the UI can animate each step. Returns a
// description, or null when the Keeper is done and the turn passes back.
export function keeperStep(state) {
  if (state.phase === 'over' || state.active !== 'keeper') return null;
  const me = state.keeper;
  const foe = state.player;
  const blunder = DIFFICULTIES[state.difficulty]?.blunder ?? 0;

  // 1) Play the best affordable card, if it is worth playing.
  const options = me.hand
    .map((instance, index) => ({ instance, index, score: scorePlay(state, 'keeper', instance) }))
    .filter(({ index }) => canPlay(state, 'keeper', index))
    .sort((a, b) => b.score - a.score);
  if (options.length && options[0].score >= 2) {
    const pick = state.rng() < blunder && options.length > 1 ? options[options.length - 1] : options[0];
    const card = CARD_BY_ID[pick.instance.cardId];
    const target = pickSpellTarget(state, 'keeper', card);
    if (!targetNeed(card) || target) {
      playCard(state, 'keeper', pick.index, target);
      return { kind: 'play', card };
    }
  }

  // 2) Attack with anything ready: lethal first, favourable trades next,
  //    the hero when ahead, otherwise the biggest threat it can kill.
  const ready = me.board.filter((c) => canAttack(state, 'keeper', c));
  if (ready.length) {
    const legal = legalTargets(state, 'keeper', 'attack');
    const guards = legal.filter((t) => t !== 'hero');
    const totalPower = ready.reduce((sum, c) => sum + c.attack, 0);
    for (const attacker of ready) {
      let target = null;
      if (guards.length) {
        target = guards.find((g) => g.health <= attacker.attack && attacker.health > g.attack)
          ?? guards.sort((a, b) => a.health - b.health)[0];
      } else if (foe.health <= totalPower || foe.board.length === 0) {
        target = 'hero';
      } else {
        const trade = foe.board.find((c) => c.health <= attacker.attack && c.attack >= attacker.attack);
        const myPower = me.board.reduce((sum, c) => sum + c.attack, 0);
        const yourPower = foe.board.reduce((sum, c) => sum + c.attack, 0);
        target = trade ?? (myPower >= yourPower ? 'hero'
          : [...foe.board].sort((a, b) => b.attack - a.attack)[0]);
      }
      if (target) {
        attack(state, 'keeper', attacker, target);
        return { kind: 'attack', attacker, target };
      }
    }
  }
  return null;
}

// A greedy bot for either side — used by the balance tests and the
// screenshot scenes to play real duels forward quickly.
export function botStep(state, side) {
  if (side === 'keeper') return keeperStep(state);
  if (state.phase === 'over' || state.active !== side) return null;
  const me = state[side];
  const options = me.hand
    .map((instance, index) => ({ instance, index, score: scorePlay(state, side, instance) }))
    .filter(({ index }) => canPlay(state, side, index))
    .sort((a, b) => b.score - a.score);
  if (options.length && options[0].score >= 2) {
    const card = CARD_BY_ID[options[0].instance.cardId];
    const target = pickSpellTarget(state, side, card);
    if (!targetNeed(card) || target) {
      playCard(state, side, options[0].index, target);
      return { kind: 'play', card };
    }
  }
  const ready = me.board.filter((c) => canAttack(state, side, c));
  if (ready.length) {
    const legal = legalTargets(state, side, 'attack');
    const attacker = ready[0];
    const guards = legal.filter((t) => t !== 'hero');
    const target = guards.length ? guards[0]
      : (state.keeper.health <= ready.reduce((s, c) => s + c.attack, 0) ? 'hero'
        : (state.keeper.board.find((c) => c.health <= attacker.attack) ?? 'hero'));
    attack(state, side, attacker, target);
    return { kind: 'attack', attacker, target };
  }
  return null;
}

export function playBotGame(seed, difficulty = 'keeper', maxTurns = 60) {
  const state = newGame(seed, difficulty);
  let guard = 0;
  while (state.phase !== 'over' && state.turn <= maxTurns && guard < 4000) {
    guard += 1;
    if (!botStep(state, state.active)) endTurn(state);
  }
  return state;
}
