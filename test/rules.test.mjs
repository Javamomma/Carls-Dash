import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGame } from './fixture.mjs';

const DT = 1 / 60;
const HOSTILE = ['log', 'snake', 'branch', 'crusher', 'bat', 'cart', 'barrier', 'hunter', 'vine', 'goblin'];

// A fresh run with a quiet room: no scripted spawns, grounded Carl, vulnerable, full HP.
function quietRoom(seed = 7) {
  const { game } = loadGame({ seed });
  game.roomEvents = [];
  game.roomDuration = 1e9;
  game.hazards = [];
  game.features = [];
  game.pickups = [];
  game.player.invincible = 0;
  return game;
}

function step(game, frames) {
  for (let i = 0; i < frames; i++) game.update(DT);
}

// Drops a hazard of this type onto Carl's box and returns it.
function placeOnCarl(game, type) {
  game.spawnHazard(type, game.player.x + 2);
  return game.hazards[game.hazards.length - 1];
}

for (const type of HOSTILE) {
  test(`every hostile hazard costs a vulnerable Carl 1 HP: ${type}`, () => {
    const game = quietRoom();
    assert.equal(game.hp, 4);
    placeOnCarl(game, type);
    step(game, 3);
    assert.equal(game.hp, 3, `${type} should cost exactly 1 HP`);
  });
}

test("the hunter boss's shot hurts", () => {
  const game = quietRoom();
  game.floor = 5;
  game.startBoss();
  game.boss.timer = 0;
  game.updateBoss(.02);
  const shot = game.hazards.find(hazard => hazard.type === 'hunterShot');
  assert.ok(shot, 'the boss should fire a hunterShot');
  shot.x = game.player.x + 2;
  shot.y = game.player.y + 10;
  step(game, 3);
  assert.equal(game.hp, 3);
});

test('pit still hurts', () => {
  const game = quietRoom();
  placeOnCarl(game, 'pit');
  step(game, 3);
  assert.equal(game.hp, 3);
});

test('flame is harmless during its warning and hurts once it runs out', () => {
  const game = quietRoom();
  const flame = placeOnCarl(game, 'flame');
  assert.ok(flame.telegraph > 0, 'flame starts with a warning');
  let frames = 0;
  while (game.hp === 4 && frames < 120) {
    flame.x = game.player.x + 2;
    game.update(DT);
    frames += 1;
    if (flame.telegraph > 0) assert.equal(game.hp, 4, 'no damage during the warning');
  }
  assert.equal(game.hp, 3, 'flame hurts after the warning');
  assert.ok(frames * DT >= .6, 'the hit comes only after the .65s warning');
});

test('invincibility still protects', () => {
  for (const type of [...HOSTILE, 'pit', 'hunterShot']) {
    const game = quietRoom();
    game.player.invincible = 5;
    placeOnCarl(game, type);
    step(game, 3);
    assert.equal(game.hp, 4, `${type} should not hurt an invincible Carl`);
  }
});

test('stomp: a falling Carl destroys a goblin without damage', () => {
  const game = quietRoom();
  game.player.airborne = true;
  game.player.vy = 120;
  game.player.y = 310;
  const goblin = placeOnCarl(game, 'goblin');
  step(game, 1);
  assert.equal(game.hp, 4);
  assert.equal(goblin.on, false, 'the goblin is destroyed');
  assert.equal(game.roomStats.stomps, 1);
});

test('cart smash: a cart-borne Carl smashes a log and a barrier', () => {
  const game = quietRoom();
  game.player.vehicleTime = 5;
  const log = placeOnCarl(game, 'log');
  const barrier = placeOnCarl(game, 'barrier');
  step(game, 1);
  assert.equal(game.hp, 4);
  assert.equal(log.on, false);
  assert.equal(barrier.on, false);
  assert.equal(game.roomStats.smashes, 2);
});

