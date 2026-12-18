// Ember & Tide — table, input and pacing. The engine decides what is legal;
// this module only draws the state, turns clicks and keys into engine calls,
// and walks the Keeper's turn one animated step at a time so every play,
// trade and spell can be read as it happens.

import { CARD_BY_ID, SUITS, KEYWORD_TEXT } from './cards.js';
import {
  DIFFICULTIES, newGame, canPlay, targetNeed, legalTargets, playCard,
  canAttack, attack, endTurn, keeperStep, keeperIntent, botStep,
} from './engine.js';
import { cardArtSvg, backdropSvg } from './art.js';
import { sfx, startPad, setMuted, muted } from './audio.js';

const app = document.getElementById('app');
document.getElementById('backdrop').innerHTML = backdropSvg();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seedParam = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));

let state = null;
let screen = 'title'; // title | duel | end
let selection = null; // { type: 'card'|'attacker', index?, uid? }
let busy = false; // true while the Keeper is acting
let lastPlayedUid = null;
let floaters = []; // { uid|'playerHero'|'keeperHero', text, heal }
let difficulty = 'keeper';

const $ = (html) => { const el = document.createElement('div'); el.innerHTML = html; return el.firstElementChild; };
const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, shotMode ? 0 : ms));

function cardHtml(instance, opts = {}) {
  const card = CARD_BY_ID[instance.cardId];
  const suit = SUITS[card.suit];
  const classes = ['card', card.kind, ...(opts.classes ?? [])].join(' ');
  const keywords = (instance.keywords ?? card.keywords ?? [])
    .map((k) => `<span class="keyword">${KEYWORD_TEXT[k]}</span>`).join('');
  const stats = card.kind === 'creature'
    ? `<span class="stat atk" title="Attack">${instance.attack}</span>
       <span class="kind-tag">${suit.name}</span>
       <span class="stat hp ${instance.health < instance.maxHealth ? 'hurt' : ''}" title="Health">${instance.health}</span>`
    : `<span class="kind-tag">${suit.name} spell</span>`;
  const floats = floaters.filter((f) => f.uid === instance.uid)
    .map((f) => `<span class="float-num ${f.heal ? 'heal' : ''}">${f.text}</span>`).join('');
  return `<div class="${classes}" data-uid="${instance.uid}" ${opts.attrs ?? ''}
      style="--suit:${suit.hue};--suit-deep:${suit.deep};${opts.style ?? ''}"
      role="button" aria-label="${esc(card.name)}, cost ${card.cost}. ${esc(card.text)}">
    <span class="cost">${card.cost}</span>
    <span class="suit-tag" title="${suit.name}">${suit.glyph}</span>
    <div class="card-name">${esc(card.name)}</div>
    <div class="art">${cardArtSvg(card, instance.uid)}</div>
    <div class="card-text">${esc(card.text)}${keywords ? `<div class="keyword-row">${keywords}</div>` : ''}</div>
    <div class="stats">${stats}</div>
    ${opts.hotkey ? `<span class="hotkey">${opts.hotkey}</span>` : ''}
    ${floats}
  </div>`;
}

function heroHtml(side) {
  const me = state[side];
  const isKeeper = side === 'keeper';
  const targetable = selection && legalSelectionTargets().includes(isKeeper ? 'keeperHero' : 'playerHero');
  const pips = Array.from({ length: Math.max(me.lightCap, me.light) }, (_, i) =>
    `<span class="pip ${i < me.light ? 'lit' : 'spent'}"></span>`).join('');
  const floats = floaters.filter((f) => f.uid === `${side}Hero`)
    .map((f) => `<span class="float-num ${f.heal ? 'heal' : ''}">${f.text}</span>`).join('');
  return `<div class="hero ${isKeeper ? 'keeper' : ''} ${targetable ? 'targetable' : ''}" data-hero="${side}" style="position:relative">
    <div class="hero-portrait">${isKeeper ? '☾' : '☀'}</div>
    <div>
      <div class="hero-name">${isKeeper ? 'The Lantern Keeper' : 'You, the Challenger'}</div>
      <div class="hero-sub">${isKeeper ? DIFFICULTIES[state.difficulty].name + ' difficulty' : 'Ember & Tide duelist'}</div>
      <div class="light-pips" title="Lantern light">${pips}<span class="hero-sub">&nbsp;${me.light}/${me.lightCap} light</span></div>
    </div>
    <div class="health-orb ${me.health <= 8 ? 'low' : ''}" title="Health">${me.health}</div>
    ${floats}
  </div>
  <div class="deck-count">Deck ${me.deck.length} · Hand ${me.hand.length}${me.fatigue ? ` · Fatigue ${me.fatigue}` : ''}</div>`;
}

