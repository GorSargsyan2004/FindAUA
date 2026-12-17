# ==============================================================================
# FindAUA — Server Management & Automation Makefile
# ==============================================================================

SHELL := /bin/bash
PROJECT_DIR := $(shell pwd)
COMPOSE := docker compose
TEST_IMAGE := node:22-bookworm
BACKUP_SCRIPT := $(PROJECT_DIR)/scripts/backup-hourly.sh
BACKUP_LOG := $(PROJECT_DIR)/backup/cron.log
CRON_TAG := \# findaua-hourly-backup
CRON_LINE := 0 * * * * $(BACKUP_SCRIPT) >> $(BACKUP_LOG) 2>&1 $(CRON_TAG)

.PHONY: help init run up start stop down restart rebuild logs logs-app logs-tunnel \
        status ps health backup backup-list restore cron-install cron-remove cron-status \
        preflight audit create-admin test test-security test-load clean

all: help

help:
	@echo "================================================================================"
	@echo "FindAUA — Server & Development Commands"
	@echo "================================================================================"
	@echo "  Lifecycle:"
	@echo "    make run (or up/start)     Build image if needed and start containers"
	@echo "    make stop (or down)        Gracefully stop and remove containers"
	@echo "    make restart               Restart running containers"
	@echo "    make rebuild               Force clean image rebuild (--no-cache) & restart"
	@echo "    make status (or ps)        Show container status and health"
	@echo "    make health                Check local and public HTTPS health endpoints"
	@echo "    make logs                  Stream logs for all services"
	@echo "    make logs-app              Stream logs for findaua_app only"
	@echo "    make logs-tunnel           Stream logs for findaua_cloudflare_tunnel only"
	@echo ""
	@echo "  Backups (hourly rotation, max 50 compressed files in ./backup/):"
	@echo "    make backup                Create verified backup now & enforce 50-file cap"
	@echo "    make backup-list           List stored backups and total count"
	@echo "    make restore FILE=<path>   Restore a .tar.gz backup archive cleanly"
	@echo "    make cron-install          Install/enable hourly backup cron job"
	@echo "    make cron-status           Show installed backup cron job and recent logs"
	@echo "    make cron-remove           Remove hourly backup cron job"
	@echo ""
	@echo "  Operations & Testing:"
	@echo "    make preflight             Run production configuration preflight check"
	@echo "    make audit                 Run read-only photo storage integrity audit"
	@echo "    make create-admin EMAIL=.. Create/rotate primary admin account with 2FA"
	@echo "    make test                  Run full Node 22 test suite in Docker"
	@echo "    make test-security         Run security test suite only"
	@echo "    make test-load             Run 200-account / 50-active load benchmark"
	@echo "    make clean                 Prune dangling Docker images and build cache"
	@echo "================================================================================"

init:
	@if [ ! -f .env ]; then \
		umask 077 && cp .env.example .env && chmod 600 .env; \
		echo "Created .env from .env.example — fill FINDAUA_DOMAIN and CLOUDFLARE_TUNNEL_TOKEN."; \
	else \
		echo ".env already exists."; \
	fi

run: init
	@echo "Starting FindAUA containers..."
	$(COMPOSE) up -d --build
	@$(COMPOSE) ps

up: run
start: run

stop:
	@echo "Stopping FindAUA containers..."
	$(COMPOSE) down

down: stop

restart:
	@echo "Restarting FindAUA containers..."
	$(COMPOSE) restart
	@$(COMPOSE) ps

rebuild: init
	@echo "Rebuilding FindAUA image without cache..."
	$(COMPOSE) build --no-cache findaua
	$(COMPOSE) up -d --force-recreate
	@$(COMPOSE) ps

logs:
	$(COMPOSE) logs -f --tail=100

logs-app:
	$(COMPOSE) logs -f --tail=100 findaua

logs-tunnel:
	$(COMPOSE) logs -f --tail=100 cloudflare-tunnel

status:
	$(COMPOSE) ps

ps: status

