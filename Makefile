SHELL := /bin/bash

PYTHON ?= python3.12
VENV ?= .venv
WEB_DIR ?= web
CITY ?= boston
ONBOARD_CITY ?= new-york-city
LANDSAT_COLLECTION_ID ?= landsat-c2l2-st

PYTHON_IN_VENV := $(VENV)/bin/python
PIP_IN_VENV := $(VENV)/bin/pip
UVICORN_IN_VENV := $(VENV)/bin/uvicorn

.PHONY: help check-python install-python setup web-install api run-api web build performance quality quality-fast check-workflows test test-web test-server test-python validate-packages validate-deploy-assets validate-city-catalog validate-city-onboarding validate-city-boundary validate-city-provenance validate-city-thermal validate-city-graph validate-city-package validate-city-component-policy validate-city-overlay-candidates build-city-action-readiness run-city-componentwise-graph build-city-componentwise-overlays build-city-landsat-composite diagnose-city-landsat-coverage scan-city-landsat-windows download-city-ecostress-assets process-city-ecostress-candidate build-city-observed-thermal-union analyze-city-sensor-harmonization check-landsat-scene check-ecostress-access analyze-city-thermal-components assess-city-component-graphs quick-reference live-landsat live-ecostress

help:
	@echo "Available targets:"
	@echo "  make check-python       Check whether your interpreter setup matches the repo requirements"
	@echo "  make install-python     Install Python 3.12 with Homebrew when it is missing"
	@echo "  make setup              Create the Python 3.12 virtualenv and install web dependencies"
	@echo "  make web-install        Install frontend dependencies"
	@echo "  make api                Run the FastAPI server from the project virtualenv"
	@echo "  make run-api            Alias for 'make api'"
	@echo "  make web                Run the TanStack frontend"
	@echo "  make build              Build the frontend"

	@echo "  make performance        Build and enforce frontend performance budgets"
	@echo "  make test               Run Python and frontend tests"
	@echo "  make test-web           Run frontend tests"
	@echo "  make test-python        Run Python tests"
	@echo "  make validate-packages  Validate bundled package metadata and artifacts"
	@echo "  make validate-deploy-assets  Verify registered runtime assets are tracked and packaged"
	@echo "  make validate-city-catalog Validate the shared city identity catalog"
	@echo "  make validate-city-onboarding ONBOARD_CITY=new-york-city Validate a city's onboarding contract"
	@echo "  make validate-city-boundary ONBOARD_CITY=new-york-city Validate a city's boundary artifact"
	@echo "  make check-landsat-scene SCENE_ID=... Preflight official Landsat asset access"
	@echo "  make validate-city-provenance ONBOARD_CITY=new-york-city Validate source hashes"
	@echo "  make validate-city-thermal ONBOARD_CITY=new-york-city Validate thermal arrays"
	@echo "  make validate-city-graph ONBOARD_CITY=new-york-city Validate graph method"
	@echo "  make validate-city-package ONBOARD_CITY=new-york-city Validate draft package"
	@echo "  make check-ecostress-access ONBOARD_CITY=new-york-city Check Earthdata access"
	@echo "  make analyze-city-thermal-components ARRAY=... OUTPUT=... Report QA-valid connected components"
	@echo "  make assess-city-component-graphs INPUT=... OUTPUT=... Assess isolated graph eligibility"
	@echo "  make validate-city-component-policy ONBOARD_CITY=new-york-city Validate graph policy contract"
	@echo "  make run-city-componentwise-graph CITY=boston ARRAY=... OUTPUT=... Run non-promoted component-wise graph pilot"
	@echo "  make build-city-componentwise-overlays METADATA=... OUTPUT=... Build non-promoted heat, Cheeger, and cooling overlays"
	@echo "  make build-city-landsat-composite CITY=boston OUTPUT=... Build non-promoted multi-scene composite"
	@echo "  make diagnose-city-landsat-coverage CITY=boston SCENE_ID=... OUTPUT=... Diagnose raw QA coverage"
	@echo "  make scan-city-landsat-windows CITY=boston OUTPUT=... Rank and diagnose acquisition windows"
	@echo "  make download-city-ecostress-assets CITY=boston GRANULE_IDS=... OUTPUT=... Download authenticated L2T assets"
	@echo "  make process-city-ecostress-candidate CITY=boston RAW=... OUTPUT=... Process ECOSTRESS candidate"
	@echo "  make build-city-observed-thermal-union CITY=boston OUTPUT=... Harmonize Landsat/ECOSTRESS with source tracking"
	@echo "  make analyze-city-sensor-harmonization METADATA=... OUTPUT=... Compare sensor-bias scenarios"
	@echo "  make quality            Run tests, validators, quality gates, and build"
	@echo "  make quality-fast       Run fast contributor checks without data-heavy release tests"
	@echo "  make check-workflows    Require immutable GitHub Actions references"
	@echo "  make live-landsat       Build the latest Landsat bridge JSON for a city"
	@echo "  make live-ecostress     Build the latest ECOSTRESS bridge JSON for a city"
	@echo "  make quick-reference    Print the main local run commands"

