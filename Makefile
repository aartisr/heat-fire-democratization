SHELL := /bin/bash

PYTHON ?= python3.12
VENV ?= .venv
WEB_DIR ?= web
CITY ?= boston
ONBOARD_CITY ?= new-york-city
LANDSAT_COLLECTION_ID ?= landsat-c2l2-st
LANDSAT_INVENTORY ?= $(firstword $(wildcard data/cities/$(CITY)/thermal/qa/planetary_computer_landsat_inventory.json) $(wildcard data/cities/$(CITY)/thermal/scene_inventory.json) $(wildcard data/cities/$(CITY)/thermal/landsat_summer_2024_scene_inventory.json))
CITY_BOUNDARY ?= data/cities/$(CITY)/boundary/municipal_boundary.geojson

PYTHON_IN_VENV := $(VENV)/bin/python
PIP_IN_VENV := $(VENV)/bin/pip
UVICORN_IN_VENV := $(VENV)/bin/uvicorn

.PHONY: help check-python install-python setup web-install api run-api web build performance quality quality-fast check-workflows test test-web test-server test-python validate-packages validate-deploy-assets validate-city-catalog validate-all-city-release-states validate-city-onboarding validate-city-fast-path select-city-jurisdiction validate-city-boundary capture-city-source validate-city-boundary-promotion prepare-city-boundary-review prepare-city-boundary-review-from-receipt build-city-boundary-crosscheck build-city-boundary-review-evidence record-city-boundary-review finalize-city-boundary-promotion promote-city-boundary validate-city-thermal-plan activate-city-thermal-research build-city-thermal-inventory-requests fetch-city-thermal-inventory fetch-city-thermal-weather-context prepare-city-thermal-replication validate-city-thermal-replication compare-city-thermal-replication compare-city-independent-thermal prepare-city-independent-sensor-review validate-city-independent-sensor-review build-city-independent-sensor-review-packet validate-city-independent-sensor-review-packet record-city-independent-sensor-review build-city-scoped-spectral-preflight validate-city-scoped-spectral-preflight validate-city-provenance validate-city-thermal validate-city-thermal-candidate prepare-city-thermal-candidate-review validate-city-thermal-candidate-review validate-city-graph validate-city-package validate-city-component-policy validate-city-overlay-candidates build-city-action-readiness run-city-componentwise-graph build-city-componentwise-overlays build-city-landsat-composite diagnose-city-landsat-coverage scan-city-landsat-windows process-city-landsat-candidate plan-city-ecostress-acquisition validate-city-ecostress-acquisition download-city-ecostress-assets process-city-ecostress-candidate build-city-observed-thermal-union analyze-city-sensor-harmonization check-landsat-scene check-ecostress-access analyze-city-thermal-components assess-city-component-graphs quick-reference live-landsat live-ecostress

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
	@echo "  make validate-all-city-release-states Validate every catalog city's release mode and capabilities"
	@echo "  make validate-city-onboarding ONBOARD_CITY=new-york-city Validate a city's onboarding contract"
	@echo "  make validate-city-fast-path ONBOARD_CITY=... Validate the under-30-minute workspace activation contract"
	@echo "  make select-city-jurisdiction ONBOARD_CITY=... JURISDICTION_ID=... Record one catalog-configured legal scope"
	@echo "  make validate-city-boundary ONBOARD_CITY=new-york-city Validate a city's boundary artifact"
	@echo "  make capture-city-source ONBOARD_CITY=... INPUT=... SOURCE_ID=... Capture immutable source bytes and receipt"
	@echo "  make validate-city-boundary-promotion ONBOARD_CITY=bengaluru Validate boundary review and promotion eligibility"
	@echo "  make prepare-city-boundary-review ONBOARD_CITY=... INPUT=... Prepare a non-promoted review package"
	@echo "  make prepare-city-boundary-review-from-receipt ONBOARD_CITY=... SOURCE_RECEIPT=... Prepare from captured bytes"
	@echo "  make build-city-boundary-crosscheck ONBOARD_CITY=... CANDIDATE_RECEIPT=... REFERENCE_RECEIPT=... Compare immutable geometries"
	@echo "  make build-city-boundary-review-evidence ONBOARD_CITY=... LEGAL_REFERENCE_RECEIPT=... Assemble a pending reviewer dossier"
	@echo "  make record-city-boundary-review ONBOARD_CITY=... REVIEW_TYPE=... DECISION=... Record one final review"
	@echo "  make finalize-city-boundary-promotion ONBOARD_CITY=... Finalize three approved reviews"
	@echo "  make promote-city-boundary ONBOARD_CITY=... REGISTERED_AT=... REGISTERED_BY=... Register an approved boundary"
	@echo "  make validate-city-thermal-plan ONBOARD_CITY=bengaluru Validate the non-promoted thermal acquisition plan"
	@echo "  make activate-city-thermal-research ONBOARD_CITY=... START=... END=... Activate a reviewed window"
	@echo "  make build-city-thermal-inventory-requests ONBOARD_CITY=... OUTPUT=... Build non-executing provider requests"
	@echo "  make fetch-city-thermal-inventory ONBOARD_CITY=... FETCHED_AT=... Capture bounded provider metadata"
	@echo "  make prepare-city-thermal-replication ONBOARD_CITY=... REVIEWER=... REVIEWED_AT=... Approve one non-promoted temporal replication"
	@echo "  make validate-city-thermal-replication ONBOARD_CITY=... Validate the temporal replication plan"
	@echo "  make compare-city-thermal-replication CITY=... METADATA=... Compare primary and replication observations"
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
	@echo "  make validate-city-ecostress-acquisition CITY=... SELECTION=... Validate selection/inventory binding"
	@echo "  make compare-city-independent-thermal CITY=... REFERENCES=... INDEPENDENTS=... OUTPUT=... Compare independent observations"
	@echo "  make fetch-city-thermal-weather-context CITY=... START=YYYYMMDD END=YYYYMMDD FETCHED_AT=... OUTPUT=... Capture review context"
	@echo "  make prepare-city-independent-sensor-review CITY=... Build pending accountable review dossier"
	@echo "  make build-city-independent-sensor-review-packet CITY=... Build checksum-bound reviewer packet"
	@echo "  make build-city-scoped-spectral-preflight CITY=... CANDIDATE_METADATA=... SENSITIVITY_REPORT=... PERSISTENCE_REPORT=... OUTPUT=... Build Stage 5 handoff"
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