test('trap: an armed trap snares a ground hazard', () => {
  const game = quietRoom();
  game.trapArmed = true;
  const log = placeOnCarl(game, 'log');
  step(game, 1);
  assert.equal(game.hp, 4);
  assert.equal(log.on, false);
  assert.equal(game.trapArmed, false);
});

test('grease: a greased ground hazard changes teams', () => {
  const game = quietRoom();
  game.greaseReady = true;
  const log = placeOnCarl(game, 'log');
  step(game, 1);
  assert.equal(game.hp, 4);
  assert.equal(log.friendly, true);
  assert.equal(game.greaseReady, false);
});

// Collects the cart through the real pickup path and returns the game.
function collectCart(game) {
  game.spawnRoomEvent([0, 'vehicle']);
  const cart = game.pickups.find(pickup => pickup.type === 'vehicle');
  cart.x = game.player.x;
  cart.y = game.player.y;
  step(game, 2);
  return game;
}

test('riding the cart keeps drawing', () => {
  const game = collectCart(quietRoom());
  assert.ok(game.player.vehicleTime > 0, 'the pickup should put Carl in the cart');
  for (let i = 0; i < 180; i++) {
    if (i === 40) game.player.dash();
    if (i === 100) game.player.jump();
    game.update(DT);
    game.draw();
  }
  assert.ok(game.player.vehicleTime > 0, 'Carl should still be riding after 3 seconds of drawing');
});

test('the frame loop survives the cart', () => {
  const { game, clock } = loadGame({ seed: 7 });
  game.roomEvents = [];
  game.roomDuration = 1e9;
  game.hazards = [];
  game.features = [];
  game.pickups = [];
  collectCart(game);
  assert.ok(game.player.vehicleTime > 0);
  const before = game.time;
  for (let i = 0; i < 120; i++) {
    clock.frame();
    assert.ok(clock.rafQueue.length > 0, `frame ${i} should schedule the next frame`);
  }
  assert.ok(game.time > before + 1, 'game time should keep advancing while riding');
});

// --- pause safety -----------------------------------------------------------

// A fresh run standing in a boss fight, with the frame loop primed.
function bossFight(seed = 7, floor = 1) {
  const loaded = loadGame({ seed });
  loaded.game.floor = floor;
  loaded.game.startBoss();
  return loaded;
}

// Wall-clock and frames together, so both window timers and the game loop get a chance to run.
function runFor(clock, ms) {
  for (let t = 0; t < ms; t += 1000 / 60) clock.frame();
}

test('pausing across the boss exit still opens the safe room', () => {
  const { game, clock } = bossFight();
  game.hitBoss(game.boss.hp, true);
  assert.equal(game.boss.defeated, true);
  runFor(clock, 300);
  game.pause();
  assert.equal(game.state, 'PAUSED');
  runFor(clock, 3000);
  assert.equal(game.state, 'PAUSED');
  game.resume();
  runFor(clock, 2000);
  assert.equal(game.state, 'SAFE');
});

test('a stale boss exit from an earlier boss or run does nothing', () => {
  // A new boss on the next floor must keep fighting.
  const a = bossFight();
  a.game.hitBoss(a.game.boss.hp, true);
  runFor(a.clock, 300);
  a.game.floor = 2;
  a.game.startBoss();
  runFor(a.clock, 3000);
  assert.equal(a.game.state, 'BOSS');
  assert.equal(a.game.boss.defeated, false);

  // A fresh run must not be dragged to the old boss's safe room.
  const b = bossFight();
  b.game.hitBoss(b.game.boss.hp, true);
  runFor(b.clock, 300);
  b.game.start(false);
  runFor(b.clock, 3000);
  assert.notEqual(b.game.state, 'SAFE');
  assert.equal(b.game.state, 'RUNNING');
});

