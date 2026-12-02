# IoT Web Dashboard – Inteligentný skleník 🌱

[![CI](https://github.com/davidkocvara2003-ship-it/Zadanie/actions/workflows/ci.yml/badge.svg)](https://github.com/davidkocvara2003-ship-it/Zadanie/actions/workflows/ci.yml)

**Autor:** Dávid Kočvara
**Typ:** školské zadanie *IoT Web Dashboard*

## Téma a účel

Webový dashboard pre **inteligentný skleník** riadený mikrokontrolérom **ESP8266**.
Dashboard zobrazuje údaje zo senzorov a umožňuje ovládať zariadenia skleníka.

Fyzická doska zatiaľ nie je k dispozícii, preto sú **senzory aj zariadenia simulované softvérovo**
v JavaScripte. Web je však od začiatku pripravený na nahranie do súborového systému **LittleFS**
na ESP8266 (priečinok `data/`), kde ho neskôr bude obsluhovať webový server dosky.

## Funkcie

- **Senzory:** teplota (°C), vlhkosť vzduchu (%), vlhkosť pôdy (%), s ukazovateľom
  a upozornením, keď je hodnota mimo optimálneho rozsahu.
- **Ovládanie:**
  - nezávislé zapínanie a vypínanie **čerpadla** a **ventilátora**,
  - **cieľová teplota** cez posuvník alebo textové pole (povolený rozsah 15–35 °C, krok 0,5 °C),
  - pozastavenie, spustenie a reset simulácie.
- **Automatický ohrev:** zapne sa pod cieľovou teplotou, s hysteréziou 0,5 °C.
- **Simulácia senzorov** každú sekundu. Každý ovládací prvok mení simulovaný stav:

  | Zariadenie | Vplyv na senzory |
  |---|---|
  | Čerpadlo | ↑ vlhkosť pôdy, mierne ↑ vlhkosť vzduchu |
  | Ventilátor | ↓ teplota, ↓ vlhkosť vzduchu |
  | Ohrev (podľa cieľovej teploty) | ↑ teplota |
  | Bez zásahu | teplota a vlhkosť vzduchu sa vracajú k okoliu, pôda vysychá (v teple rýchlejšie) |

- **Stav zariadení** (ZAP/VYP) a **celý stav v JSON**, aktualizované bez načítania stránky.
- **Ošetrenie neplatných vstupov:** prázdna hodnota, text, `1e3` alebo hodnota mimo rozsahu
  sa odmietne, zobrazí sa chybová hláška a ostane pôvodná hodnota. Akceptuje sa aj desatinná čiarka (`22,5`).
- **Responzívny dizajn** (mobil, tablet, počítač), tmavý režim podľa systému, ovládanie klávesnicou.

## Screenshot

![Dashboard inteligentného skleníka](docs/screenshot.png)

## Technológie

| Oblasť | Použité |
|---|---|
| Web | HTML5, CSS3 (Grid, Flexbox, premenné), čistý JavaScript (ES2020), **bez knižníc a CDN** |
| Testy | `node:test` a `node:assert` (vstavané v Node.js) |
| Automatizácia | GNU make + Node.js skripty (multiplatformové) |
| CI | GitHub Actions (Ubuntu + Windows) |
| Cieľový hardvér | ESP8266, PlatformIO, LittleFS |

## Štruktúra projektu

```
.
├── data/                  # web (neskôr sa nahrá do LittleFS na ESP8266)
│   ├── index.html         # štruktúra stránky
│   ├── style.css          # vzhľad, responzivita
│   ├── greenhouse.js      # LOGIKA: stav, simulácia, kontrola vstupov (bez DOM)
│   └── app.js             # prepojenie logiky so stránkou (DOM, udalosti)
├── tests/
│   └── greenhouse.test.js # testy logiky (node:test)
├── scripts/               # Node.js skripty volané z Makefile
│   ├── help.js            #   make help
│   ├── serve.js           #   make run   – lokálny web server
│   ├── check.js           #   make check – syntax a odkazy
│   ├── build.js           #   make build – kopírovanie do dist/
│   └── clean.js           #   make clean
├── docs/screenshot.png    # obrázok do README
├── .github/workflows/ci.yml  # CI pipeline
├── Makefile
├── .gitignore
└── README.md
```

**Oddelenie logiky od DOM:** `greenhouse.js` obsahuje iba čisté funkcie, ktoré dostanú stav
a vrátia nový stav. Nepracuje s HTML, preto ho vie použiť prehliadač aj Node.js v testoch.
`app.js` iba číta hodnoty z formulárových prvkov, volá logiku a vykresľuje výsledok.

## Inštalácia nástrojov

Potrebné sú **Git**, **Node.js LTS (verzia 20 alebo novšia)** a **GNU make**.
Ďalšie balíčky (`npm install`) nie sú potrebné.

### Windows

1. **Git:** <https://git-scm.com/download/win>
2. **Node.js LTS:** <https://nodejs.org/> (inštalátor „LTS“)
3. **GNU make (ezwinports):** v PowerShelli
   ```powershell
   winget install ezwinports.make
   ```
   Potom zatvor a znova otvor terminál.
4. Overenie:
   ```powershell
   git --version
   node --version
   make --version
   ```

### Ubuntu

```bash
sudo apt update
sudo apt install -y git make nodejs npm
node --version   # musí byť 20+, inak nainštaluj LTS z https://nodejs.org/ alebo cez nvm
```

## Lokálne spustenie

```bash
git clone https://github.com/davidkocvara2003-ship-it/Zadanie.git
cd Zadanie
make run
```

Potom otvor v prehliadači **<http://localhost:8080>**. Server sa ukončí klávesmi `Ctrl+C`.
Ak je port obsadený, použi `make run PORT=3000`.

> Stránka funguje aj po priamom otvorení súboru `data/index.html` (dvojklik),
> no odporúčaný spôsob je `make run`, ktorý sa správa ako webový server na ESP8266.

### Ako vyskúšať funkcie

1. Zapni **čerpadlo**: vlhkosť pôdy začne stúpať.
2. Zapni **ventilátor**: teplota a vlhkosť vzduchu klesajú.
3. Posuň **cieľovú teplotu** na 30 °C: zapne sa ohrev a teplota stúpa.
4. Do poľa cieľovej teploty napíš `abc` alebo `50` a stlač Enter: zobrazí sa chyba a hodnota sa nezmení.
5. Sleduj blok **Stav v JSON**, ktorý sa mení každú sekundu.

## Príkazy Makefile

| Príkaz | Čo robí |
|---|---|
| `make` / `make help` | vypíše zoznam príkazov |
| `make run` | spustí lokálny web server nad `data/` (port 8080, zmena: `PORT=3000`) |
| `make check` | skontroluje syntax všetkých JS súborov, odkazy v `index.html`, `viewport` a že web nepoužíva CDN |
| `make test` | spustí testy logiky (`node --test`) |
| `make build` | vytvorí `dist/` s webom pre ESP8266 a vypíše veľkosť súborov |
| `make clean` | zmaže `dist/` |

Všetky ciele sú v `.PHONY` a volajú Node.js skripty, nie príkazy shellu (`rm`, `cp`),
preto fungujú rovnako na **Windows** aj **Ubuntu**.

## Testy a CI

### Testy

```bash
make test
```

Testy v `tests/greenhouse.test.js` (9 testov) overujú iba logiku. Nepotrebujú dosku ani prehliadač
a nevyžadujú žiadny manuálny zásah:

- počiatočný stav a platný JSON,
- nezávislé prepínanie čerpadla a ventilátora (a nemennosť pôvodného stavu),
- nastavenie a zaokrúhlenie platnej cieľovej teploty,
- **odmietnutie neplatných vstupov** (`''`, `'abc'`, `'1e3'`, `14.5`, `100`, `NaN`, `null` …),
- odmietnutie iných hodnôt ako `true`/`false` pri prepínačoch,
- automatiku ohrevu s hysteréziou,
- vplyv čerpadla, ventilátora a ohrevu na simuláciu a dodržanie fyzikálnych hraníc.

Náhodný šum simulácie sa v testoch nahrádza pevnou hodnotou, takže výsledky sú vždy rovnaké.

### CI (GitHub Actions)

Súbor `.github/workflows/ci.yml` sa spustí pri každom **push** a **pull requeste**
na Ubuntu aj Windows. Postupne vykoná:

1. checkout repozitára,
2. inštaláciu Node.js LTS (na Windows aj GNU make),
3. `make check`,
4. `make test`,
5. `make build` a uloženie `dist/` ako artefakt.

Ak ktorýkoľvek krok zlyhá, beh skončí červeným krížikom. Výsledky sú v záložke **Actions** na GitHube.

## Formát stavu (JSON)

```json
{
  "device": "esp8266-greenhouse",
  "sensors":   { "temperature": 22.4, "airHumidity": 63.1, "soilMoisture": 54.2 },
  "actuators": { "pump": false, "fan": true, "heater": true },
  "settings":  { "targetTemperature": 24 },
  "simulation": { "running": true, "tick": 42 }
}
```

## Návrh budúceho prepojenia s ESP8266

1. **Hardvér:** ESP8266 (napr. NodeMCU / Wemos D1 mini), senzor **DHT22** (teplota a vlhkosť vzduchu),
   **kapacitný senzor vlhkosti pôdy** na analógovom vstupe A0, **relé moduly** pre čerpadlo,
   ventilátor a ohrev.
2. **Firmvér (PlatformIO, Arduino framework):**
   - pripojenie na Wi-Fi; prihlasovacie údaje budú v `include/secrets.h`, ktorý je v `.gitignore`,
   - `ESPAsyncWebServer` alebo `ESP8266WebServer` sprístupní súbory z LittleFS,
   - REST API v rovnakom JSON formáte ako simulácia:

     | Metóda | Cesta | Popis |
     |---|---|---|
     | `GET` | `/api/state` | aktuálny stav (JSON vyššie) |
     | `POST` | `/api/pump` | `{"on": true}` |
     | `POST` | `/api/fan` | `{"on": false}` |
     | `POST` | `/api/target` | `{"targetTemperature": 24.5}` |

   - doska rovnako overí vstupy (rozsah 15–35 °C) a pri chybe vráti `400 Bad Request`,
   - logiku ohrevu s hysteréziou bude vykonávať priamo doska.
3. **Nahratie webu:** výstup `make build` (alebo `data/`) sa nahrá príkazom
   `pio run --target uploadfs`. Web má ~33 kB a zmestí sa do LittleFS.
4. **Zmena v JavaScripte:** v `app.js` sa funkcia `tick()` namiesto `G.simulateStep()`
   prepne na `fetch('/api/state')` a akcie ovládacích prvkov pošlú `fetch(..., { method: 'POST' })`.
   Súbor `greenhouse.js` (kontrola vstupov, formát stavu) ostane bez zmeny, takže testy platia aj naďalej.
