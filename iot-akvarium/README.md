# IoT Web Dashboard – Inteligentné akvárium 🐠

[![CI](https://github.com/damosssa6/Iot_akvarium/actions/workflows/ci.yml/badge.svg)](https://github.com/damosssa6/Iot_akvarium/actions/workflows/ci.yml)

**Autor:** Damián Zacharský
**Typ:** školské zadanie *IoT Web Dashboard*

## Téma a účel

Webový dashboard pre **inteligentné akvárium** riadené mikrokontrolérom **ESP8266**.
Dashboard zobrazuje kvalitu vody zo senzorov a umožňuje ovládať zariadenia akvária.

Fyzická doska zatiaľ nie je k dispozícii, preto sú **senzory aj zariadenia simulované softvérovo**
v JavaScripte. Web je však od začiatku pripravený na nahranie do súborového systému **LittleFS**
na ESP8266 (priečinok `data/`), kde ho neskôr bude obsluhovať webový server dosky.

## Funkcie

- **Senzory:** teplota vody (°C), pH, rozpustený kyslík (mg/l) a hladina vody (%),
  každý s ukazovateľom a upozornením, keď je hodnota mimo optimálneho rozsahu.
- **Ovládanie:**
  - nezávislé zapínanie a vypínanie **vzduchovania** a **osvetlenia**,
  - **cieľová teplota vody** cez posuvník alebo textové pole (povolený rozsah 20–30 °C, krok 0,5 °C),
  - tlačidlo **Nakŕmiť ryby** s počítadlom kŕmení,
  - pozastavenie, spustenie a reset simulácie.
- **Automatika:**
  - **ohrievač** sa zapne pod cieľovou teplotou, s hysteréziou 0,5 °C,
  - **dopĺňanie vody** sa zapne pod 85 % hladiny a vypne pri 98 % (ochrana pred pretečením).
- **Simulácia senzorov** každú sekundu (zrýchlený čas). Každý ovládací prvok mení simulovaný stav:

  | Zariadenie / udalosť | Vplyv na senzory |
  |---|---|
  | Vzduchovanie | ↑ kyslík, ↑ pH (vytesní CO₂) |
  | Osvetlenie | ↑ kyslík a ↑ pH (fotosyntéza rastlín), mierne ↑ teplota |
  | Ohrievač (podľa cieľovej teploty) | ↑ teplota |
  | Dopĺňanie vody (automatika) | ↑ hladina |
  | Kŕmenie | jednorazovo ↓ kyslík, ↓ pH (rozklad krmiva) |
  | Bez zásahu | ryby spotrebúvajú kyslík a okysľujú vodu, voda sa odparuje (v teple rýchlejšie), teplota sa vracia k teplote miestnosti |

  Kyslík nikdy neprekročí **nasýtenie**, ktoré klesá s teplotou (teplá voda udrží menej kyslíka),
  a pH sa ustáli v prirodzenom rozsahu 5,5–7,8.
- **Stav zariadení** (ZAP/VYP) a **celý stav v JSON**, aktualizované bez načítania stránky.
- **Ošetrenie neplatných vstupov:** prázdna hodnota, text, `1e3`, `0x10` alebo hodnota mimo rozsahu
  sa odmietne, zobrazí sa chybová hláška a ostane pôvodná hodnota. Akceptuje sa aj desatinná čiarka (`25,5`).
- **Responzívny dizajn** (mobil, tablet, počítač), tmavý režim podľa systému, ovládanie klávesnicou.

## Screenshot

![Dashboard inteligentného akvária](docs/screenshot.png)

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
│   ├── aquarium.js        # LOGIKA: stav, simulácia, automatika, kontrola vstupov (bez DOM)
│   └── app.js             # prepojenie logiky so stránkou (DOM, udalosti)
├── tests/
│   └── aquarium.test.js   # testy logiky (node:test)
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

**Oddelenie logiky od DOM:** `aquarium.js` obsahuje iba čisté funkcie, ktoré dostanú stav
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
git clone https://github.com/damosssa6/Iot_akvarium.git
cd Iot_akvarium
make run
```

Potom otvor v prehliadači **<http://localhost:8080>**. Server sa ukončí klávesmi `Ctrl+C`.
Ak je port obsadený, použi `make run PORT=3000`.

> Stránka funguje aj po priamom otvorení súboru `data/index.html` (dvojklik),
> no odporúčaný spôsob je `make run`, ktorý sa správa ako webový server na ESP8266.

### Ako vyskúšať funkcie

1. Počkaj pár sekúnd bez zásahu: kyslík a pH klesajú, po chvíli sa karta sfarbí na červeno.
2. Zapni **vzduchovanie**: kyslík aj pH začnú stúpať.
3. Zapni **osvetlenie**: kyslík stúpa ešte rýchlejšie a voda sa mierne zohrieva.
4. Posuň **cieľovú teplotu** na 28 °C: zapne sa ohrievač a teplota stúpa.
5. Klikni na **Nakŕmiť ryby**: počítadlo sa zvýši, kyslík a pH skokovo klesnú.
6. Nechaj simuláciu bežať: keď hladina klesne pod 85 %, automaticky sa zapne **dopĺňanie vody**.
7. Do poľa cieľovej teploty napíš `abc` alebo `50` a stlač Enter: zobrazí sa chyba a hodnota sa nezmení.
8. Sleduj blok **Stav v JSON**, ktorý sa mení každú sekundu.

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

Testy v `tests/aquarium.test.js` (13 testov) overujú iba logiku. Nepotrebujú dosku ani prehliadač
a nevyžadujú žiadny manuálny zásah:

- počiatočný stav a platný JSON,
- nezávislé prepínanie vzduchovania a osvetlenia (a nemennosť pôvodného stavu),
- nastavenie a zaokrúhlenie platnej cieľovej teploty,
- **odmietnutie neplatných vstupov** (`''`, `'abc'`, `'1e3'`, `'0x10'`, `19.5`, `100`, `NaN`, `null` …),
- odmietnutie iných hodnôt ako `true`/`false` pri prepínačoch,
- automatiku ohrievača a dopĺňania vody s hysteréziou,
- vplyv vzduchovania, osvetlenia, ohrievača a kŕmenia na simuláciu,
- nasýtenie kyslíkom podľa teploty, dodržanie fyzikálnych hraníc a pozastavenie simulácie.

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
  "device": "esp8266-aquarium",
  "sensors":    { "temperature": 24.6, "ph": 7.12, "oxygen": 7.85, "waterLevel": 93.4 },
  "actuators":  { "aerator": true, "light": false, "heater": true, "refillPump": false },
  "settings":   { "targetTemperature": 25 },
  "stats":      { "feedings": 2 },
  "simulation": { "running": true, "tick": 42 }
}
```

## Návrh budúceho prepojenia s ESP8266

1. **Hardvér:** ESP8266 (napr. NodeMCU / Wemos D1 mini) a:
   - **DS18B20** – vodotesný teplotný senzor (1-Wire),
   - **analógová pH sonda** s prevodníkom (napr. PH-4502C),
   - **senzor rozpusteného kyslíka** (napr. DFRobot Gravity DO),
   - **ultrazvukový senzor hladiny** (JSN-SR04T) alebo plavákový spínač,
   - **relé moduly** pre vzduchovanie, LED osvetlenie, ohrievač a dopĺňacie čerpadlo.

   ESP8266 má iba jeden analógový vstup (A0), preto sa pH a kyslíková sonda pripoja
   cez externý A/D prevodník **ADS1115** (I²C).
2. **Firmvér (PlatformIO, Arduino framework):**
   - pripojenie na Wi-Fi; prihlasovacie údaje budú v `include/secrets.h`, ktorý je v `.gitignore`,
   - `ESPAsyncWebServer` alebo `ESP8266WebServer` sprístupní súbory z LittleFS,
   - REST API v rovnakom JSON formáte ako simulácia:

     | Metóda | Cesta | Popis |
     |---|---|---|
     | `GET` | `/api/state` | aktuálny stav (JSON vyššie) |
     | `POST` | `/api/aerator` | `{"on": true}` |
     | `POST` | `/api/light` | `{"on": false}` |
     | `POST` | `/api/target` | `{"targetTemperature": 25.5}` |
     | `POST` | `/api/feed` | nakŕmi ryby (napr. servo automatického kŕmidla) |

   - doska rovnako overí vstupy (rozsah 20–30 °C) a pri chybe vráti `400 Bad Request`,
   - automatiku ohrievača a dopĺňania vody s hysteréziou bude vykonávať priamo doska,
     aby fungovala aj bez otvoreného dashboardu.
3. **Nahratie webu:** výstup `make build` (alebo `data/`) sa nahrá príkazom
   `pio run --target uploadfs`. Web má ~39 kB a zmestí sa do LittleFS.
4. **Zmena v JavaScripte:** v `app.js` sa funkcia `tick()` namiesto `A.simulateStep()`
   prepne na `fetch('/api/state')` a akcie ovládacích prvkov pošlú `fetch(..., { method: 'POST' })`.
   Súbor `aquarium.js` (kontrola vstupov, formát stavu) ostane bez zmeny, takže testy platia aj naďalej.
