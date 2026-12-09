from core.ecostress_selection import select_ecostress_overpasses


def granule(granule_id: str, captured_at: str) -> dict[str, str]:
    return {"producer_granule_id": granule_id, "time_start": captured_at}


def test_selection_prefers_paired_tiles_before_a_closer_partial_overpass() -> None:
    selected = select_ecostress_overpasses([
        granule("ECO_L2T_LSTE_1_001_43PGQ_20260401T010000_X", "2026-04-01T01:00:00Z"),
        granule("ECO_L2T_LSTE_2_001_43PGQ_20260402T010000_X", "2026-04-02T01:00:00Z"),
        granule("ECO_L2T_LSTE_2_001_43PHQ_20260402T010000_X", "2026-04-02T01:00:00Z"),
    ], "2026-04-01T00:00:00Z", max_overpasses=1)

    assert selected[0]["capturedAt"] == "2026-04-02T01:00:00Z"
    assert selected[0]["tileIds"] == ["43PGQ", "43PHQ"]
    assert selected[0]["coverageStatus"] == "candidate_pair_requires_boundary_qa"