check-python:
	python3 scripts/check_python_env.py

install-python:
	@if command -v $(PYTHON) >/dev/null 2>&1; then \
		echo "$(PYTHON) is already available."; \
	elif command -v brew >/dev/null 2>&1; then \
		echo "Installing Python 3.12 with Homebrew..."; \
		brew install python@3.12; \
	else \
		echo "python3.12 is missing and Homebrew is not available."; \
		echo "Install Python 3.12 manually, then rerun 'make setup'."; \
		exit 1; \
	fi

setup:
	PYTHON_BIN=$(PYTHON) bash scripts/bootstrap_env.sh
	$(MAKE) web-install

web-install:
	npm --prefix $(WEB_DIR) install

api:
	bash scripts/run_api.sh

run-api: api

web:
	npm --prefix $(WEB_DIR) run dev

build:
	npm --prefix $(WEB_DIR) run build

performance: build
	npm --prefix $(WEB_DIR) run check:performance

quality: test validate-city-catalog validate-packages validate-deploy-assets validate-city-onboarding check-workflows
	python3 scripts/check_repository_hygiene.py
	npm run lint
	npm --prefix $(WEB_DIR) run check:contrast
	npm --prefix $(WEB_DIR) run check:lockfile
	python3 scripts/check_docs_links.py
	npm run build
	npm --prefix $(WEB_DIR) run check:performance

quality-fast: check-workflows
	python3 scripts/check_repository_hygiene.py
	python3 scripts/check_docs_links.py
	npm run lint
	npm --prefix $(WEB_DIR) test
	npm --prefix $(WEB_DIR) run check:contrast

check-workflows:
	python3 scripts/check_workflow_pins.py

test:
	$(MAKE) test-python
	$(MAKE) test-web
	$(MAKE) test-server

test-server:
	npm run test:server

test-web:
	npm --prefix $(WEB_DIR) test

test-python:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) -m pytest --strict-markers tests api/tests

validate-packages:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_packages.py

validate-deploy-assets:
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_deploy_assets.py

validate-city-catalog:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_catalog.py

validate-city-onboarding:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_onboarding.py --city-id "$(ONBOARD_CITY)" --json

validate-city-boundary:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_boundary.py --city-id "$(ONBOARD_CITY)" --path "data/cities/$(ONBOARD_CITY)/boundary/municipal_boundary.geojson"

check-landsat-scene:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/check_landsat_scene_access.py --scene-id "$(SCENE_ID)"

validate-city-provenance:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_provenance.py --city-id "$(ONBOARD_CITY)"

validate-city-thermal:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_thermal.py --city-id "$(ONBOARD_CITY)"

validate-city-graph:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_graph_spec.py --city-id "$(ONBOARD_CITY)"

validate-city-package:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_package_draft.py --city-id "$(ONBOARD_CITY)"

check-ecostress-access:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/check_ecostress_access.py --city-id "$(ONBOARD_CITY)"

analyze-city-thermal-components:
	@test -n "$(ARRAY)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/analyze_thermal_components.py --array "$(ARRAY)" --output "$(OUTPUT)"

assess-city-component-graphs:
	@test -n "$(INPUT)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/assess_componentwise_graph_readiness.py --input "$(INPUT)" --output "$(OUTPUT)"

validate-city-component-policy:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_componentwise_graph_policy.py --city-id "$(ONBOARD_CITY)"

validate-city-overlay-candidates:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_componentwise_overlay_candidates.py --city-id "$(ONBOARD_CITY)" --candidate-dir "data/cities/$(ONBOARD_CITY)/overlays/landsat_summer_2024_componentwise_candidate" --boundary "data/cities/$(ONBOARD_CITY)/boundary/municipal_boundary.geojson"

