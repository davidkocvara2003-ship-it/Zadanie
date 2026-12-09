/* =========================================================
   app.js – PREPOJENIE logiky s HTML (DOM)
   ---------------------------------------------------------
   Všetka logika je v aquarium.js. Tento súbor iba:
     1. drží aktuálny stav,
     2. vykresľuje stav do stránky (render),
     3. reaguje na ovládacie prvky a spúšťa simuláciu.
   ========================================================= */
(function () {
  'use strict';

  const A = window.Aquarium;

  /* ---------- Odkazy na prvky stránky ---------- */
  const $ = (id) => document.getElementById(id);

  const el = {
    lastUpdate: $('last-update'),
    badge: $('connection-badge'),

    temperatureValue: $('temperature-value'),
    temperatureMeter: $('temperature-meter'),
    temperatureHint: $('temperature-hint'),
    phValue: $('ph-value'),
    phMeter: $('ph-meter'),
    phHint: $('ph-hint'),
    oxygenValue: $('oxygen-value'),
    oxygenMeter: $('oxygen-meter'),
    oxygenHint: $('oxygen-hint'),
    waterLevelValue: $('water-level-value'),
    waterLevelMeter: $('water-level-meter'),
    waterLevelHint: $('water-level-hint'),

    aeratorToggle: $('aerator-toggle'),
    lightToggle: $('light-toggle'),
    targetSlider: $('target-slider'),
    targetInput: $('target-input'),
    targetError: $('target-error'),
    feedButton: $('feed-button'),
    feedCount: $('feed-count'),
    simToggle: $('sim-toggle'),
    simReset: $('sim-reset'),

    aeratorStatus: $('aerator-status'),
    lightStatus: $('light-status'),
    heaterStatus: $('heater-status'),
    refillStatus: $('refill-status'),
    simStatus: $('sim-status'),

    json: $('state-json')
  };

  /* ---------- Aktuálny stav ---------- */
  let state = A.applyAutomation(A.createInitialState());

  /* ---------- Vykresľovanie ---------- */

  /** Nastaví text a farbu „pilulky“ stavu zariadenia. */
  function renderPill(pill, on, onText, offText) {
    pill.textContent = on ? onText : offText;
    pill.classList.toggle('pill--on', on);
  }

  /**
   * Vykreslí jeden senzor: hodnotu, ukazovateľ a upozornenie.
   * @param {object} opts  prvky, hodnota, optimum, rozsah ukazovateľa a popis
   */
  function renderSensor({ valueEl, meterEl, hintEl, value, decimals, range, scaleMax, label }) {
    valueEl.textContent = value.toFixed(decimals).replace('.', ',');
    meterEl.style.width = A.clamp((value / scaleMax) * 100, 0, 100) + '%';

    const level = A.evaluateLevel(value, range);
    const card = valueEl.closest('.sensor');
    card.classList.toggle('sensor--warning', level !== 'ok');

    const messages = { low: 'Príliš nízke! ', ok: '', high: 'Príliš vysoké! ' };
    hintEl.textContent = messages[level] + label;
  }

  /** Prekreslí celú stránku podľa aktuálneho stavu. */
  function render() {
    const { sensors, actuators, settings, stats, simulation } = state;

    // Teplota – ukazovateľ v rozsahu 0–40 °C prepočítaný na %
    el.temperatureValue.textContent = sensors.temperature.toFixed(1).replace('.', ',');
    el.temperatureMeter.style.width = A.clamp((sensors.temperature / 40) * 100, 0, 100) + '%';
    el.temperatureHint.textContent = 'Cieľ: ' + settings.targetTemperature.toFixed(1).replace('.', ',') + ' °C';

    renderSensor({
      valueEl: el.phValue, meterEl: el.phMeter, hintEl: el.phHint,
      value: sensors.ph, decimals: 2, range: A.OPTIMAL.ph, scaleMax: 14,
      label: 'Optimum: 6,5–7,5'
    });
    renderSensor({
      valueEl: el.oxygenValue, meterEl: el.oxygenMeter, hintEl: el.oxygenHint,
      value: sensors.oxygen, decimals: 2, range: A.OPTIMAL.oxygen, scaleMax: 12,
      label: 'Optimum: 6–9 mg/l'
    });
    renderSensor({
      valueEl: el.waterLevelValue, meterEl: el.waterLevelMeter, hintEl: el.waterLevelHint,
      value: sensors.waterLevel, decimals: 1, range: A.OPTIMAL.waterLevel, scaleMax: 100,
      label: 'Optimum: 85–100 %'
    });

    // Ovládacie prvky zosúladíme so stavom
    el.aeratorToggle.checked = actuators.aerator;
    el.lightToggle.checked = actuators.light;
    el.targetSlider.value = settings.targetTemperature;
    if (document.activeElement !== el.targetInput) {
      el.targetInput.value = settings.targetTemperature;
    }
    el.feedCount.textContent = stats.feedings;

    // Stav zariadení
    renderPill(el.aeratorStatus, actuators.aerator, 'ZAP', 'VYP');
    renderPill(el.lightStatus, actuators.light, 'ZAP', 'VYP');
    renderPill(el.heaterStatus, actuators.heater, 'ZAP', 'VYP');
    renderPill(el.refillStatus, actuators.refillPump, 'ZAP', 'VYP');
    renderPill(el.simStatus, simulation.running, 'BEŽÍ', 'STOJÍ');

    // Tlačidlo a odznak simulácie
    el.simToggle.textContent = simulation.running ? 'Pozastaviť' : 'Spustiť';
    el.badge.textContent = simulation.running ? 'Simulácia beží' : 'Pozastavené';
    el.badge.classList.toggle('badge--paused', !simulation.running);

    // JSON a čas aktualizácie
    el.json.textContent = A.toJSON(state);
    el.lastUpdate.textContent = new Date().toLocaleTimeString('sk-SK');
  }

  /* ---------- Simulácia ---------- */

  /** Interval simulácie v ms (1 krok = 1 sekunda). */
  const SIMULATION_INTERVAL_MS = 1000;

  /** Jeden „tik“: logika vypočíta nový stav, DOM sa prekreslí. */
  function tick() {
    if (!state.simulation.running) return;
    state = A.simulateStep(state);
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

  el.aeratorToggle.addEventListener('change', () => {
    dispatch((s) => A.setAerator(s, el.aeratorToggle.checked));
  });

  el.lightToggle.addEventListener('change', () => {
    dispatch((s) => A.setLight(s, el.lightToggle.checked));
  });

  // Posuvník mení cieľovú teplotu priebežne počas ťahania
  el.targetSlider.addEventListener('input', () => {
    showTargetError('');
    dispatch((s) => A.setTargetTemperature(s, el.targetSlider.value));
  });

  /** Zobrazí alebo skryje chybovú hlášku pri cieľovej teplote. */
  function showTargetError(message) {
    el.targetError.textContent = message || '';
    el.targetError.hidden = !message;
    el.targetInput.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  // Počas písania iba upozorníme na chybu, hodnotu ešte nemeníme
  el.targetInput.addEventListener('input', () => {
    const result = A.validateTargetTemperature(el.targetInput.value);
    showTargetError(result.valid ? '' : result.error);
  });

  // Po opustení poľa alebo Enteri: platnú hodnotu použijeme,
  // neplatnú odmietneme a vrátime pôvodnú hodnotu
  el.targetInput.addEventListener('change', () => {
    const result = A.validateTargetTemperature(el.targetInput.value);
    if (result.valid) {
      showTargetError('');
      dispatch((s) => A.setTargetTemperature(s, result.value));
    } else {
      const current = state.settings.targetTemperature;
      showTargetError(result.error + ' Ponechaná pôvodná hodnota ' + current + ' °C.');
      el.targetInput.value = current;
    }
  });

  el.targetInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') el.targetInput.blur();   // blur vyvolá 'change'
  });

  el.feedButton.addEventListener('click', () => {
    dispatch((s) => A.feed(s));
  });

  el.simToggle.addEventListener('click', () => {
    dispatch((s) => A.setSimulationRunning(s, !s.simulation.running));
  });

  el.simReset.addEventListener('click', () => {
    showTargetError('');
    dispatch(() => A.applyAutomation(A.createInitialState()));
  });

  /* ---------- Štart ---------- */
  render();
  setInterval(tick, SIMULATION_INTERVAL_MS);
})();