function legalSelectionTargets() {
  if (!selection || !state) return [];
  if (selection.type === 'attacker') {
    return legalTargets(state, 'player', 'attack')
      .map((t) => (t === 'hero' ? 'keeperHero' : t));
  }
  const instance = state.player.hand[selection.index];
  if (!instance) return [];
  const need = targetNeed(CARD_BY_ID[instance.cardId]);
  return need ? legalTargets(state, 'player', need) : [];
}

function boardHtml(side) {
  const me = state[side];
  if (!me.board.length) {
    return `<div class="empty-note">${side === 'keeper' ? "The Keeper's side of the table is empty — for now." : 'Your creatures will stand here. Play a card from your hand.'}</div>`;
  }
  const targets = legalSelectionTargets();
  return me.board.map((creature) => {
    const classes = [];
    if (creature.exhausted || creature.frozen) classes.push('exhausted');
    if (creature.frozen) classes.push('frozen');
    if (creature.wardUp) classes.push('warded');
    if (side === 'player' && !busy && canAttack(state, 'player', creature)) classes.push('ready');
    if (selection?.type === 'attacker' && selection.uid === creature.uid) classes.push('selected');
    if (targets.includes(creature)) classes.push('targetable');
    if (creature.uid === lastPlayedUid) classes.push('just-played');
    return cardHtml(creature, { classes, attrs: `data-board="${side}"` });
  }).join('');
}

function hintText() {
  if (busy) return 'The Keeper is thinking… watch the intent line.';
  if (selection?.type === 'attacker') return 'Choose a target — a red-ringed creature, or the Keeper. Esc cancels.';
  if (selection?.type === 'card') return 'Choose a target for your spell. Esc cancels.';
  const playable = state.player.hand.some((_, i) => canPlay(state, 'player', i));
  const ready = state.player.board.some((c) => canAttack(state, 'player', c));
  if (playable && ready) return 'Play a card, or click a green-ringed creature to attack.';
  if (playable) return 'Click a glowing card to play it. Keys 1–8 work too.';
  if (ready) return 'Click a green-ringed creature, then its target.';
  return 'Nothing left to do — end your turn (Space).';
}

function renderDuel() {
  const hand = state.player.hand.map((instance, index) => {
    const playable = !busy && canPlay(state, 'player', index);
    const tilt = (index - (state.player.hand.length - 1) / 2) * 3.2;
    const lift = Math.abs(index - (state.player.hand.length - 1) / 2) * 5;
    return cardHtml(instance, {
      classes: [playable ? 'playable' : 'unplayable', selection?.type === 'card' && selection.index === index ? 'selected' : ''],
      attrs: `data-hand="${index}"`,
      hotkey: index + 1,
      style: `transform: rotate(${tilt}deg) translateY(${lift}px); z-index:${index + 1}`,
    });
  }).join('');
  const keeperHand = state.keeper.hand.map(() => '🂠').join(' ');
  app.innerHTML = `<div id="table">
    <div class="hero-row">${heroHtml('keeper')}
      <div class="intent">☾ ${esc(keeperIntent(state))}</div>
      <div class="deck-count" title="The Keeper's hand">Keeper's hand ${keeperHand || '—'}</div>
    </div>
    <div class="board-row" id="keeper-board">${boardHtml('keeper')}</div>
    <div class="versus-line">EMBER ◆ TIDE ● GROVE ▲ STORM ✦</div>
    <div class="board-row" id="player-board">${boardHtml('player')}</div>
    <div class="hero-row">${heroHtml('player')}
      <div class="banner">${state.active === 'player' ? 'Your turn — spend your light wisely.' : "The Keeper's turn."}</div>
      <div class="turn-badge">Turn ${state.turn}</div>
    </div>
    <div id="hand-row">
      <div id="log">${state.log.slice(-6).map((line) => `<p>${esc(line)}</p>`).join('')}</div>
      <div id="hand">${hand || '<div class="empty-note">Your hand is empty.</div>'}</div>
      <div class="controls">
        <button class="end-turn" id="end-turn" ${busy || state.active !== 'player' ? 'disabled' : ''}>End Turn ⏎</button>
        <button class="small-btn" id="mute">${muted ? '🔇 Sound off (M)' : '🔊 Sound on (M)'}</button>
        <button class="small-btn" id="concede">Concede</button>
      </div>
    </div>
    <div id="hint">${esc(hintText())}</div>
  </div>`;
  wireDuel();
}

