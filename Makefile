.PHONY: install auth dev select-disk typecheck clean start logs stop

install:
	yarn install

auth:
	yarn ring-auth-cli

dev:
	yarn dev

select-disk:
	yarn select-disk

typecheck:
	yarn typecheck

start:
	@if [ -f app.pid ] && kill -0 $$(cat app.pid) 2>/dev/null; then \
		echo "L'application est déjà lancée (PID $$(cat app.pid))."; \
	else \
		nohup yarn start > app.log 2>&1 < /dev/null & echo $$! > app.pid; \
		echo "Application lancée (PID $$(cat app.pid))."; \
	fi

logs:
	tail -f app.log

stop:
	@if [ -f app.pid ] && kill -0 $$(cat app.pid) 2>/dev/null; then \
		kill $$(cat app.pid) && rm app.pid; \
		echo "Application arrêtée."; \
	else \
		echo "L'application n'est pas lancée."; \
		rm -f app.pid; \
	fi

clean:
	rm -rf node_modules dist output logs