build-city-action-readiness:
	@test -n "$(CITY)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_action_readiness_candidate.py --city-id "$(CITY)" --heatmap "data/cities/$(CITY)/overlays/landsat_summer_2024_componentwise_candidate/heatmap_candidate.geojson" --cooling "data/cities/$(CITY)/overlays/landsat_summer_2024_componentwise_candidate/cooling_candidate.geojson" --output "$(OUTPUT)"

run-city-componentwise-graph:
	@test -n "$(ARRAY)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/run_componentwise_landsat_graph.py --city-id "$(CITY)" --array "$(ARRAY)" --output "$(OUTPUT)"

build-city-componentwise-overlays:
	@test -n "$(METADATA)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_componentwise_overlay_candidates.py --metadata "$(METADATA)" --boundary "data/cities/$(CITY)/boundary/municipal_boundary.geojson" --output-dir "$(OUTPUT)"

build-city-landsat-composite:
	@test -n "$(OUTPUT)" && test -n "$(SCENE_IDS)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_landsat_composite.py --inventory "data/cities/$(CITY)/thermal/landsat_summer_2024_scene_inventory.json" --boundary "data/cities/$(CITY)/boundary/municipal_boundary.geojson" --city-id "$(CITY)" --output-dir "$(OUTPUT)" $(foreach scene,$(SCENE_IDS),--scene-id "$(scene)")

diagnose-city-landsat-coverage:
	@test -n "$(SCENE_ID)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/diagnose_landsat_coverage.py --inventory "data/cities/$(CITY)/thermal/landsat_summer_2024_scene_inventory.json" --scene-id "$(SCENE_ID)" --boundary "data/cities/$(CITY)/boundary/municipal_boundary.geojson" --output "$(OUTPUT)"

scan-city-landsat-windows:
	@test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/scan_landsat_acquisition_windows.py --inventory "data/cities/$(CITY)/thermal/landsat_summer_2024_scene_inventory.json" --boundary "data/cities/$(CITY)/boundary/municipal_boundary.geojson" --output "$(OUTPUT)"

download-city-ecostress-assets:
	@test -n "$(GRANULE_IDS)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/download_ecostress_assets.py --inventory "data/cities/$(CITY)/thermal/ecostress_summer_2024_granule_inventory.json" --output-dir "$(OUTPUT)/raw" --manifest-output "$(OUTPUT)/download_manifest.json" $(foreach granule,$(GRANULE_IDS),--granule-id "$(granule)")

process-city-ecostress-candidate:
	@test -n "$(RAW)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/process_ecostress_candidate.py --raw-dir "$(RAW)" --boundary "data/cities/$(CITY)/boundary/municipal_boundary.geojson" --city-id "$(CITY)" --output-dir "$(OUTPUT)"

build-city-observed-thermal-union:
	@test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_observed_thermal_union.py --landsat-metadata "data/cities/$(CITY)/thermal/processed/lc08_l2sp_012030_20240905_02_t1_metadata.json" --ecostress-metadata "data/cities/$(CITY)/thermal/ecostress_candidate_20240603/processed/ecostress_boston_candidate_metadata.json" --boundary "data/cities/$(CITY)/boundary/municipal_boundary.geojson" --city-id "$(CITY)" --output-dir "$(OUTPUT)"

analyze-city-sensor-harmonization:
	@test -n "$(METADATA)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/analyze_sensor_harmonization.py --metadata "$(METADATA)" --output "$(OUTPUT)"

live-landsat:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/fetch_landsat_live_source.py --city-id "$(CITY)" --collection-id "$(LANDSAT_COLLECTION_ID)"

live-ecostress:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/fetch_ecostress_live_source.py --city-id "$(CITY)"

quick-reference:
	@echo "API:              make api"
	@echo "Frontend:         make web"
	@echo "Frontend build:   make build"
	@echo "Frontend tests:   make test"
	@echo "Node contracts:   make test-server"
	@echo "Package checks:   make validate-packages"
	@echo "Landsat bridge:   make live-landsat CITY=boston LANDSAT_COLLECTION_ID=landsat-c2l2-st"
	@echo "ECOSTRESS bridge: make live-ecostress CITY=boston"
	@echo "Environment:      make setup"