function findCreature(uid) {
  for (const side of ['player', 'keeper']) {
    const found = state[side].board.find((c) => c.uid === uid);
    if (found) return found;
  }
  return null;
}

// Compare health before/after an action so damage and healing float up
// from the card or hero they happened to.
function snapshotHealth() {
  const snap = new Map();
  for (const side of ['player', 'keeper']) {
    snap.set(`${side}Hero`, state[side].health);
    for (const c of state[side].board) snap.set(c.uid, c.health);
  }
  return snap;
}
function diffHealth(before) {
  floaters = [];
  for (const side of ['player', 'keeper']) {
    const heroDelta = state[side].health - (before.get(`${side}Hero`) ?? state[side].health);
    if (heroDelta !== 0) floaters.push({ uid: `${side}Hero`, text: heroDelta > 0 ? `+${heroDelta}` : `${heroDelta}`, heal: heroDelta > 0 });
    for (const c of state[side].board) {
      const delta = c.health - (before.get(c.uid) ?? c.health);
      if (delta !== 0) floaters.push({ uid: c.uid, text: delta > 0 ? `+${delta}` : `${delta}`, heal: delta > 0 });
    }
  }
  if (floaters.some((f) => !f.heal)) sfx.hurt();
  if (floaters.some((f) => f.heal)) sfx.heal();
  setTimeout(() => { floaters = []; if (screen === 'duel') renderDuel(); }, 1150);
}

function afterAction(before) {
  diffHealth(before);
  selection = null;
  if (state.phase === 'over') { renderEnd(); return; }
  renderDuel();
}

async function runKeeperTurn() {
  busy = true;
  renderDuel();
  await sleep(750);
  let step;
  let guard = 0;
  while ((step = keeperStep(state)) && guard < 30) {
    guard += 1;
    if (step.kind === 'play') sfx[step.card.kind === 'spell' ? 'spell' : 'play']();
    if (step.kind === 'attack') sfx.attack();
    renderDuel();
    await sleep(820);
    if (state.phase === 'over') break;
  }
  busy = false;
  if (state.phase === 'over') { renderEnd(); return; }
  endTurn(state);
  sfx.turn();
  renderDuel();
}

function wireDuel() {
  app.querySelector('#end-turn')?.addEventListener('click', async () => {
    if (busy || state.active !== 'player') return;
    selection = null;
    endTurn(state);
    sfx.turn();
    if (state.phase === 'over') { renderEnd(); return; }
    await runKeeperTurn();
  });
  app.querySelector('#mute')?.addEventListener('click', () => { setMuted(!muted); renderDuel(); });
  app.querySelector('#concede')?.addEventListener('click', () => {
    state.phase = 'over'; state.winner = 'keeper'; renderEnd();
  });

  app.querySelectorAll('[data-hand]').forEach((el) => {
    el.addEventListener('click', () => {
      if (busy || state.active !== 'player') return;
      startPad();
      const index = Number(el.dataset.hand);
      if (!canPlay(state, 'player', index)) { sfx.denied(); el.classList.add('shaking'); return; }
      const card = CARD_BY_ID[state.player.hand[index].cardId];
      const need = targetNeed(card);
      if (need) {
        if (!legalTargets(state, 'player', need).length) { sfx.denied(); return; }
        selection = { type: 'card', index };
        sfx.select();
        renderDuel();
        return;
      }
      const before = snapshotHealth();
      const playedUid = state.player.hand[index].uid;
      playCard(state, 'player', index);
      lastPlayedUid = playedUid;
      sfx[card.kind === 'spell' ? 'spell' : 'play']();
      afterAction(before);
    });
  });

  app.querySelectorAll('[data-board]').forEach((el) => {
    el.addEventListener('click', () => {
      if (busy || state.active !== 'player') return;
      startPad();
      const creature = findCreature(Number(el.dataset.uid));
      if (!creature) return;
      if (selection) {
        const targets = legalSelectionTargets();
        if (!targets.includes(creature)) { sfx.denied(); return; }
        const before = snapshotHealth();
        if (selection.type === 'attacker') {
          const attacker = findCreature(selection.uid);
          sfx.attack();
          attack(state, 'player', attacker, creature);
        } else {
          sfx.spell();
          playCard(state, 'player', selection.index, creature);
        }
        afterAction(before);
        return;
      }
      if (creature.owner === 'player' && canAttack(state, 'player', creature)) {
        selection = { type: 'attacker', uid: creature.uid };
        sfx.select();
        renderDuel();
      } else {
        sfx.denied();
      }
    });
  });

  app.querySelectorAll('[data-hero]').forEach((el) => {
    el.addEventListener('click', () => {
      if (busy || !selection) return;
      const side = el.dataset.hero;
      const heroKey = `${side}Hero`;
      if (!legalSelectionTargets().includes(heroKey)) { sfx.denied(); return; }
      const before = snapshotHealth();
      if (selection.type === 'attacker') {
        sfx.attack();
        attack(state, 'player', findCreature(selection.uid), 'hero');
      } else {
        sfx.spell();
        playCard(state, 'player', selection.index, heroKey);
      }
      afterAction(before);
    });
  });
}