health:
	@DOMAIN=$$(grep -E '^FINDAUA_DOMAIN=' .env 2>/dev/null | head -n 1 | cut -d= -f2- | tr -d '"\r'); \
	echo "Local check (127.0.0.1:5173):"; \
	curl -fsS -H "Host: $${DOMAIN:-localhost}" http://127.0.0.1:5173/api/health && echo ""; \
	if [ -n "$$DOMAIN" ]; then \
		echo "Public check (https://$$DOMAIN):"; \
		bash scripts/health-check.sh; \
	fi

backup:
	@bash scripts/backup-hourly.sh

backup-list:
	@mkdir -p backup
	@COUNT=$$(ls -1 backup/findaua-*.tar.gz 2>/dev/null | wc -l | tr -d ' '); \
	echo "Backups in ./backup/: $$COUNT / 50"; \
	ls -lh --time-style=long-iso -t backup/findaua-*.tar.gz 2>/dev/null || echo "(no backups yet)"

restore:
	@if [ -z "$(FILE)" ]; then \
		echo "Usage: make restore FILE=backup/findaua-YYYY-MM-DDTHH-MM-SS-MMMZ.tar.gz" >&2; \
		exit 2; \
	fi
	@bash scripts/restore-from-archive.sh "$(FILE)"

cron-install:
	@mkdir -p backup
	@chmod +x scripts/backup-hourly.sh
	@(crontab -l 2>/dev/null | grep -v 'findaua-hourly-backup' || true; echo "$(CRON_LINE)") | crontab -
	@echo "Installed hourly backup cron job:"
	@crontab -l | grep 'findaua-hourly-backup'

cron-remove:
	@(crontab -l 2>/dev/null | grep -v 'findaua-hourly-backup' || true) | crontab -
	@echo "Removed FindAUA hourly backup cron job."

cron-status:
	@echo "Active FindAUA cron entry:"
	@(crontab -l 2>/dev/null | grep 'findaua-hourly-backup') || echo "(not installed)"
	@if [ -f "$(BACKUP_LOG)" ]; then \
		echo ""; \
		echo "Recent backup log entries:"; \
		tail -n 10 "$(BACKUP_LOG)"; \
	fi

preflight:
	$(COMPOSE) exec -T findaua node preflight.mjs

audit:
	$(COMPOSE) exec -T findaua node storage-audit.mjs

create-admin:
	@if [ -z "$(EMAIL)" ]; then \
		echo "Usage: make create-admin EMAIL=name_surname@edu.aua.am" >&2; \
		exit 2; \
	fi
	$(COMPOSE) exec -it findaua node create-admin.mjs "$(EMAIL)"

test:
	@echo "Running full FindAUA test suite inside $(TEST_IMAGE)..."
	@docker run --rm -v "$(PROJECT_DIR):/src:ro" -w /tmp $(TEST_IMAGE) sh -ec '\
		mkdir -p /tmp/app && \
		cp /src/*.mjs /src/package.json /tmp/app/ && \
		cp -r /src/public /src/tests /tmp/app/ && \
		cd /tmp/app && \
		for f in *.mjs; do node --check "$$f"; done && \
		node --check public/app.js && \
		node --test --test-concurrency=1 tests/*.test.mjs \
	'

test-security:
	@echo "Running FindAUA security test suite inside $(TEST_IMAGE)..."
	@docker run --rm -v "$(PROJECT_DIR):/src:ro" -w /tmp $(TEST_IMAGE) sh -ec '\
		mkdir -p /tmp/app && \
		cp /src/*.mjs /src/package.json /tmp/app/ && \
		cp -r /src/public /src/tests /tmp/app/ && \
		cd /tmp/app && \
		node --test tests/security.test.mjs \
	'

test-load:
	@echo "Running FindAUA 200-account / 50-active load benchmark inside $(TEST_IMAGE)..."
	@docker run --rm -v "$(PROJECT_DIR):/src:ro" -w /tmp $(TEST_IMAGE) sh -ec '\
		mkdir -p /tmp/app && \
		cp /src/*.mjs /src/package.json /tmp/app/ && \
		cp -r /src/public /src/tests /tmp/app/ && \
		cd /tmp/app && \
		node tests/load-50.mjs \
	'

clean:
	@echo "Cleaning dangling Docker images and build cache..."
	docker image prune -f
	@echo "Clean complete."
