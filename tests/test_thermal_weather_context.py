from pathlib import Path

from core.thermal_weather_context import observation_context, resolve_power_context_receipt


ROOT = Path(__file__).parents[1]
RECEIPT = ROOT / "data/cities/bengaluru/thermal/provider_responses/nasa-power-20260324-20260407_receipt.json"


def test_nasa_power_context_is_checksum_bound_and_hour_aligned():
    context = observation_context(ROOT, RECEIPT, "2026-04-07T12:26:24.222Z")
    assert set(context) == {"T2M", "ALLSKY_SFC_SW_DWN", "CLOUD_AMT", "PRECTOTCORR"}
    assert context["ALLSKY_SFC_SW_DWN"] == 76.78


def test_weather_receipt_resolution_is_city_scoped_and_observation_driven():
    resolved = resolve_power_context_receipt(
        ROOT,
        "bengaluru-india",
        ["2026-03-24T05:18:00Z", "2026-04-07T12:26:24.222Z"],
    )
    assert resolved == RECEIPT