function renderTitle() {
  screen = 'title';
  const showcase = ['phoenix-warden', 'reef-sentinel', 'elder-oakheart', 'thunder-roc']
    .map((id, i) => {
      const card = CARD_BY_ID[id];
      return cardHtml(
        { uid: 9000 + i, cardId: id, attack: card.attack, health: card.health, maxHealth: card.health, keywords: card.keywords },
        { style: `--tilt:${(i - 1.5) * 5}deg;--lift:${Math.abs(i - 1.5) * 7}px` },
      );
    }).join('');
  app.innerHTML = `<div class="screen">
    <h1 class="game-title">Ember <span class="amp">&amp;</span> Tide</h1>
    <p class="tagline">A lantern-lit card duel against the Keeper of the harbour light.
      Four suits, one shared deck, and a plan you can read before it lands.</p>
    <div class="title-cards">${showcase}</div>
    <div class="difficulty-row">
      ${Object.entries(DIFFICULTIES).map(([key, d]) => `
        <button class="difficulty" data-difficulty="${key}">
          <strong>${key === 'casual' ? '🕯' : key === 'keeper' ? '🏮' : '🌑'} ${d.name}</strong>
          <span>${d.blurb} Keeper at ${d.keeperHealth} health.</span>
        </button>`).join('')}
    </div>
    <div class="howto">
      <b>How to play:</b> spend <b>lantern light</b> (it grows each turn) on creatures and spells.
      Creatures rest a turn unless <b>Swift</b>; <b>Guard</b> must be attacked first;
      <b>Drain</b> heals you, <b>Thorns</b> bites back, <b>Ward</b> negates one hit.
      Read the Keeper's <b>intent line</b>, trade well, and bring the Keeper from 30 to 0 —
      but an empty deck burns, so do not dawdle.
    </div>
    <p class="keys-hint"><kbd>1</kbd>–<kbd>8</kbd> play a card · <kbd>Space</kbd> end turn · <kbd>Esc</kbd> cancel · <kbd>M</kbd> mute</p>
  </div>`;
  app.querySelectorAll('[data-difficulty]').forEach((el) => {
    el.addEventListener('click', () => startDuel(el.dataset.difficulty));
  });
}

function startDuel(chosenDifficulty, seed = seedParam) {
  difficulty = chosenDifficulty;
  state = newGame(seed, difficulty);
  screen = 'duel';
  selection = null;
  busy = false;
  lastPlayedUid = null;
  floaters = [];
  startPad();
  sfx.draw();
  renderDuel();
}