quality: test validate-city-catalog validate-all-city-release-states validate-packages validate-deploy-assets validate-city-onboarding check-workflows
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

validate-all-city-release-states:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_all_city_release_states.py

validate-city-onboarding:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_onboarding.py --city-id "$(ONBOARD_CITY)" --json

validate-city-fast-path:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_fast_path.py --city-id "$(ONBOARD_CITY)"

select-city-jurisdiction:
	@test -n "$(JURISDICTION_ID)" && test -n "$(AUTHORITY)" && test -n "$(DATASET_VERSION)" && test -n "$(EFFECTIVE_DATE)" && test -n "$(SOURCE_URL)" && test -n "$(REUSE_TERMS)" && test -n "$(SOURCE_CRS)" && test -n "$(DECISION_NOTES)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/select_city_jurisdiction.py --city-id "$(ONBOARD_CITY)" --jurisdiction-id "$(JURISDICTION_ID)" --authority "$(AUTHORITY)" --notification-or-dataset-version "$(DATASET_VERSION)" --effective-date "$(EFFECTIVE_DATE)" --source-url "$(SOURCE_URL)" --reuse-terms "$(REUSE_TERMS)" --source-crs "$(SOURCE_CRS)" --decision-notes "$(DECISION_NOTES)"

validate-city-boundary:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_boundary.py --city-id "$(ONBOARD_CITY)" --path "data/cities/$(ONBOARD_CITY)/boundary/municipal_boundary.geojson"

capture-city-source:
	@test -n "$(INPUT)" && test -n "$(SOURCE_ID)" && test -n "$(SOURCE_ROLE)" && test -n "$(SOURCE_URL)" && test -n "$(PUBLISHER)" && test -n "$(RETRIEVED_AT)" && test -n "$(REUSE_TERMS)" && test -n "$(REUSE_EVIDENCE_URL)" && test -n "$(ACQUISITION_METHOD)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/capture_city_source.py --city-id "$(ONBOARD_CITY)" --input "$(INPUT)" --source-id "$(SOURCE_ID)" --source-role "$(SOURCE_ROLE)" --source-url "$(SOURCE_URL)" --publisher "$(PUBLISHER)" --retrieved-at "$(RETRIEVED_AT)" --reuse-terms "$(REUSE_TERMS)" --reuse-evidence-url "$(REUSE_EVIDENCE_URL)" --acquisition-method "$(ACQUISITION_METHOD)" $(if $(EXPECTED_SHA256),--expected-sha256 "$(EXPECTED_SHA256)") $(if $(ARCHIVE_REPLAY_URL),--archive-replay-url "$(ARCHIVE_REPLAY_URL)") $(if $(ARCHIVE_TIMESTAMP),--archive-timestamp "$(ARCHIVE_TIMESTAMP)") $(if $(ARCHIVE_CDX_DIGEST),--archive-cdx-digest "$(ARCHIVE_CDX_DIGEST)")