function pauseSnapshot(game) {
  const p = game.player;
  return JSON.stringify({
    state: game.state, viewers: game.viewers, boxes: game.boxes, inventory: game.inventory,
    y: p.y, vy: p.vy, jumps: p.jumps, airborne: p.airborne, dashCooldown: p.dashCooldown, slideTime: p.slideTime,
    donutCooldown: game.donutCooldown, roomStats: game.roomStats, hp: game.hp, invincible: p.invincible,
    items: game.inventory.map(item => [item.id, item.charges]),
  });
}

test('keyboard input while paused changes nothing', () => {
  const { game, clock, fire } = loadGame({ seed: 7 });
  game.roomEvents = [];
  game.roomDuration = 1e9;
  game.hazards = [];
  game.features = [];
  game.pickups = [];
  // Usable items and a ready Donut, so a leaked 1-3 or D press would visibly change something.
  for (const id of ['medkit', 'shield', 'magnet']) {
    game.pendingLoot = { options: [id], replacing: null };
    game.takeLoot(id);
  }
  game.hp = 2;
  game.donutCooldown = 0;
  game.pause();
  assert.equal(game.state, 'PAUSED');
  assert.equal(game.inventory.length, 3);
  const before = pauseSnapshot(game);
  const keys = [
    { code: 'Space', key: ' ' }, { code: 'ArrowUp', key: 'ArrowUp' }, { code: 'ArrowDown', key: 'ArrowDown' },
    { code: 'ArrowDown', key: 'ArrowDown' }, { code: 'ArrowDown', key: 'ArrowDown' },
    { code: 'KeyD', key: 'd' }, { code: 'Digit1', key: '1' }, { code: 'Digit2', key: '2' }, { code: 'Digit3', key: '3' },
    { code: 'ArrowLeft', key: 'ArrowLeft' }, { code: 'ArrowRight', key: 'ArrowRight' },
  ];
  for (const key of keys) {
    fire('window', 'keydown', key);
    clock.frame();
  }
  runFor(clock, 500);
  assert.equal(pauseSnapshot(game), before);
  fire('window', 'keydown', { code: 'Escape', key: 'Escape' });
  assert.equal(game.state, 'RUNNING');
});

test('Scout, then restart: the route table is unchanged', () => {
  const { game, elements, sandbox } = loadGame({ seed: 11 });
  const routes = () => vm.runInContext('ROUTES', sandbox);
  const snapshot = JSON.parse(JSON.stringify(routes()));
  let mysteryIndex = -1;
  for (let tries = 0; tries < 200 && mysteryIndex < 0; tries++) {
    game.showDoors();
    mysteryIndex = game.doorChoices.findIndex(route => route.id === 'mystery');
  }
  assert.ok(mysteryIndex >= 0, 'a mystery door should come up within 200 rolls');
  game.donutMode = 'SCOUT';
  game.donutCooldown = 0;
  elements.get('scoutDoorBtn').onclick();
  assert.match(game.doorChoices[mysteryIndex].title, /^SCOUTED: /, 'the visible door should be revealed');
  game.start(false);
  assert.deepEqual(JSON.parse(JSON.stringify(routes())), snapshot);
  assert.ok(routes().some(route => route.id === 'mystery'));
});

test('Retry after a daily stays daily, and after a normal run stays normal', () => {
  for (const daily of [true, false]) {
    const { game, elements } = loadGame({ seed: 5, start: false });
    game.start(daily);
    const seed = game.seed;
    game.roomEvents = [];
    game.roomDuration = 1e9;
    game.hazards = [];
    game.player.invincible = 0;
    game.hp = 1;
    placeOnCarl(game, 'snake');
    step(game, 3);
    assert.equal(game.state, 'GAMEOVER');
    elements.get('retryBtn').onclick();
    assert.equal(game.daily, daily);
    assert.equal(game.state, 'RUNNING');
    if (daily) assert.equal(game.seed, seed, 'a daily retry should use the daily seed');
  }
});

