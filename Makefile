.PHONY: install auth dev select-disk typecheck clean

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

clean:
	rm -rf node_modules dist output logs
