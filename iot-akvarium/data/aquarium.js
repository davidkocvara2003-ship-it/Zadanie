/* =========================================================
   aquarium.js – LOGIKA akvária (bez DOM)
   ---------------------------------------------------------
   Tento súbor nepracuje s HTML. Obsahuje iba dáta a čisté
   funkcie, takže ho vie:
     - použiť prehliadač (app.js) cez globálny objekt Aquarium,
     - otestovať Node.js (node:test) cez require().
   Funkcie stav NEMENIA, ale vracajú NOVÝ objekt stavu
   (ľahšie sa testujú a nevznikajú skryté vedľajšie efekty).
   ========================================================= */
(function (root) {
  'use strict';

  /* ---------- Konštanty ---------- */

  /** Povolený rozsah cieľovej teploty vody (°C) – tropické akvárium. */
  const TARGET_LIMITS = Object.freeze({ min: 20, max: 30, step: 0.5 });

  /** Hysterézia ohrevu: ohrievač sa zapne až pod (cieľ − HYSTERESIS). */
  const HEATER_HYSTERESIS = 0.5;

  /** Pod touto hladinou (%) sa automaticky zapne dopĺňanie vody. */
  const REFILL_START_LEVEL = 85;

  /** Dopĺňanie sa vypne, keď hladina dosiahne túto hodnotu (%). */
  const REFILL_STOP_LEVEL = 98;

  /** Optimálne rozsahy pre upozornenia na dashboarde. */
  const OPTIMAL = Object.freeze({
    ph: Object.freeze({ min: 6.5, max: 7.5 }),
    oxygen: Object.freeze({ min: 6, max: 9 }),          // mg/l
    waterLevel: Object.freeze({ min: 85, max: 100 })    // %
  });

  /**
   * Fyzikálne hranice senzorov (simulácia ich nikdy neprekročí).
   * Zodpovedajú rozsahu senzorov DS18B20, pH sondy, DO sondy a
   * ultrazvukového snímača hladiny.
   */
  const SENSOR_LIMITS = Object.freeze({
    temperature: Object.freeze({ min: 0, max: 40 }),
    ph: Object.freeze({ min: 0, max: 14 }),
    oxygen: Object.freeze({ min: 0, max: 15 }),
    waterLevel: Object.freeze({ min: 0, max: 100 })
  });

  /**
   * Hranice, medzi ktorými sa pH prirodzene ustáli: bez vzduchovania
   * klesá najviac k PH_BALANCE.min, s ním stúpa najviac k PH_BALANCE.max.
   */
  const PH_BALANCE = Object.freeze({ min: 5.5, max: 7.8 });

  /** Teplota v miestnosti, ku ktorej sa voda bez ohrevu pomaly vracia. */
  const AMBIENT = Object.freeze({ temperature: 21 });

  /**
   * Zmeny za jeden krok simulácie (1 krok = 1 sekunda; zrýchlený čas).
   * Vďaka nim každý ovládací prvok viditeľne ovplyvňuje senzory.
   */
  const EFFECTS = Object.freeze({
    heaterHeat: 0.25,        // °C, ohrievač zohrieva vodu
    lightHeat: 0.03,         // °C, osvetlenie mierne zohrieva vodu
    ambientPull: 0.02,       // podiel návratu teploty k miestnosti

    fishRespiration: 0.04,   // mg/l O2, ryby spotrebúvajú kyslík
    aeratorOxygen: 0.15,     // mg/l O2, vzduchovanie pridáva kyslík
    lightOxygen: 0.05,       // mg/l O2, rastliny pri svetle fotosyntetizujú

    fishAcid: 0.01,          // pH, CO2 od rýb okysľuje vodu
    aeratorPh: 0.02,         // pH, vzduchovanie vytesní CO2 → pH stúpa
    lightPh: 0.01,           // pH, rastliny pri svetle spotrebúvajú CO2

    evaporation: 0.08,       // %, voda sa odparuje (v teple rýchlejšie)
    refillWater: 0.8,        // %, dopĺňacie čerpadlo pridáva vodu

    feedOxygen: 0.6,         // mg/l O2, rozklad krmiva spotrebuje kyslík
    feedPh: 0.05,            // pH, krmivo vodu mierne okyslí

    noise: 0.05              // náhodný šum merania (pH a O2 polovičný)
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

  /** Obmedzí hodnotu senzora do jeho fyzikálnych hraníc. */
  function limitSensor(name, value) {
    return clamp(value, SENSOR_LIMITS[name].min, SENSOR_LIMITS[name].max);
  }

  /**
   * Maximálne množstvo kyslíka, ktoré sa vo vode rozpustí (mg/l).
   * Teplejšia voda udrží menej kyslíka (približne 10 mg/l pri 15 °C,
   * 8,3 mg/l pri 25 °C).
   */
  function oxygenSaturation(temperature) {
    return round(clamp(14.6 - 0.39 * temperature + 0.0055 * temperature * temperature, 5, 15), 2);
  }

  /* ---------- Stav ---------- */

  /**
   * Vytvorí počiatočný stav akvária.
   * Rovnakú štruktúru bude neskôr posielať ESP8266 na /api/state.
   */
  function createInitialState() {
    return {
      device: 'esp8266-aquarium',
      sensors: {
        temperature: 23.0,   // °C, teplota vody
        ph: 7.0,             // pH
        oxygen: 7.5,         // mg/l, rozpustený kyslík
        waterLevel: 95.0     // %, hladina vody
      },
      actuators: {
        aerator: false,      // vzduchovanie (manuálne)
        light: false,        // osvetlenie (manuálne)
        heater: false,       // ohrievač (automatika)
        refillPump: false    // dopĺňanie vody (automatika)
      },
      settings: {
        targetTemperature: 25.0
      },
      stats: {
        feedings: 0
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

  /* ---------- Automatika ---------- */

  /**
   * Ohrievač: zapne sa, keď je voda pod cieľom (mínus hysterézia),
   * a vypne sa, keď cieľ dosiahne.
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
    // medzi tým si ohrievač ponechá predchádzajúci stav (hysterézia)
    return next;
  }

  /**
   * Dopĺňanie vody: zapne sa pod REFILL_START_LEVEL a vypne sa
   * po dosiahnutí REFILL_STOP_LEVEL (ochrana pred pretečením).
   */
  function updateRefill(state) {
    const next = cloneState(state);
    const level = next.sensors.waterLevel;

    if (level < REFILL_START_LEVEL) {
      next.actuators.refillPump = true;
    } else if (level >= REFILL_STOP_LEVEL) {
      next.actuators.refillPump = false;
    }
    return next;
  }

  /** Spustí všetku automatiku naraz. */
  function applyAutomation(state) {
    return updateRefill(updateHeater(state));
  }

  /* ---------- Simulácia senzorov ---------- */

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

    // Teplota: návrat k miestnosti + ohrievač + teplo zo svetla
    let temperature = s.temperature + (AMBIENT.temperature - s.temperature) * EFFECTS.ambientPull;
    if (a.heater) temperature += EFFECTS.heaterHeat;
    if (a.light) temperature += EFFECTS.lightHeat;
    temperature += noise();

    // Kyslík: ryby dýchajú, vzduchovanie a rastliny (pri svetle) pridávajú;
    // nikdy nepresiahne nasýtenie pri danej teplote
    let oxygen = s.oxygen - EFFECTS.fishRespiration;
    if (a.aerator) oxygen += EFFECTS.aeratorOxygen;
    if (a.light) oxygen += EFFECTS.lightOxygen;
    oxygen = Math.min(oxygen, oxygenSaturation(temperature));
    oxygen += noise() / 2;

    // pH: CO2 od rýb okysľuje, vzduchovanie a rastliny CO2 odoberajú.
    // Účinok slabne pri krajných hodnotách, takže pH sa ustáli medzi
    // PH_BALANCE.min a PH_BALANCE.max (voda nemá nekonečne veľa CO2).
    let phGain = 0;
    if (a.aerator) phGain += EFFECTS.aeratorPh;
    if (a.light) phGain += EFFECTS.lightPh;
    let ph = s.ph
      - EFFECTS.fishAcid * clamp(s.ph - PH_BALANCE.min, 0, 1)
      + phGain * clamp(PH_BALANCE.max - s.ph, 0, 1);
    ph += noise() / 5;

    // Hladina: odparovanie (v teple rýchlejšie) + dopĺňanie
    const warmFactor = s.temperature > 26 ? 1.5 : 1;
    let waterLevel = s.waterLevel - EFFECTS.evaporation * warmFactor;
    if (a.refillPump) waterLevel += EFFECTS.refillWater;

    s.temperature = round(limitSensor('temperature', temperature), 1);
    s.oxygen = round(limitSensor('oxygen', oxygen), 2);
    s.ph = round(limitSensor('ph', ph), 3);
    s.waterLevel = round(limitSensor('waterLevel', waterLevel), 1);
    next.simulation.tick += 1;

    // Po zmene senzorov rozhodne automatika o ohreve a dopĺňaní
    return applyAutomation(next);
  }

  /* ---------- Kontrola vstupov ---------- */

  /**
   * Overí a normalizuje cieľovú teplotu zadanú používateľom.
   * Prijme číslo alebo text (aj s desatinnou čiarkou, napr. "25,5").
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
        return { valid: false, error: 'Zadajte cieľovú teplotu vody.' };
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

  /** Zapne/vypne vzduchovanie. */
  function setAerator(state, on) {
    assertBoolean(on, 'Vzduchovanie');
    const next = cloneState(state);
    next.actuators.aerator = on;
    return next;
  }

  /** Zapne/vypne osvetlenie. */
  function setLight(state, on) {
    assertBoolean(on, 'Osvetlenie');
    const next = cloneState(state);
    next.actuators.light = on;
    return next;
  }

  /** Nastaví cieľovú teplotu vody (po kontrole rozsahu). */
  function setTargetTemperature(state, value) {
    const result = validateTargetTemperature(value);
    if (!result.valid) {
      throw new RangeError(result.error);
    }
    const next = cloneState(state);
    next.settings.targetTemperature = result.value;
    return updateHeater(next);
  }

  /**
   * Nakŕmi ryby: zvýši počítadlo kŕmení. Rozklad krmiva
   * jednorazovo zníži kyslík a mierne okyslí vodu.
   */
  function feed(state) {
    const next = cloneState(state);
    next.stats.feedings += 1;
    next.sensors.oxygen = round(limitSensor('oxygen', next.sensors.oxygen - EFFECTS.feedOxygen), 2);
    next.sensors.ph = round(limitSensor('ph', next.sensors.ph - EFFECTS.feedPh), 3);
    return next;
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
    REFILL_START_LEVEL,
    REFILL_STOP_LEVEL,
    OPTIMAL,
    SENSOR_LIMITS,
    PH_BALANCE,
    AMBIENT,
    EFFECTS,
    clamp,
    round,
    oxygenSaturation,
    createInitialState,
    cloneState,
    updateHeater,
    updateRefill,
    applyAutomation,
    simulateStep,
    validateTargetTemperature,
    setAerator,
    setLight,
    setTargetTemperature,
    feed,
    setSimulationRunning,
    toJSON,
    evaluateLevel
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;          // Node.js (testy)
  } else {
    root.Aquarium = api;           // prehliadač
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
