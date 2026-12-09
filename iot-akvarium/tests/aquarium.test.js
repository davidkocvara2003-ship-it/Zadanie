/* =========================================================
   Testy logiky akvária (node:test, bez dosky a bez prehliadača)
   Spustenie:  make test   alebo   node --test "tests/*.test.js"
   ========================================================= */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../data/aquarium.js');

/** Generátor „náhody“, ktorý vždy vráti 0.5 → šum = 0 (deterministický test). */
const noNoise = () => 0.5;

test('počiatočný stav má všetky senzory a zariadenia a je platný JSON', () => {
  const state = A.createInitialState();
  const parsed = JSON.parse(A.toJSON(state));

  assert.deepEqual(Object.keys(parsed.sensors).sort(), ['oxygen', 'ph', 'temperature', 'waterLevel']);
  assert.deepEqual(Object.keys(parsed.actuators).sort(), ['aerator', 'heater', 'light', 'refillPump']);
  assert.equal(parsed.settings.targetTemperature, 25);
  assert.equal(parsed.stats.feedings, 0);
});

test('vzduchovanie a osvetlenie sa zapínajú nezávisle a pôvodný stav sa nemení', () => {
  const original = A.createInitialState();
  const withAir = A.setAerator(original, true);
  const withBoth = A.setLight(withAir, true);
  const lightOnly = A.setAerator(withBoth, false);

  assert.equal(withAir.actuators.aerator, true);
  assert.equal(withAir.actuators.light, false);
  assert.equal(lightOnly.actuators.aerator, false);
  assert.equal(lightOnly.actuators.light, true);
  assert.equal(original.actuators.aerator, false, 'funkcia nesmie meniť vstupný stav');
});

test('platná cieľová teplota sa nastaví a zaokrúhli na krok 0,5 °C', () => {
  const state = A.setTargetTemperature(A.createInitialState(), '26,3');
  assert.equal(state.settings.targetTemperature, 26.5);

  assert.deepEqual(A.validateTargetTemperature(20), { valid: true, value: 20 });
  assert.deepEqual(A.validateTargetTemperature(' 30 '), { valid: true, value: 30 });
});

test('neplatná cieľová teplota je odmietnutá a stav sa nezmení', () => {
  const state = A.createInitialState();
  const invalidInputs = ['', '   ', 'abc', '24abc', '1e3', '0x10', 19.5, 30.5, 100, -5, NaN, Infinity, null, undefined, {}, true];

  for (const input of invalidInputs) {
    const result = A.validateTargetTemperature(input);
    assert.equal(result.valid, false, `vstup ${String(input)} mal byť neplatný`);
    assert.equal(typeof result.error, 'string');
    assert.throws(() => A.setTargetTemperature(state, input), RangeError);
  }
  assert.equal(state.settings.targetTemperature, 25);
});

test('prepínače odmietnu iné hodnoty ako true/false', () => {
  const state = A.createInitialState();
  assert.throws(() => A.setAerator(state, 'yes'), TypeError);
  assert.throws(() => A.setLight(state, 1), TypeError);
  assert.throws(() => A.setSimulationRunning(state, undefined), TypeError);
});

test('ohrievač sa zapne pod cieľom a vypne po jeho dosiahnutí (hysterézia)', () => {
  let state = A.createInitialState();               // 23 °C, cieľ 25 °C
  state = A.updateHeater(state);
  assert.equal(state.actuators.heater, true);

  state.sensors.temperature = 24.8;                  // medzi (cieľ − 0,5) a cieľom
  assert.equal(A.updateHeater(state).actuators.heater, true, 'v pásme hysterézie ostáva zapnutý');

  state.sensors.temperature = 25;
  assert.equal(A.updateHeater(state).actuators.heater, false);
});

test('dopĺňanie vody sa zapne pri nízkej hladine a vypne pri plnej', () => {
  const state = A.createInitialState();
  state.sensors.waterLevel = 84;
  const low = A.updateRefill(state);
  assert.equal(low.actuators.refillPump, true);

  low.sensors.waterLevel = 90;                       // pásmo hysterézie
  assert.equal(A.updateRefill(low).actuators.refillPump, true);

  low.sensors.waterLevel = 98;
  assert.equal(A.updateRefill(low).actuators.refillPump, false);
});

