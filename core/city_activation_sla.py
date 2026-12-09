"""User-facing activation SLA, separate from scientific release readiness."""

from __future__ import annotations

from typing import Any


def build_city_activation_sla(
    *,
    profile_ready: bool,
    jurisdiction_ready: bool,
    boundary_ready: bool,
    thermal_ready: bool,
    full_study_ready: bool,
) -> dict[str, Any]:
    """Describe the sub-30-minute interactive path without weakening release gates."""
    activated = profile_ready and jurisdiction_ready and boundary_ready
    milestones = [
        {
            "id": "workspace",
            "label": "City workspace",
            "status": "ready" if profile_ready else "waiting",
            "targetMinutes": 2,
            "detail": "Canonical identity and a city-scoped workspace are available.",
        },
        {
            "id": "scope-and-boundary",
            "label": "Scope and boundary map",
            "status": "ready" if jurisdiction_ready and boundary_ready else "waiting",
            "targetMinutes": 20,
            "detail": "A legal study scope and structurally valid boundary unlock the map workspace.",
        },
        {
            "id": "thermal-evidence",
            "label": "Thermal evidence",
            "status": "ready" if thermal_ready else "background",
            "targetMinutes": None,
            "detail": "Source acquisition, QA, and processing continue without blocking workspace use.",
        },
        {
            "id": "full-study-release",
            "label": "Full study release",
            "status": "ready" if full_study_ready else "review_required",
            "targetMinutes": None,
            "detail": "Scientific and local review remain explicit release gates, not loading steps.",
        },
    ]
    return {
        "contractVersion": 1,
        "targetMinutes": 30,
        "scope": "interactive_city_workspace",
        "status": "activated" if activated else "waiting_for_scope_or_boundary",
        "achieved": activated,
        "milestones": milestones,
        "excludedFromSla": [
            "external provider availability and downloads",
            "scientific or local-domain review turnaround",
            "full-study evidence promotion",
        ],
        "promise": (
            "Users can enter a city-scoped boundary workspace within 30 minutes when identity, legal scope, and a valid boundary are supplied."
        ),
    }