validate-city-boundary-promotion:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_boundary_promotion.py --city-id "$(ONBOARD_CITY)"

prepare-city-boundary-review:
	@test -n "$(INPUT)" && test -n "$(SOURCE_URL)" && test -n "$(PUBLISHER)" && test -n "$(REUSE_TERMS)" && test -n "$(RETRIEVED_AT)" && test -n "$(AUTHORITY)" && test -n "$(DATASET_VERSION)" && test -n "$(CROSSCHECK_URL)" && test -n "$(CROSSCHECKED_AT)" && test -n "$(EXPECTED_AREA_KM2)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/prepare_city_boundary_review.py --city-id "$(ONBOARD_CITY)" --input "$(INPUT)" --source-url "$(SOURCE_URL)" --publisher "$(PUBLISHER)" --reuse-terms "$(REUSE_TERMS)" --retrieved-at "$(RETRIEVED_AT)" --authority "$(AUTHORITY)" --dataset-version "$(DATASET_VERSION)" --crosscheck-url "$(CROSSCHECK_URL)" --crosschecked-at "$(CROSSCHECKED_AT)" --expected-area-km2 "$(EXPECTED_AREA_KM2)" $(if $(AREA_TOLERANCE_PCT),--area-tolerance-pct "$(AREA_TOLERANCE_PCT)") $(if $(filter true 1 yes,$(REPAIR_INVALID)),--repair-invalid)

prepare-city-boundary-review-from-receipt:
	@test -n "$(SOURCE_RECEIPT)" && test -n "$(AUTHORITY)" && test -n "$(DATASET_VERSION)" && test -n "$(CROSSCHECK_URL)" && test -n "$(CROSSCHECKED_AT)" && test -n "$(EXPECTED_AREA_KM2)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/prepare_city_boundary_review.py --city-id "$(ONBOARD_CITY)" --source-receipt "$(SOURCE_RECEIPT)" --authority "$(AUTHORITY)" --dataset-version "$(DATASET_VERSION)" --crosscheck-url "$(CROSSCHECK_URL)" --crosschecked-at "$(CROSSCHECKED_AT)" --expected-area-km2 "$(EXPECTED_AREA_KM2)" $(if $(AREA_TOLERANCE_PCT),--area-tolerance-pct "$(AREA_TOLERANCE_PCT)") $(if $(filter true 1 yes,$(REPAIR_INVALID)),--repair-invalid) $(if $(filter true 1 yes,$(REPLACE_BLOCKED_RECORD)),--replace-blocked-record)

build-city-boundary-crosscheck:
	@test -n "$(CANDIDATE_RECEIPT)" && test -n "$(REFERENCE_RECEIPT)" && test -n "$(COMPARED_AT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_city_boundary_crosscheck.py --city-id "$(ONBOARD_CITY)" --candidate-receipt "$(CANDIDATE_RECEIPT)" --reference-receipt "$(REFERENCE_RECEIPT)" --compared-at "$(COMPARED_AT)"

build-city-boundary-review-evidence:
	@test -n "$(LEGAL_REFERENCE_RECEIPT)" && test -n "$(GENERATED_AT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_city_boundary_review_evidence.py --city-id "$(ONBOARD_CITY)" --legal-reference-receipt "$(LEGAL_REFERENCE_RECEIPT)" --generated-at "$(GENERATED_AT)"

record-city-boundary-review:
	@test -n "$(REVIEW_TYPE)" && test -n "$(DECISION)" && test -n "$(REVIEWER)" && test -n "$(REVIEWED_AT)" && test -n "$(EVIDENCE)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/record_city_boundary_review.py --city-id "$(ONBOARD_CITY)" --review-type "$(REVIEW_TYPE)" --decision "$(DECISION)" --reviewer "$(REVIEWER)" --reviewed-at "$(REVIEWED_AT)" --evidence "$(EVIDENCE)"