test('restarting mid-dive does not slam on the new run\'s first landing', () => {
  const game = quietRoom(3);
  game.player.jump();
  step(game, 5);
  game.player.dive();
  assert.equal(game.diveActive, true);
  game.start(false);
  game.roomEvents = [];
  game.roomDuration = 1e9;
  game.hazards = [];
  game.features = [];
  game.pickups = [];
  let slams = 0;
  game.groundSlam = () => { slams += 1; };
  game.player.jump();
  step(game, 120);
  assert.equal(game.player.airborne, false, 'Carl should have landed');
  assert.equal(slams, 0);
});

// --- loot choices ----------------------------------------------------------
const ALL_ITEMS = ['bomb', 'grease', 'shield', 'medkit', 'magnet', 'trap', 'spring', 'flare', 'remote', 'fanclub'];
const plain = value => JSON.parse(JSON.stringify(value));
const held = id => ({ id, name: `HELD ${id.toUpperCase()}`, icon: '*', description: '', charges: 1 });
const offered = game => [...game.elements.get('lootChoices').innerHTML.matchAll(/data-loot="([^"]+)"/g)].map(m => m[1]);

function safeRoomWith(boxes) {
  const { game, elements } = loadGame({ seed: 11 });
  game.showSafeRoom('door');
  game.boxes = [...boxes];
  game.inventory = [];
  game.renderSafeRoom();
  return Object.assign(game, { elements });
}

test('opening a second box waits for the first choice', () => {
  for (const resolve of ['take', 'discard']) {
    const game = safeRoomWith(['bronze', 'bronze']);
    game.openBox('bronze');
    const options = offered(game);
    assert.equal(options.length, 3);
    assert.equal(game.boxes.length, 1);
    assert.match(game.elements.get('lootChoices').innerHTML, /DISCARD/);
    assert.match(game.elements.get('boxes').innerHTML, /disabled/);
    assert.equal(game.elements.get('leaveSafeBtn').disabled, true);

    game.openBox('bronze');
    assert.equal(game.boxes.length, 1, 'second box stays closed');
    assert.deepEqual(offered(game), options, 'pending options unchanged');
    game.leaveSafeRoom();
    assert.equal(game.state, 'SAFE', 'cannot leave with a pending choice');

    if (resolve === 'take') game.takeLoot(options[0]); else game.discardLoot();
    assert.equal(game.elements.get('leaveSafeBtn').disabled, false);
    assert.doesNotMatch(game.elements.get('boxes').innerHTML, /disabled/);
    game.openBox('bronze');
    assert.equal(game.boxes.length, 0, `next box opens after ${resolve}`);
    assert.equal(offered(game).length, 3);
  }
});

test('a fourth item asks before replacing', () => {
  const game = safeRoomWith(['gold', 'gold', 'gold', 'gold']);
  game.openBox('gold');
  const options = offered(game);
  const fillers = ALL_ITEMS.filter(id => !options.includes(id)).slice(0, 3);
  const setHeld = () => { game.inventory = fillers.map(held); };
  setHeld();
  const before = plain(game.inventory);

  game.takeLoot(options[0]);
  assert.deepEqual(plain(game.inventory), before, 'nothing dropped yet');
  const html = game.elements.get('lootChoices').innerHTML;
  assert.equal([...html.matchAll(/REPLACE /g)].length, 3);
  for (const id of fillers) assert.ok(html.includes(`REPLACE HELD ${id.toUpperCase()}`));
  assert.match(html, /DISCARD NEW/);
  game.openBox('gold');
  assert.equal(game.boxes.length, 3, 'still pending: no other box opens');

  game.replaceItem(1);
  assert.deepEqual(plain(game.inventory.map(i => i.id)), [fillers[0], options[0], fillers[2]]);
  assert.equal(game.inventory[1].charges, 1);
  assert.equal(game.elements.get('lootChoices').classList.contains('hidden'), true);

  game.openBox('gold');
  setHeld();
  game.takeLoot(offered(game).find(id => !fillers.includes(id)));
  game.discardLoot();
  assert.deepEqual(plain(game.inventory.map(i => i.id)), fillers, 'discard new keeps all three');
  assert.equal(game.elements.get('leaveSafeBtn').disabled, false);

  game.openBox('gold');
  const again = offered(game);
  game.inventory = [again[0], fillers[1], fillers[2]].map(held);
  game.takeLoot(again[0]);
  assert.equal(game.inventory[0].charges, 2, 'held item just gains charges');
  assert.doesNotMatch(game.elements.get('lootChoices').innerHTML, /REPLACE/);
  assert.equal(game.inventory.length, 3);
});