function renderEnd() {
  screen = 'end';
  const won = state.winner === 'player';
  if (!shotMode) (won ? sfx.win : sfx.lose)();
  const confetti = won
    ? `<div class="confetti">${Array.from({ length: 70 }, (_, i) => {
        const colours = ['#ffb347', '#4fc3e8', '#8fd45e', '#c9a2ff', '#ffe9bd'];
        return `<i style="left:${(i * 37) % 100}%;background:${colours[i % colours.length]};
          animation-duration:${2.4 + (i % 7) * 0.35}s;animation-delay:${(i % 11) * 0.16}s"></i>`;
      }).join('')}</div>`
    : '';
  app.innerHTML = `${confetti}<div class="screen end-screen ${won ? 'win' : 'lose'}">
    <div style="font-size:64px">${won ? '🏮' : '🌑'}</div>
    <h1 class="verdict">${won ? 'The Lantern Is Yours' : 'The Light Goes Out'}</h1>
    <p class="end-story">${won
      ? `The Keeper bows and hands you the harbour lantern. Ember and tide, grove and storm — the table was yours in ${state.turn} turns.`
      : `The Keeper dims the lantern and the harbour goes quiet. Your creatures fought ${state.turn} turns — shuffle up and read the intent line closer.`}</p>
    <div class="stat-grid">
      <div class="stat-box"><strong>${state.turn}</strong><span>Turns</span></div>
      <div class="stat-box"><strong>${state.stats.cardsPlayed}</strong><span>Cards played</span></div>
      <div class="stat-box"><strong>${state.stats.damageDealt}</strong><span>Damage dealt</span></div>
      <div class="stat-box"><strong>${state.player.health} – ${Math.max(0, state.keeper.health)}</strong><span>Final health</span></div>
      <div class="stat-box"><strong>${DIFFICULTIES[state.difficulty].name}</strong><span>Difficulty</span></div>
    </div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center">
      <button class="big-btn" id="again">Duel Again</button>
      <button class="small-btn" id="to-title" style="font-size:17px;padding:14px 24px">Change Difficulty</button>
    </div>
    <p class="keys-hint">Press <kbd>Enter</kbd> for an instant rematch</p>
  </div>`;
  app.querySelector('#again').addEventListener('click', () => startDuel(difficulty, Math.floor(Math.random() * 1e9)));
  app.querySelector('#to-title').addEventListener('click', renderTitle);
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'm' || event.key === 'M') {
    setMuted(!muted);
    if (screen === 'duel') renderDuel();
    return;
  }
  if (screen === 'title' && (event.key === 'Enter' || event.key === ' ')) { startDuel('keeper'); return; }
  if (screen === 'end' && event.key === 'Enter') { startDuel(difficulty, Math.floor(Math.random() * 1e9)); return; }
  if (screen !== 'duel' || busy || state.active !== 'player') return;
  if (event.key === 'Escape') { selection = null; renderDuel(); return; }
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    app.querySelector('#end-turn')?.click();
    return;
  }
  const index = Number(event.key) - 1;
  if (index >= 0 && index < state.player.hand.length) {
    app.querySelector(`[data-hand="${index}"]`)?.click();
  }
});

// --- Screenshot scenes ---------------------------------------------------
// ?shot=title|play|win|lose&seed=N renders a real moment of the game: the
// play scene is a genuine duel played forward by the greedy bot on both
// sides, the end scenes are finished duels with the result on screen.
function setupShot() {
  if (shotMode === 'title') { renderTitle(); return; }
  if (shotMode === 'play') {
    state = newGame(seedParam, 'keeper');
    screen = 'duel';
    let guard = 0;
    while (state.turn < 6 && state.phase !== 'over' && guard < 400) {
      guard += 1;
      if (!botStep(state, state.active)) endTurn(state);
    }
    if (state.active !== 'player' && state.phase !== 'over') {
      while (keeperStep(state)) { /* finish the Keeper's turn */ }
      if (state.phase !== 'over') endTurn(state);
    }
    renderDuel();
    return;
  }
  if (shotMode === 'win' || shotMode === 'lose') {
    // Play bot duels from the seed until one ends the way the shot needs,
    // then show that real finished game.
    for (let attempt = 0; attempt < 60; attempt += 1) {
      state = newGame(seedParam + attempt, shotMode === 'win' ? 'casual' : 'nightmare');
      let guard = 0;
      while (state.phase !== 'over' && guard < 3000) {
        guard += 1;
        if (!botStep(state, state.active)) endTurn(state);
      }
      if (state.winner === (shotMode === 'win' ? 'player' : 'keeper')) break;
    }
    difficulty = state.difficulty;
    renderEnd();
    return;
  }
  renderTitle();
}

if (shotMode) {
  setupShot();
  requestAnimationFrame(() => { window.__shotReady = true; });
} else {
  renderTitle();
}
