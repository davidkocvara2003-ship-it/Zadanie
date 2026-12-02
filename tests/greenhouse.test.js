/* =========================================================
   Testy logiky skleníka (node:test, bez dosky a bez prehliadača)
   Spustenie:  make test   alebo   node --test "tests/*.test.js"
   ========================================================= */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../data/greenhouse.js');

/** Generátor „náhody“, ktorý vždy vráti 0.5 → šum = 0 (deterministický test). */
const noNoise = () => 0.5;

test('počiatočný stav má všetky senzory a zariadenia a je platný JSON', () => {
  const state = G.createInitialState();
  const parsed = JSON.parse(G.toJSON(state));

  assert.deepEqual(Object.keys(parsed.sensors).sort(), ['airHumidity', 'soilMoisture', 'temperature']);
  assert.equal(parsed.actuators.pump, false);
  assert.equal(parsed.actuators.fan, false);
  assert.equal(parsed.settings.targetTemperature, 24);
});

test('čerpadlo a ventilátor sa zapínajú nezávisle a pôvodný stav sa nemení', () => {
  const original = G.createInitialState();
  const withPump = G.setPump(original, true);
  const withBoth = G.setFan(withPump, true);
  const fanOnly = G.setPump(withBoth, false);

  assert.equal(withPump.actuators.pump, true);
  assert.equal(withPump.actuators.fan, false);
  assert.equal(fanOnly.actuators.pump, false);
  assert.equal(fanOnly.actuators.fan, true);
  assert.equal(original.actuators.pump, false, 'funkcia nesmie meniť vstupný stav');
});

test('platná cieľová teplota sa nastaví a zaokrúhli na krok 0,5 °C', () => {
  const state = G.setTargetTemperature(G.createInitialState(), '22,3');
  assert.equal(state.settings.targetTemperature, 22.5);

  assert.deepEqual(G.validateTargetTemperature(15), { valid: true, value: 15 });
  assert.deepEqual(G.validateTargetTemperature('35'), { valid: true, value: 35 });
});

test('neplatná cieľová teplota je odmietnutá a stav sa nezmení', () => {
  const state = G.createInitialState();
  const invalidInputs = ['', '   ', 'abc', '24abc', '1e3', 14.5, 35.5, 100, NaN, Infinity, null, undefined, {}];

  for (const input of invalidInputs) {
    const result = G.validateTargetTemperature(input);
    assert.equal(result.valid, false, `vstup ${String(input)} mal byť neplatný`);
    assert.equal(typeof result.error, 'string');
    assert.throws(() => G.setTargetTemperature(state, input), RangeError);
  }
  assert.equal(state.settings.targetTemperature, 24);
});

test('prepínače odmietnu iné hodnoty ako true/false', () => {
  const state = G.createInitialState();
  assert.throws(() => G.setPump(state, 'yes'), TypeError);
  assert.throws(() => G.setFan(state, 1), TypeError);
  assert.throws(() => G.setSimulationRunning(state, undefined), TypeError);
});

test('ohrev sa zapne pod cieľom a vypne po jeho dosiahnutí (hysterézia)', () => {
  let state = G.createInitialState();               // 22 °C
  state = G.setTargetTemperature(state, 25);
  assert.equal(state.actuators.heater, true);

  state.sensors.temperature = 24.8;                  // medzi (cieľ − 0,5) a cieľom
  assert.equal(G.updateHeater(state).actuators.heater, true, 'v pásme hysterézie ostáva zapnutý');

  state.sensors.temperature = 25;
  assert.equal(G.updateHeater(state).actuators.heater, false);
});

test('simulácia: čerpadlo zvyšuje vlhkosť pôdy, bez neho pôda vysychá', () => {
  const base = G.createInitialState();
  const dry = G.simulateStep(base, noNoise);
  const watered = G.simulateStep(G.setPump(base, true), noNoise);

  assert.ok(dry.sensors.soilMoisture < base.sensors.soilMoisture);
  assert.ok(watered.sensors.soilMoisture > base.sensors.soilMoisture);
  assert.equal(watered.simulation.tick, 1);
});

test('simulácia: ventilátor ochladzuje a vysušuje vzduch, ohrev zohrieva', () => {
  let state = G.setTargetTemperature(G.createInitialState(), 15); // ohrev vypnutý
  state.sensors.temperature = 22;
  const withFan = G.simulateStep(G.setFan(state, true), noNoise);
  const withoutFan = G.simulateStep(state, noNoise);
  assert.ok(withFan.sensors.temperature < withoutFan.sensors.temperature);
  assert.ok(withFan.sensors.airHumidity < withoutFan.sensors.airHumidity);

  const heated = G.simulateStep(G.setTargetTemperature(state, 30), noNoise);
  assert.ok(heated.sensors.temperature > withoutFan.sensors.temperature);
});

test('simulácia drží hodnoty vo fyzikálnych hraniciach a dá sa pozastaviť', () => {
  let state = G.setPump(G.createInitialState(), true);
  for (let i = 0; i < 500; i++) {
    state = G.simulateStep(state, () => 1);          // maximálny šum nahor
  }
  assert.ok(state.sensors.soilMoisture <= 100);
  assert.ok(state.sensors.airHumidity <= 100);

  const paused = G.setSimulationRunning(state, false);
  assert.deepEqual(G.simulateStep(paused, noNoise), paused);
});
