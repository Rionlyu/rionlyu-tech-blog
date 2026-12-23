.PHONY: assets build check dev test test-http

assets:
	npm run build:assets
	npm run check:assets

build:
	mkdir -p bin
	blood build -o bin/blog

dev:
	blood run

test:
	blood test --release

test-http:
	docker build -t rionlyu-blog:local .
	python3 tools/test_http.py rionlyu-blog:local

check: assets
	npm audit --audit-level=moderate
	blood check
	blood lint $(filter-out package.blood,$(wildcard *.blood))
	blood test --asan
	$(MAKE) test build test-http
