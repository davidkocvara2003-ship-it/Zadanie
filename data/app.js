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
    targetError: $('target-error'),
    simToggle: $('sim-toggle'),
    simReset: $('sim-reset'),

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

    // Tlačidlo a odznak simulácie
    el.simToggle.textContent = simulation.running ? 'Pozastaviť' : 'Spustiť';
    el.badge.textContent = simulation.running ? 'Simulácia beží' : 'Pozastavené';
    el.badge.classList.toggle('badge--paused', !simulation.running);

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

  /* ---------- Ovládacie prvky ---------- */

  /**
   * Spoločný postup pre každú akciu používateľa:
   * logika vráti nový stav → uložíme ho → prekreslíme stránku.
   * Ak logika odmietne neplatný vstup (vyhodí chybu), stav ostane
   * nezmenený a stránka sa vráti do posledného platného stavu.
   */
  function dispatch(action) {
    try {
      state = action(state);
    } catch (error) {
      console.warn('Neplatný vstup odmietnutý:', error.message);
    }
    render();
  }

  el.pumpToggle.addEventListener('change', () => {
    dispatch((s) => G.setPump(s, el.pumpToggle.checked));
  });

  el.fanToggle.addEventListener('change', () => {
    dispatch((s) => G.setFan(s, el.fanToggle.checked));
  });

  // Posuvník mení cieľovú teplotu priebežne počas ťahania
  el.targetSlider.addEventListener('input', () => {
    showTargetError('');
    dispatch((s) => G.setTargetTemperature(s, el.targetSlider.value));
  });

  /** Zobrazí alebo skryje chybovú hlášku pri cieľovej teplote. */
  function showTargetError(message) {
    el.targetError.textContent = message || '';
    el.targetError.hidden = !message;
    el.targetInput.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  // Počas písania iba upozorníme na chybu, hodnotu ešte nemeníme
  el.targetInput.addEventListener('input', () => {
    const result = G.validateTargetTemperature(el.targetInput.value);
    showTargetError(result.valid ? '' : result.error);
  });

  // Po opustení poľa alebo Enteri: platnú hodnotu použijeme,
  // neplatnú odmietneme a vrátime pôvodnú hodnotu
  el.targetInput.addEventListener('change', () => {
    const result = G.validateTargetTemperature(el.targetInput.value);
    if (result.valid) {
      showTargetError('');
      dispatch((s) => G.setTargetTemperature(s, result.value));
    } else {
      const current = state.settings.targetTemperature;
      showTargetError(result.error + ' Ponechaná pôvodná hodnota ' + current + ' °C.');
      el.targetInput.value = current;
    }
  });

  el.targetInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') el.targetInput.blur();   // blur vyvolá 'change'
  });

  el.simToggle.addEventListener('click', () => {
    dispatch((s) => G.setSimulationRunning(s, !s.simulation.running));
  });

  el.simReset.addEventListener('click', () => {
    dispatch(() => G.updateHeater(G.createInitialState()));
  });

  /* ---------- Štart ---------- */
  render();
  setInterval(tick, SIMULATION_INTERVAL_MS);
})();