finalize-city-boundary-promotion:
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/finalize_city_boundary_promotion.py --city-id "$(ONBOARD_CITY)"

promote-city-boundary:
	@test -n "$(REGISTERED_AT)" && test -n "$(REGISTERED_BY)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/promote_city_boundary.py --city-id "$(ONBOARD_CITY)" --registered-at "$(REGISTERED_AT)" --registered-by "$(REGISTERED_BY)"

validate-city-thermal-plan:
	@test -x "$(PYTHON_IN_VENV)" || (echo "Virtualenv is missing. Run 'make setup' first."; exit 1)
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_thermal_acquisition_plan.py --city-id "$(ONBOARD_CITY)"

activate-city-thermal-research:
	@test -n "$(START)" && test -n "$(END)" && test -n "$(REVIEWER)" && test -n "$(REVIEWED_AT)" && test -n "$(EVIDENCE)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/activate_city_thermal_research.py --city-id "$(ONBOARD_CITY)" --start "$(START)" --end "$(END)" --reviewer "$(REVIEWER)" --reviewed-at "$(REVIEWED_AT)" --evidence "$(EVIDENCE)"

build-city-thermal-inventory-requests:
	@test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_city_thermal_inventory_requests.py --city-id "$(ONBOARD_CITY)" --output "$(OUTPUT)"

fetch-city-thermal-inventory:
	@test -n "$(FETCHED_AT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/fetch_city_thermal_inventory.py --city-id "$(ONBOARD_CITY)" --fetched-at "$(FETCHED_AT)" $(if $(TIMEOUT_SECONDS),--timeout-seconds "$(TIMEOUT_SECONDS)")

prepare-city-thermal-replication:
	@test -n "$(REVIEWER)" && test -n "$(REVIEWED_AT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/prepare_city_thermal_replication.py --city-id "$(ONBOARD_CITY)" --reviewer "$(REVIEWER)" --reviewed-at "$(REVIEWED_AT)"

validate-city-thermal-replication:
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_city_thermal_replication.py --city-id "$(ONBOARD_CITY)"

compare-city-thermal-replication:
	@test -n "$(METADATA)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/compare_city_thermal_replication.py --city-id "$(CITY)" --replication-metadata "$(METADATA)"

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
	@test -n "$(LANDSAT_INVENTORY)" && test -n "$(OUTPUT)" && test -n "$(SCENE_IDS)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_landsat_composite.py --inventory "$(LANDSAT_INVENTORY)" --boundary "$(CITY_BOUNDARY)" --city-id "$(CITY)" --output-dir "$(OUTPUT)" $(foreach scene,$(SCENE_IDS),--scene-id "$(scene)")

diagnose-city-landsat-coverage:
	@test -n "$(LANDSAT_INVENTORY)" && test -n "$(SCENE_ID)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/diagnose_landsat_coverage.py --inventory "$(LANDSAT_INVENTORY)" --scene-id "$(SCENE_ID)" --boundary "$(CITY_BOUNDARY)" --output "$(OUTPUT)"

scan-city-landsat-windows:
	@test -n "$(LANDSAT_INVENTORY)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/scan_landsat_acquisition_windows.py --inventory "$(LANDSAT_INVENTORY)" --boundary "$(CITY_BOUNDARY)" --output "$(OUTPUT)"

process-city-landsat-candidate:
	@test -n "$(LANDSAT_INVENTORY)" && test -n "$(SCENE_ID)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/process_landsat_surface_temperature.py --inventory "$(LANDSAT_INVENTORY)" --scene-id "$(SCENE_ID)" --boundary "$(CITY_BOUNDARY)" --city-id "$(CITY)" --output-dir "$(OUTPUT)" $(if $(PLANETARY_COMPUTER),--planetary-computer,)

validate-city-thermal-candidate:
	@test -n "$(METADATA)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_thermal_candidate.py --city-id "$(CITY)" --metadata "$(METADATA)"

prepare-city-thermal-candidate-review:
	@test -n "$(METADATA)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/prepare_thermal_candidate_review.py --city-id "$(CITY)" --candidate-metadata "$(METADATA)" --output "$(OUTPUT)"

validate-city-thermal-candidate-review:
	@test -n "$(DOSSIER)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_thermal_candidate_review.py --city-id "$(CITY)" --dossier "$(DOSSIER)"

