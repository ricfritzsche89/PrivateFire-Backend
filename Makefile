.PHONY: help install dev start stop restart logs build clean

help: ## Hilfe anzeigen
	@echo ""
	@echo "  PrivateFire – Verfügbare Befehle:"
	@echo "  ──────────────────────────────────"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-15s %s\n", $$1, $$2}'
	@echo ""

install: ## System installieren (nur einmal nötig)
	bash scripts/install.sh

dev: ## Entwicklungsmodus starten
	docker compose up --build

start: ## System starten (Production)
	docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d

stop: ## System stoppen
	docker compose down

restart: ## System neu starten
	docker compose down && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d

logs: ## Logs anzeigen
	docker compose logs -f --tail=100

logs-api: ## API-Logs anzeigen
	docker compose logs -f --tail=100 api

build: ## Images neu bauen
	docker compose build --no-cache

clean: ## Alles entfernen (Achtung: Daten werden gelöscht!)
	docker compose down -v --rmi all

status: ## Status aller Container
	docker compose ps

tunnel: ## Cloudflare Tunnel starten
	docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile cloudflare up -d cloudflared

backup-db: ## Datenbank sichern
	docker exec pf-postgres pg_dump -U $${POSTGRES_USER:-privatefire} $${POSTGRES_DB:-privatefire} > backup_$$(date +%Y%m%d_%H%M%S).sql

restore-db: ## Datenbank wiederherstellen (BACKUP=datei.sql)
	cat $(BACKUP) | docker exec -i pf-postgres psql -U $${POSTGRES_USER:-privatefire} $${POSTGRES_DB:-privatefire}
