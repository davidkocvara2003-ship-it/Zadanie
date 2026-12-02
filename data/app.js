/* =========================================================
   app.js – PREPOJENIE logiky s HTML (DOM)
   ---------------------------------------------------------
   Všetka logika je v greenhouse.js. Tento súbor iba:
     1. drží aktuálny stav,
     2. vykresľuje stav do stránky (render),
     3. (neskôr) reaguje na ovládacie prvky a spúšťa simuláciu.
   ========================================================= */
(function () {
  'use strict';

  const G = window.Greenhouse;

  /* ---------- Odkazy na prvky stránky ---------- */
  const $ = (id) => document.getElementById(id);

  const el = {
    lastUpdate: $('last-update'),
    badge: $('connection-badge'),

    temperatureValue: $('temperature-value'),
    temperatureMeter: $('temperature-meter'),
    temperatureHint: $('temperature-hint'),
    airHumidityValue: $('air-humidity-value'),
    airHumidityMeter: $('air-humidity-meter'),
    airHumidityHint: $('air-humidity-hint'),
    soilMoistureValue: $('soil-moisture-value'),
    soilMoistureMeter: $('soil-moisture-meter'),
    soilMoistureHint: $('soil-moisture-hint'),

    pumpToggle: $('pump-toggle'),
    fanToggle: $('fan-toggle'),
    targetSlider: $('target-slider'),
    targetInput: $('target-input'),

    pumpStatus: $('pump-status'),
    fanStatus: $('fan-status'),
    heaterStatus: $('heater-status'),
    simStatus: $('sim-status'),

    json: $('state-json')
  };

  /* ---------- Aktuálny stav ---------- */
  let state = G.updateHeater(G.createInitialState());

  /* ---------- Vykresľovanie ---------- */

  /** Nastaví text a farbu „pilulky“ stavu zariadenia. */
  function renderPill(pill, on, onText, offText) {
    pill.textContent = on ? onText : offText;
    pill.classList.toggle('pill--on', on);
  }

  /** Vykreslí jeden senzor: hodnotu, ukazovateľ a upozornenie. */
  function renderSensor(valueEl, meterEl, hintEl, value, range, label) {
    valueEl.textContent = value.toFixed(1);
    meterEl.style.width = G.clamp(value, 0, 100) + '%';

    const level = G.evaluateLevel(value, range);
    const card = valueEl.closest('.sensor');
    card.classList.toggle('sensor--warning', level !== 'ok');

    const messages = { low: 'Príliš nízka! ', ok: '', high: 'Príliš vysoká! ' };
    hintEl.textContent = messages[level] + label;
  }

  /** Prekreslí celú stránku podľa aktuálneho stavu. */
  function render() {
    const { sensors, actuators, settings, simulation } = state;

    // Teplota – ukazovateľ v rozsahu 0–40 °C prepočítaný na %
    el.temperatureValue.textContent = sensors.temperature.toFixed(1);
    el.temperatureMeter.style.width = G.clamp((sensors.temperature / 40) * 100, 0, 100) + '%';
    el.temperatureHint.textContent = 'Cieľ: ' + settings.targetTemperature.toFixed(1) + ' °C';

    renderSensor(el.airHumidityValue, el.airHumidityMeter, el.airHumidityHint,
      sensors.airHumidity, G.OPTIMAL.airHumidity, 'Optimum: 50–80 %');
    renderSensor(el.soilMoistureValue, el.soilMoistureMeter, el.soilMoistureHint,
      sensors.soilMoisture, G.OPTIMAL.soilMoisture, 'Optimum: 40–70 %');

    // Ovládacie prvky zosúladíme so stavom
    el.pumpToggle.checked = actuators.pump;
    el.fanToggle.checked = actuators.fan;
    el.targetSlider.value = settings.targetTemperature;
    if (document.activeElement !== el.targetInput) {
      el.targetInput.value = settings.targetTemperature;
    }

    // Stav zariadení
    renderPill(el.pumpStatus, actuators.pump, 'ZAP', 'VYP');
    renderPill(el.fanStatus, actuators.fan, 'ZAP', 'VYP');
    renderPill(el.heaterStatus, actuators.heater, 'ZAP', 'VYP');
    renderPill(el.simStatus, simulation.running, 'BEŽÍ', 'STOJÍ');

    // JSON a čas aktualizácie
    el.json.textContent = G.toJSON(state);
    el.lastUpdate.textContent = new Date().toLocaleTimeString('sk-SK');
  }

  /* ---------- Simulácia ---------- */

  /** Interval simulácie v ms (1 krok = 1 sekunda). */
  const SIMULATION_INTERVAL_MS = 1000;

  /** Jeden „tik“: logika vypočíta nový stav, DOM sa prekreslí. */
  function tick() {
    if (!state.simulation.running) return;
    state = G.simulateStep(state);
    render();
  }

  /* ---------- Štart ---------- */
  render();
  setInterval(tick, SIMULATION_INTERVAL_MS);
})();
