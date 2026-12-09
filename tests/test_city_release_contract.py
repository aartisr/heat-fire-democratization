from pathlib import Path

from core.city_release_contract import validate_all_city_release_states, validate_city_release_state


ROOT = Path(__file__).parents[1]


def test_every_catalog_city_obeys_one_release_state_contract():
    result = validate_all_city_release_states(ROOT)
    assert result["valid"] is True, result["errors"]
    assert result["cityCount"] == 7


def test_bengaluru_is_thermal_only_and_cannot_leak_staged_graph_candidates():
    result = validate_city_release_state(ROOT, "bangalore")
    assert result["mode"] == "thermal_only"
    assert result["capabilities"] == {"boundary": True, "thermal": True, "spectral": False, "actionReadiness": False}