// --- boss waves --------------------------------------------------------------

test('Furnace Foreman waves keep their crusher, which arrives after the flame', () => {
  const { game } = bossFight(7, 2);
  assert.equal(game.boss.kind, 1);
  game.boss.timer = 0;
  game.update(DT);
  const flame = game.hazards.find(h => h.type === 'flame');
  const crusher = game.hazards.find(h => h.type === 'crusher');
  assert.ok(flame && crusher, 'a wave spawns a flame and a crusher');
  assert.ok(crusher.x > flame.x, 'the crusher trails the flame');
  let visible = false;
  for (let i = 0; i < 600 && !visible; i++) {
    game.boss.timer = 99; // hold further waves back
    game.update(DT);
    assert.ok(game.hazards.includes(crusher), 'the crusher is not culled off the right edge');
    visible = crusher.x < 240;
  }
  assert.ok(visible, 'the crusher reaches the visible screen');
});

// Game text reaches innerHTML through escapeHtml, so markup in a table field renders as text.
test('game text placed into innerHTML is escaped', () => {
  const PAYLOAD = '<img src=x onerror=1>';
  const ESCAPED = '&lt;img src=x onerror=1&gt;';
  const { game, elements, sandbox } = loadGame({ seed: 7 });
  const table = name => vm.runInContext(name, sandbox);
  const html = id => elements.get(id).innerHTML;
  const assertEscaped = (id, what) => {
    assert.ok(!html(id).includes('<img'), `${what}: raw <img in #${id}`);
    assert.ok(html(id).includes(ESCAPED), `${what}: escaped text missing from #${id}`);
  };

  table('ROUTES').forEach(route => { route.icon = PAYLOAD; });
  game.showDoors();
  assertEscaped('doors', 'route icon (showDoors)');
  elements.get('doors').innerHTML = '';
  game.showDoorsFromExisting();
  assertEscaped('doors', 'route icon (showDoorsFromExisting)');

  table('SPONSOR_OFFERS').forEach(offer => { offer.title = PAYLOAD; offer.now = PAYLOAD; offer.next = PAYLOAD; });
  game.showSponsor();
  assertEscaped('sponsorChoices', 'sponsor offer');

  table('CLASSES').forEach(entry => { entry.name = PAYLOAD; entry.icon = PAYLOAD; entry.description = PAYLOAD; });
  game.showClasses();
  assertEscaped('classes', 'class card');

  game.inventory = [{ id: 'x', name: 'Bomb', icon: PAYLOAD, charges: 1 }];
  game.renderSafeRoom();
  assertEscaped('safeInventory', 'safe-room item icon');
  game.updateHud();
  assertEscaped('itemRack', 'HUD item icon');
});

// --- touch controls ----------------------------------------------------------
const touch = (fire, type, x, y, id = 1) => fire(type === 'pointerdown' ? 'game' : 'window', type, { pointerId: id, clientX: x, clientY: y });

test('a touch jumps on contact, without waiting for the finger to lift', () => {
  const { game, fire } = loadGame({ seed: 3 });
  touch(fire, 'pointerdown', 200, 300);
  assert.equal(game.player.airborne, true);
  assert.equal(game.player.jumps, 1);
  touch(fire, 'pointerup', 200, 300);
  assert.equal(game.player.jumps, 1, 'lifting the finger must not jump again');
});

