/* =========================================================
   greenhouse.js – LOGIKA skleníka (bez DOM)
   ---------------------------------------------------------
   Tento súbor nepracuje s HTML. Obsahuje iba dáta a čisté
   funkcie, takže ho vie:
     - použiť prehliadač (app.js) cez globálny objekt Greenhouse,
     - otestovať Node.js (node:test) cez require().
   Funkcie stav NEMENIA, ale vracajú NOVÝ objekt stavu
   (ľahšie sa testujú a nevznikajú skryté vedľajšie efekty).
   ========================================================= */
(function (root) {
  'use strict';

  /* ---------- Konštanty ---------- */

  /** Povolený rozsah cieľovej teploty (°C). */
  const TARGET_LIMITS = Object.freeze({ min: 15, max: 35, step: 0.5 });

  /** Hysterézia ohrevu: ohrev sa zapne až pod (cieľ − HYSTERESIS). */
  const HEATER_HYSTERESIS = 0.5;

  /** Optimálne rozsahy pre upozornenia na dashboarde. */
  const OPTIMAL = Object.freeze({
    airHumidity: Object.freeze({ min: 50, max: 80 }),
    soilMoisture: Object.freeze({ min: 40, max: 70 })
  });

  /* ---------- Pomocné funkcie ---------- */

  /** Obmedzí číslo do intervalu <min, max>. */
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** Zaokrúhli číslo na daný počet desatinných miest. */
  function round(value, decimals) {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  /* ---------- Stav ---------- */

  /**
   * Vytvorí počiatočný stav skleníka.
   * Rovnakú štruktúru bude neskôr posielať ESP8266 na /api/state.
   */
  function createInitialState() {
    return {
      device: 'esp8266-greenhouse',
      sensors: {
        temperature: 22.0,   // °C
        airHumidity: 65.0,   // %
        soilMoisture: 55.0   // %
      },
      actuators: {
        pump: false,
        fan: false,
        heater: false
      },
      settings: {
        targetTemperature: 24.0
      },
      simulation: {
        running: true,
        tick: 0
      }
    };
  }

  /** Hlboká kópia stavu (stav obsahuje iba jednoduché dáta). */
  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  /**
   * Ohrev riadi automatika: zapne sa, keď je teplota pod cieľom
   * (mínus hysterézia), a vypne sa, keď cieľ dosiahne.
   */
  function updateHeater(state) {
    const next = cloneState(state);
    const { temperature } = next.sensors;
    const target = next.settings.targetTemperature;

    if (temperature < target - HEATER_HYSTERESIS) {
      next.actuators.heater = true;
    } else if (temperature >= target) {
      next.actuators.heater = false;
    }
    // medzi tým si ohrev ponechá predchádzajúci stav (hysterézia)
    return next;
  }

  /* ---------- Simulácia senzorov ---------- */

  /**
   * Fyzikálne hranice senzorov (simulácia ich nikdy neprekročí).
   * Zodpovedajú rozsahu bežného senzora DHT22 / kapacitného senzora pôdy.
   */
  const SENSOR_LIMITS = Object.freeze({
    temperature: Object.freeze({ min: -10, max: 50 }),
    airHumidity: Object.freeze({ min: 0, max: 100 }),
    soilMoisture: Object.freeze({ min: 0, max: 100 })
  });

  /** Vonkajšie podmienky, ku ktorým sa skleník pomaly vracia. */
  const AMBIENT = Object.freeze({ temperature: 18, airHumidity: 60 });

  /**
   * Zmeny za jeden krok simulácie (1 krok = 1 sekunda).
   * Vďaka nim každý ovládací prvok viditeľne ovplyvňuje senzory.
   */
  const EFFECTS = Object.freeze({
    heaterHeat: 0.6,         // °C, ohrev zvyšuje teplotu
    fanCool: 0.3,            // °C, ventilátor ochladzuje
    fanDry: 0.8,             // %, ventilátor vysušuje vzduch
    pumpWater: 1.5,          // %, čerpadlo zavlažuje pôdu
    pumpEvaporation: 0.3,    // %, mokrá pôda zvlhčuje vzduch
    soilDrying: 0.12,        // %, pôda postupne vysychá
    ambientPull: 0.03,       // podiel návratu k vonkajším podmienkam
    noise: 0.15              // náhodný šum merania
  });

  /**
   * Vypočíta ďalší krok simulácie.
   * @param {object} state  aktuálny stav
   * @param {function} random  generátor čísel 0–1 (v testoch ho
   *        nahradíme pevnou hodnotou, aby bol výsledok predvídateľný)
   * @returns {object} nový stav
   */
  function simulateStep(state, random) {
    const rnd = typeof random === 'function' ? random : Math.random;
    if (!state.simulation.running) {
      return cloneState(state);
    }

    const next = cloneState(state);
    const s = next.sensors;
    const a = next.actuators;
    const noise = () => (rnd() * 2 - 1) * EFFECTS.noise;   // −noise … +noise

    // Teplota: návrat k okoliu + ohrev − ventilátor
    let temperature = s.temperature + (AMBIENT.temperature - s.temperature) * EFFECTS.ambientPull;
    if (a.heater) temperature += EFFECTS.heaterHeat;
    if (a.fan) temperature -= EFFECTS.fanCool;
    temperature += noise();

    // Vlhkosť vzduchu: návrat k okoliu − ventilátor + odparovanie pri zavlažovaní
    let airHumidity = s.airHumidity + (AMBIENT.airHumidity - s.airHumidity) * EFFECTS.ambientPull;
    if (a.fan) airHumidity -= EFFECTS.fanDry;
    if (a.pump) airHumidity += EFFECTS.pumpEvaporation;
    airHumidity += noise();

    // Vlhkosť pôdy: vysychá (rýchlejšie v teple), čerpadlo zavlažuje
    const warmFactor = s.temperature > 25 ? 1.5 : 1;
    let soilMoisture = s.soilMoisture - EFFECTS.soilDrying * warmFactor;
    if (a.pump) soilMoisture += EFFECTS.pumpWater;
    soilMoisture += noise() / 2;

    s.temperature = round(clamp(temperature, SENSOR_LIMITS.temperature.min, SENSOR_LIMITS.temperature.max), 1);
    s.airHumidity = round(clamp(airHumidity, SENSOR_LIMITS.airHumidity.min, SENSOR_LIMITS.airHumidity.max), 1);
    s.soilMoisture = round(clamp(soilMoisture, SENSOR_LIMITS.soilMoisture.min, SENSOR_LIMITS.soilMoisture.max), 1);
    next.simulation.tick += 1;

    // Po zmene teploty automatika rozhodne o ohreve
    return updateHeater(next);
  }

  /* ---------- Kontrola vstupov ---------- */

  /**
   * Overí a normalizuje cieľovú teplotu zadanú používateľom.
   * Prijme číslo alebo text (aj s desatinnou čiarkou, napr. "22,5").
   * Hodnotu zaokrúhli na krok posuvníka (0,5 °C).
   * @returns {{valid: true, value: number} | {valid: false, error: string}}
   */
  function validateTargetTemperature(input) {
    const { min, max, step } = TARGET_LIMITS;
    let number;

    if (typeof input === 'number') {
      number = input;
    } else if (typeof input === 'string') {
      const text = input.trim().replace(',', '.');
      if (text === '') {
        return { valid: false, error: 'Zadajte cieľovú teplotu.' };
      }
      // Povolené je iba celé alebo desatinné číslo (žiadne "24abc", "1e3", "0x10")
      if (!/^[+-]?\d+(\.\d+)?$/.test(text)) {
        return { valid: false, error: 'Cieľová teplota musí byť číslo.' };
      }
      number = Number(text);
    } else {
      return { valid: false, error: 'Cieľová teplota musí byť číslo.' };
    }

    if (!Number.isFinite(number)) {
      return { valid: false, error: 'Cieľová teplota musí byť konečné číslo.' };
    }
    if (number < min || number > max) {
      return { valid: false, error: `Cieľová teplota musí byť v rozsahu ${min}–${max} °C.` };
    }
    return { valid: true, value: Math.round(number / step) * step };
  }

  /** Overí, že prepínač dostal skutočnú hodnotu true/false. */
  function assertBoolean(value, name) {
    if (typeof value !== 'boolean') {
      throw new TypeError(`${name}: očakávaná hodnota true/false, prišlo ${JSON.stringify(value)}.`);
    }
  }

  /* ---------- Akcie používateľa ---------- */
  /* Pri neplatnom vstupe vyhodia chybu a stav sa nezmení. */

  /** Zapne/vypne čerpadlo. */
  function setPump(state, on) {
    assertBoolean(on, 'Čerpadlo');
    const next = cloneState(state);
    next.actuators.pump = on;
    return next;
  }

  /** Zapne/vypne ventilátor. */
  function setFan(state, on) {
    assertBoolean(on, 'Ventilátor');
    const next = cloneState(state);
    next.actuators.fan = on;
    return next;
  }

  /** Nastaví cieľovú teplotu (po kontrole rozsahu). */
  function setTargetTemperature(state, value) {
    const result = validateTargetTemperature(value);
    if (!result.valid) {
      throw new RangeError(result.error);
    }
    const next = cloneState(state);
    next.settings.targetTemperature = result.value;
    return updateHeater(next);
  }

  /** Spustí/pozastaví simuláciu. */
  function setSimulationRunning(state, running) {
    assertBoolean(running, 'Simulácia');
    const next = cloneState(state);
    next.simulation.running = running;
    return next;
  }

  /* ---------- Výstup ---------- */

  /** Vráti stav ako formátovaný JSON reťazec. */
  function toJSON(state) {
    return JSON.stringify(state, null, 2);
  }

  /**
   * Vyhodnotí, či je hodnota senzora v optimálnom rozsahu.
   * Vráti 'low', 'ok' alebo 'high'.
   */
  function evaluateLevel(value, range) {
    if (value < range.min) return 'low';
    if (value > range.max) return 'high';
    return 'ok';
  }

  /* ---------- Export (prehliadač aj Node.js) ---------- */
  const api = {
    TARGET_LIMITS,
    HEATER_HYSTERESIS,
    OPTIMAL,
    SENSOR_LIMITS,
    AMBIENT,
    EFFECTS,
    simulateStep,
    validateTargetTemperature,
    clamp,
    round,
    createInitialState,
    cloneState,
    updateHeater,
    setPump,
    setFan,
    setTargetTemperature,
    setSimulationRunning,
    toJSON,
    evaluateLevel
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;          // Node.js (testy)
  } else {
    root.Greenhouse = api;         // prehliadač
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
