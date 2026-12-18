.PHONY: dev build test lint check install-cli uninstall-cli

dev:
	npm run tauri dev

build:
	npm run tauri build

test:
	npm test

lint:
	npm run lint

check: lint test
	npm run test:cli
	cargo fmt --manifest-path src-tauri/Cargo.toml --check
	cargo test --locked --manifest-path src-tauri/Cargo.toml
	cargo clippy --locked --all-targets --manifest-path src-tauri/Cargo.toml -- -D warnings

install-cli:
	./scripts/install-cli.sh

uninstall-cli:
	./scripts/install-cli.sh --uninstall
