.PHONY: install auth dev dev-mock dev-web dev-web-pi build-web select-disk typecheck clean start restart logs stop

install:
	yarn install

install-client:
	yarn --cwd client install

auth:
	yarn ring-auth-cli

dev:
	yarn dev

dev-mock:
	yarn dev:mock

dev-web:
	yarn dev:web

dev-web-pi:
	yarn dev:web:pi

build-web:
	yarn build:web

select-disk:
	yarn select-disk

typecheck:
	yarn typecheck

start:
	@if [ ! -f "client/dist/index.html" ]; then \
		echo "Erreur: client/dist/index.html absent. Lance 'make build-web' d'abord."; \
		exit 1; \
	fi
	@if [ -f app.pid ] && kill -0 -$$(cat app.pid) 2>/dev/null; then \
		echo "L'application est déjà lancée."; \
	else \
		setsid sh -c 'exec yarn start' > app.log 2>&1 < /dev/null & echo $$! > app.pid; \
		echo "Démarrage demandé (PID $$(cat app.pid))."; \
	fi

logs:
	tail -f app.log

restart: stop
	@sleep 2
	@$(MAKE) --no-print-directory start

stop:
	@if [ -f app.pid ] && kill -0 -$$(cat app.pid) 2>/dev/null; then \
		kill -- -$$(cat app.pid) && rm app.pid; \
		echo "Arrêt demandé."; \
	else \
		echo "L'application n'est pas lancée."; \
		rm -f app.pid; \
	fi

clean:
	rm -rf node_modules dist output logs