test('a quick swipe down from the ground slides instead of hopping', () => {
  const { game, fire } = loadGame({ seed: 3 });
  touch(fire, 'pointerdown', 200, 300);
  for (let i = 0; i < 3; i++) game.update(1 / 60);
  touch(fire, 'pointermove', 202, 340);
  assert.equal(game.player.airborne, false, 'the press\'s jump is taken back');
  assert.ok(game.player.slideTime > 0, 'Carl is sliding');
  assert.equal(game.diveActive, false, 'a ground swipe is not a dive-stomp');
  assert.equal(game.roomStats.slides, 1);
});

test('a swipe down after hanging in the air is a dive', () => {
  const { game, fire, clock } = loadGame({ seed: 3 });
  touch(fire, 'pointerdown', 200, 300);
  clock.advance(400);
  for (let i = 0; i < 24; i++) game.update(1 / 60);
  touch(fire, 'pointermove', 200, 345);
  assert.equal(game.diveActive, true);
});

test('a swipe up dashes on the ground, and keeps the jump when the dash is recharging', () => {
  const first = loadGame({ seed: 3 });
  touch(first.fire, 'pointerdown', 200, 300);
  touch(first.fire, 'pointermove', 200, 260);
  assert.ok(first.game.player.dashTime > 0);
  assert.equal(first.game.player.airborne, false);

  const second = loadGame({ seed: 3 });
  second.game.player.dashCooldown = 2;
  touch(second.fire, 'pointerdown', 200, 300);
  touch(second.fire, 'pointermove', 200, 260);
  assert.equal(second.game.player.airborne, true, 'no dash available, so the jump stands');
});

test('a tap just before landing is remembered and jumps on touchdown', () => {
  const { game, fire } = loadGame({ seed: 3 });
  game.hazards = []; game.roomEvents = [];
  const p = game.player;
  p.jump(); p.jump();
  let frames = 0;
  do game.update(1 / 60); while ((p.vy <= 0 || p.y < 350 - p.h - 6) && frames++ < 200);
  touch(fire, 'pointerdown', 200, 300);
  assert.equal(p.jumps, 2, 'no jump is available in the air');
  for (let i = 0; i < 6 && p.jumps !== 1; i++) game.update(1 / 60);
  assert.equal(p.jumps, 1, 'the buffered tap fired on landing');
  assert.ok(p.vy < 0);
});

test('holding the jump key does not burn the air jump', () => {
  const { game, fire } = loadGame({ seed: 3 });
  fire('window', 'keydown', { code: 'Space', key: ' ' });
  fire('window', 'keydown', { code: 'Space', key: ' ', repeat: true });
  assert.equal(game.player.jumps, 1);
});

test('the slide and dash buttons act on touch-down', () => {
  const { game, fire } = loadGame({ seed: 3 });
  fire('slideBtn', 'pointerdown', {});
  assert.ok(game.player.slideTime > 0);
  fire('dashBtn', 'pointerdown', {});
  assert.ok(game.player.dashTime > 0);
});

test('the item rack is rebuilt only when the loadout changes, so taps on it land', () => {
  const { game, elements, sandbox } = loadGame({ seed: 3 });
  vm.runInContext('__game.inventory = [{ id: "medkit", ...ITEMS.medkit, charges: 2 }];', sandbox);
  game.update(1 / 60);
  const rack = elements.get('itemRack');
  assert.match(rack.innerHTML, /data-item="0"/);
  rack.innerHTML = 'UNTOUCHED';
  for (let i = 0; i < 30; i++) game.update(1 / 60);
  assert.equal(rack.innerHTML, 'UNTOUCHED');
  game.useItem(0);
  assert.match(rack.innerHTML, /×1/);
});

test('options are saved with the best score and survive a reload', () => {
  const { game, localStorage } = loadGame({ seed: 3 });
  game.toggleSetting('buttons');
  const saved = JSON.parse(localStorage.getItem('carlsDoorwayDash.v2'));
  assert.equal(saved.settings.buttons, false);
  assert.equal(saved.settings.sound, true);
});