test('simulácia: vzduchovanie zvyšuje kyslík a pH, bez neho klesajú', () => {
  const base = A.setTargetTemperature(A.createInitialState(), 20);   // ohrievač vypnutý
  const still = A.simulateStep(base, noNoise);
  const aerated = A.simulateStep(A.setAerator(base, true), noNoise);

  assert.ok(still.sensors.oxygen < base.sensors.oxygen);
  assert.ok(still.sensors.ph < base.sensors.ph);
  assert.ok(aerated.sensors.oxygen > base.sensors.oxygen);
  assert.ok(aerated.sensors.ph > base.sensors.ph);
  assert.equal(aerated.simulation.tick, 1);
});

test('simulácia: ohrievač a svetlo zohrievajú vodu, svetlo pridáva kyslík', () => {
  const base = A.setTargetTemperature(A.createInitialState(), 20);   // ohrievač vypnutý
  const plain = A.simulateStep(base, noNoise);
  const lit = A.simulateStep(A.setLight(base, true), noNoise);
  const heated = A.simulateStep(A.setTargetTemperature(base, 30), noNoise);

  assert.ok(lit.sensors.temperature >= plain.sensors.temperature);
  assert.ok(lit.sensors.oxygen > plain.sensors.oxygen);
  assert.ok(heated.sensors.temperature > plain.sensors.temperature);
});

test('kyslík nikdy neprekročí nasýtenie, ktoré klesá s teplotou', () => {
  assert.ok(A.oxygenSaturation(30) < A.oxygenSaturation(20));

  let state = A.setLight(A.setAerator(A.createInitialState(), true), true);
  for (let i = 0; i < 300; i++) {
    state = A.simulateStep(state, noNoise);
  }
  assert.ok(state.sensors.oxygen <= A.oxygenSaturation(state.sensors.temperature));
});

test('voda sa odparuje a automatika ju dopĺňa', () => {
  let state = A.createInitialState();
  state.sensors.waterLevel = 86;
  state = A.simulateStep(state, noNoise);
  assert.ok(state.sensors.waterLevel < 86);

  for (let i = 0; i < 200; i++) {
    state = A.simulateStep(state, noNoise);
    assert.ok(state.sensors.waterLevel > 83, 'hladina nesmie výrazne klesnúť pod hranicu dopĺňania');
    assert.ok(state.sensors.waterLevel <= 100);
  }
});

test('kŕmenie zvýši počítadlo a zníži kyslík aj pH', () => {
  const base = A.createInitialState();
  const fed = A.feed(A.feed(base));

  assert.equal(fed.stats.feedings, 2);
  assert.ok(fed.sensors.oxygen < base.sensors.oxygen);
  assert.ok(fed.sensors.ph < base.sensors.ph);
  assert.equal(base.stats.feedings, 0, 'funkcia nesmie meniť vstupný stav');
});

test('simulácia drží hodnoty vo fyzikálnych hraniciach a dá sa pozastaviť', () => {
  let state = A.setLight(A.setAerator(A.createInitialState(), true), true);
  for (let i = 0; i < 1000; i++) {
    state = A.simulateStep(state, () => 1);          // maximálny šum nahor
  }
  for (const [name, limits] of Object.entries(A.SENSOR_LIMITS)) {
    assert.ok(state.sensors[name] >= limits.min && state.sensors[name] <= limits.max, name);
  }

  let starving = A.createInitialState();
  for (let i = 0; i < 1000; i++) starving = A.simulateStep(A.feed(starving), () => 0);
  assert.ok(starving.sensors.oxygen >= 0);
  assert.ok(starving.sensors.ph >= 0);

  const paused = A.setSimulationRunning(state, false);
  assert.deepEqual(A.simulateStep(paused, noNoise), paused);
});