promote-city-thermal-candidate:
	@test -n "$(PROMOTED_BY)" && test -n "$(PROMOTED_AT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/promote_thermal_candidate.py --city-id "$(CITY)" --promoted-by "$(PROMOTED_BY)" --promoted-at "$(PROMOTED_AT)"

validate-city-thermal-promotion:
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_thermal_promotion.py --city-id "$(CITY)"

plan-city-ecostress-acquisition:
	@test -n "$(CITY)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/plan_ecostress_acquisition.py --city-id "$(CITY)" --output "$(OUTPUT)"

validate-city-ecostress-acquisition:
	@test -n "$(CITY)" && test -n "$(SELECTION)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_ecostress_acquisition.py --city-id "$(CITY)" --selection-plan "$(SELECTION)"

download-city-ecostress-assets:
	@test -n "$(CITY)" && test -n "$(SELECTION)" && test -n "$(OVERPASS_INDEX)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/download_ecostress_assets.py --city-id "$(CITY)" --selection-plan "$(SELECTION)" --overpass-index "$(OVERPASS_INDEX)" --output-dir "$(OUTPUT)/raw" --manifest-output "$(OUTPUT)/download_manifest.json"

process-city-ecostress-candidate:
	@test -n "$(RAW)" && test -n "$(MANIFEST)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/process_ecostress_candidate.py --raw-dir "$(RAW)" --download-manifest "$(MANIFEST)" --boundary "data/cities/$(CITY)/boundary/municipal_boundary.geojson" --city-id "$(CITY)" --output-dir "$(OUTPUT)"

compare-city-independent-thermal:
	@test -n "$(CITY)" && test -n "$(REFERENCES)" && test -n "$(INDEPENDENTS)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/compare_city_independent_thermal.py --city-id "$(CITY)" $(foreach item,$(REFERENCES),--reference-metadata "$(item)") $(foreach item,$(INDEPENDENTS),--independent-metadata "$(item)") --output "$(OUTPUT)"

fetch-city-thermal-weather-context:
	@test -n "$(CITY)" && test -n "$(START)" && test -n "$(END)" && test -n "$(FETCHED_AT)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/fetch_city_thermal_weather_context.py --city-id "$(CITY)" --start "$(START)" --end "$(END)" --fetched-at "$(FETCHED_AT)" --output "$(OUTPUT)"

prepare-city-independent-sensor-review:
	@test -n "$(CITY)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/prepare_independent_sensor_review.py --city-id "$(CITY)"

validate-city-independent-sensor-review:
	@test -n "$(CITY)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_independent_sensor_review.py --city-id "$(CITY)"

build-city-independent-sensor-review-packet:
	@test -n "$(CITY)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_independent_sensor_review_packet.py --city-id "$(CITY)"

validate-city-independent-sensor-review-packet:
	@test -n "$(CITY)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_independent_sensor_review_packet.py --city-id "$(CITY)"

record-city-independent-sensor-review:
	@test -n "$(CITY)" && test -n "$(REVIEW_TYPE)" && test -n "$(DECISION)" && test -n "$(REVIEWER)" && test -n "$(REVIEWED_AT)" && test -n "$(EVIDENCE)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/record_independent_sensor_review.py --city-id "$(CITY)" --review-type "$(REVIEW_TYPE)" --decision "$(DECISION)" --reviewer "$(REVIEWER)" --reviewed-at "$(REVIEWED_AT)" --evidence "$(EVIDENCE)"

build-city-scoped-spectral-preflight:
	@test -n "$(CITY)" && test -n "$(CANDIDATE_METADATA)" && test -n "$(SENSITIVITY_REPORT)" && test -n "$(PERSISTENCE_REPORT)" && test -n "$(OUTPUT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/build_scoped_spectral_preflight.py --city-id "$(CITY)" --candidate-metadata "$(CANDIDATE_METADATA)" --sensitivity-report "$(SENSITIVITY_REPORT)" --persistence-report "$(PERSISTENCE_REPORT)" --output "$(OUTPUT)"

validate-city-scoped-spectral-preflight:
	@test -n "$(CITY)" && test -n "$(REPORT)"
	PYTHONPATH=. $(PYTHON_IN_VENV) scripts/validate_scoped_spectral_preflight.py --city-id "$(CITY)" --report "$(REPORT)"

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
