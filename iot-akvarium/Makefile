# =========================================================
# Makefile – IoT Web Dashboard (Inteligentné akvárium)
# ---------------------------------------------------------
# Všetky príkazy volajú Node.js skripty z priečinka scripts/,
# preto fungujú rovnako na Windows (cmd/PowerShell + GNU make)
# aj na Ubuntu. Nepoužívame rm, cp, mkdir ani iné príkazy shellu.
# =========================================================

NODE ?= node
PORT ?= 8080

# Bez parametra (iba "make") sa zobrazí nápoveda
.DEFAULT_GOAL := help

# Ciele nie sú súbory → make ich spustí vždy
.PHONY: help run check test build clean

help: ## Zobrazí zoznam príkazov
	@$(NODE) scripts/help.js

run: ## Spustí lokálny web server s dashboardom (http://localhost:8080)
	$(NODE) scripts/serve.js data $(PORT)

check: ## Skontroluje syntax JS a odkazy v HTML (bez CDN)
	$(NODE) scripts/check.js

test: ## Spustí testy logiky (node:test)
	$(NODE) --test tests/*.test.js

build: ## Zostaví web pre ESP8266 do priečinka dist/
	$(NODE) scripts/build.js

clean: ## Zmaže vygenerované súbory (dist/)
	$(NODE) scripts/clean.js
