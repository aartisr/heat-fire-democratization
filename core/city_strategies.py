from __future__ import annotations

from dataclasses import dataclass
from uuid import uuid4
from typing import Literal

PlanningMode = Literal["best_under_budget", "evidence_first", "benchmark_share", "whole_city_benchmark"]
PLANNING_MODES: tuple[PlanningMode, ...] = (
    "best_under_budget",
    "evidence_first",
    "benchmark_share",
    "whole_city_benchmark",
)

@dataclass(frozen=True)
class PlanningStrategySpec:
    id: str
    benchmark_source_id: str
    allocation_method_label: str
    benchmark_explanation: str
    summary_template: str


DEFAULT_STRATEGY = PlanningStrategySpec(
    id="benchmark-share",
    benchmark_source_id="la-cool-communities-1997",
    allocation_method_label="Inverse-rank benchmark-share allocation using repository comparative sources; not a validated procurement optimizer.",
    benchmark_explanation="Coverage is measured against the repository's coarse whole-city benchmark, not a city-specific exhaustive mitigation estimate.",
    summary_template="Scenario for {city_name}: deploy the full ${budget_usd:,.0f} budget against the intervention ordering described by the real comparative sources stored in this repository.",
)


def resolve_planning_strategy(city_id: str | None) -> PlanningStrategySpec:
    """Return a capability-safe strategy independent of city identity.

    City-specific strategies should be registered as data-backed strategy
    profiles, not selected by a city-name conditional. Until such a profile is
    registered, every city uses the transparent comparative benchmark strategy.
    """
    return DEFAULT_STRATEGY


def cost_source_by_id(cost_sources: list[dict[str, object]], source_id: str) -> dict[str, object] | None:
    for source in cost_sources:
        if str(source.get("id")) == source_id:
            return source
    return None


def planning_mode_label(mode: PlanningMode) -> str:
    if mode == "best_under_budget":
        return "Best under budget"
    if mode == "evidence_first":
        return "Evidence first"
    if mode == "benchmark_share":
        return "Benchmark share"
    if mode == "whole_city_benchmark":
        return "Whole-city benchmark"
    return mode.replace("_", " ").title()


def normalize_planning_mode(value: str | None) -> PlanningMode:
    normalized = (value or "").strip().lower().replace("-", "_")
    if normalized in PLANNING_MODES:
        return normalized  # type: ignore[return-value]
    return "best_under_budget"


import math

_UNIT_COST_STATUSES: frozenset[str] = frozenset({"seed_public_estimate", "verified_unit_cost"})


def _is_unit_cost_status(status: object) -> bool:
    return str(status or "") in _UNIT_COST_STATUSES


def _estimated_program_cost_usd(item: dict[str, object]) -> int | None:
    unit_cost = item.get("unitCostUsd")
    target_quantity = item.get("targetQuantity")
    if not isinstance(unit_cost, (int, float)) or not isinstance(target_quantity, (int, float)):
        return None
    if int(unit_cost or 0) <= 0 or int(target_quantity or 0) <= 0:
        return None
    return int(unit_cost) * int(target_quantity)


def _action_allocation_cost_usd(item: dict[str, object]) -> int | None:
    program_cost = _estimated_program_cost_usd(item)
    if program_cost is not None:
        return program_cost
    unit_cost = item.get("unitCostUsd")
    if not isinstance(unit_cost, (int, float)):
        return None
    if int(unit_cost or 0) <= 0:
        return None
    return int(unit_cost)


def _verified_actions(
    budget_usd: int,
    interventions: list[dict[str, object]],
    *,
    allocation_method_label: str,
) -> tuple[list[dict[str, object]], int]:
    remaining_budget = budget_usd
    actions: list[dict[str, object]] = []
    verified = sorted(
        [
            item
            for item in interventions
            if _is_unit_cost_status(item.get("costStatus"))
            and isinstance(item.get("unitCostUsd"), (int, float))
            and int(item.get("unitCostUsd", 0) or 0) > 0
        ],
        key=lambda item: (
            int(item.get("priorityRank", 9999) or 9999),
            int(_action_allocation_cost_usd(item) or 0),
            str(item.get("name", "")),
        ),
    )
    for item in verified:
        allocation_cost = _action_allocation_cost_usd(item)
        if allocation_cost is None or allocation_cost <= 0 or allocation_cost > remaining_budget:
            continue
        unit_cost = int(item.get("unitCostUsd", 0) or 0)
        estimated_program_cost = _estimated_program_cost_usd(item)
        actions.append(
            {
                "interventionId": str(item.get("id")),
                "name": str(item.get("name")),
                "category": str(item.get("category")),
                "measurementUnit": str(item.get("measurementUnit")) if item.get("measurementUnit") is not None else None,
                "costStatus": str(item.get("costStatus")),
                "priorityRank": int(item.get("priorityRank")) if item.get("priorityRank") is not None else None,
                "targetQuantity": int(item.get("targetQuantity")) if item.get("targetQuantity") is not None else None,
                "unitCostUsd": int(item.get("unitCostUsd")) if item.get("unitCostUsd") is not None else None,
                "estimatedProgramCostUsd": estimated_program_cost,
                "allocatedBudgetUsd": allocation_cost,
                "allocationBasis": (
                    f"{allocation_method_label} One seed-costed project funded at ${allocation_cost:,.0f}."
                    if estimated_program_cost is None
                    else (
                        f"{allocation_method_label} One seed-costed program funded at ${allocation_cost:,.0f} "
                        f"from a ${unit_cost:,.0f} seed public unit estimate and {int(item.get('targetQuantity') or 0):,} planned unit(s)."
                    )
                ),
                "rationale": str(item.get("sourceNote")),
            }
        )
        remaining_budget -= allocation_cost
    return actions, remaining_budget


def _verified_action_candidates(interventions: list[dict[str, object]]) -> list[dict[str, object]]:
    return sorted(
        [
            item
            for item in interventions
            if _is_unit_cost_status(item.get("costStatus"))
            and isinstance(item.get("unitCostUsd"), (int, float))
            and int(item.get("unitCostUsd", 0) or 0) > 0
        ],
        key=lambda item: (
            int(item.get("priorityRank", 9999) or 9999),
            int(item.get("unitCostUsd", 0) or 0),
            str(item.get("name", "")),
        ),
    )


def _solve_exact_mitm(costs: list[int], utilities: list[int], max_budget: int) -> list[int]:
    """Exact meet-in-the-middle 0-1 knapsack for up to 22 items regardless of dollar magnitude."""
    from bisect import bisect_right

    n = len(costs)
    mid = n // 2

    def enumerate_subsets(start: int, end: int) -> list[tuple[int, int, int]]:
        subsets: list[tuple[int, int, int]] = [(0, 0, 0)]
        for offset, idx in enumerate(range(start, end)):
            c = costs[idx]
            u = utilities[idx]
            bit = 1 << offset
            next_items: list[tuple[int, int, int]] = []
            for sc, su, mask in subsets:
                nc = sc + c
                if nc <= max_budget:
                    next_items.append((nc, su + u, mask | bit))
            subsets.extend(next_items)
        return subsets

    left = enumerate_subsets(0, mid)
    right = enumerate_subsets(mid, n)
    right.sort(key=lambda item: (item[0], -item[1]))

    # Prune dominated entries in right half so utilities strictly increase with cost
    pruned_costs: list[int] = []
    pruned_utils: list[int] = []
    pruned_masks: list[int] = []
    best_u = -1
    for rc, ru, rmask in right:
        if ru > best_u:
            if pruned_costs and pruned_costs[-1] == rc:
                pruned_utils[-1] = ru
                pruned_masks[-1] = rmask
            else:
                pruned_costs.append(rc)
                pruned_utils.append(ru)
                pruned_masks.append(rmask)
            best_u = ru

    best_total_u = -1
    best_left_mask = 0
    best_right_mask = 0
    for lc, lu, lmask in left:
        rem = max_budget - lc
        pos = bisect_right(pruned_costs, rem) - 1
        if pos >= 0:
            total_u = lu + pruned_utils[pos]
            if total_u > best_total_u:
                best_total_u = total_u
                best_left_mask = lmask
                best_right_mask = pruned_masks[pos]

    chosen: list[int] = []
    for i in range(mid):
        if best_left_mask & (1 << i):
            chosen.append(i)
    for j in range(n - mid):
        if best_right_mask & (1 << j):
            chosen.append(mid + j)
    return chosen


def _solve_bounded_dp(costs: list[int], utilities: list[int], max_budget: int, *, max_slots: int = 10_000) -> list[int]:
    """Memory- and time-bounded 1D knapsack solver using GCD reduction + adaptive quantization."""
    if not costs or max_budget <= 0:
        return []
    if len(costs) <= 22:
        return _solve_exact_mitm(costs, utilities, max_budget)

    cost_gcd = math.gcd(*costs)
    budget_units = max_budget // cost_gcd
    norm_costs = [c // cost_gcd for c in costs]

    if budget_units > max_slots:
        step = max(1, math.ceil(budget_units / max_slots))
        slot_cap = budget_units // step
        slot_costs = [max(1, math.ceil(c / step)) for c in norm_costs]
    else:
        slot_cap = budget_units
        slot_costs = norm_costs

    dp = [0] * (slot_cap + 1)
    picks: list[int] = [0] * (slot_cap + 1)
    for idx, (c, u) in enumerate(zip(slot_costs, utilities)):
        if c > slot_cap:
            continue
        bit = 1 << idx
        for cap in range(slot_cap, c - 1, -1):
            cand = dp[cap - c] + u
            if cand > dp[cap]:
                dp[cap] = cand
                picks[cap] = picks[cap - c] | bit

    best_mask = picks[slot_cap]
    chosen = [i for i in range(len(costs)) if best_mask & (1 << i)]
    # Enforce strict exact budget cap in case quantization rounded boundary cases
    while sum(costs[i] for i in chosen) > max_budget and chosen:
        chosen.pop()
    return chosen


def _optimized_verified_actions(
    budget_usd: int,
    interventions: list[dict[str, object]],
    *,
    allocation_method_label: str,
) -> tuple[list[dict[str, object]], int]:
    candidates = _verified_action_candidates(interventions)
    if not candidates or budget_usd <= 0:
        return [], budget_usd

    max_budget = int(budget_usd)
    entries: list[tuple[int, float, dict[str, object]]] = []
    for item in candidates:
        allocation_cost = _action_allocation_cost_usd(item)
        if allocation_cost is None or allocation_cost <= 0 or allocation_cost > max_budget:
            continue
        priority_rank = int(item.get("priorityRank", 9999) or 9999)
        utility = 100.0 / max(1.0, float(priority_rank))
        if item.get("targetQuantity") is not None and _estimated_program_cost_usd(item) is not None:
            utility += min(25.0, float(item.get("targetQuantity", 0) or 0) / 50.0)
        entries.append((allocation_cost, utility, item))

    if not entries:
        return [], budget_usd

    scaled_utilities = [int(round(utility * 1000)) for _, utility, _ in entries]
    costs = [cost for cost, _, _ in entries]
    chosen_indices = _solve_bounded_dp(costs, scaled_utilities, max_budget)

    chosen: list[dict[str, object]] = []
    remaining_budget = budget_usd
    for index in chosen_indices:
        item = entries[index][2]
        allocation_cost = _action_allocation_cost_usd(item)
        if allocation_cost is None or allocation_cost <= 0 or allocation_cost > remaining_budget:
            continue
        chosen.append(
            {
                "interventionId": str(item.get("id")),
                "name": str(item.get("name")),
                "category": str(item.get("category")),
                "measurementUnit": str(item.get("measurementUnit")) if item.get("measurementUnit") is not None else None,
                "costStatus": str(item.get("costStatus")),
                "priorityRank": int(item.get("priorityRank")) if item.get("priorityRank") is not None else None,
                "targetQuantity": int(item.get("targetQuantity")) if item.get("targetQuantity") is not None else None,
                "unitCostUsd": int(item.get("unitCostUsd")) if item.get("unitCostUsd") is not None else None,
                "estimatedProgramCostUsd": _estimated_program_cost_usd(item),
                "allocatedBudgetUsd": allocation_cost,
                "allocationBasis": (
                    f"{allocation_method_label} Bounded exact knapsack optimizer selected this seed-costed action at ${allocation_cost:,.0f} "
                    "because it maximized ranking-weighted value within the available budget."
                ),
                "rationale": str(item.get("sourceNote")),
            }
        )
        remaining_budget -= allocation_cost
    return chosen, remaining_budget


def _ranked_actions(
    budget_usd: int,
    interventions: list[dict[str, object]],
    *,
    allocation_method_label: str,
    include_verified_unit_cost: bool = False,
) -> list[dict[str, object]]:
    actions: list[dict[str, object]] = []
    ranked = sorted(
        [
            item
            for item in interventions
            if item.get("priorityRank") is not None
            and (
                item.get("costStatus") == "ranking_only"
                or (include_verified_unit_cost and _is_unit_cost_status(item.get("costStatus")))
            )
        ],
        key=lambda item: int(item.get("priorityRank", 9999)),
    )
    # Use the same inverse-rank weights both to normalize and to allocate.
    # The previous implementation normalized by list position but allocated by
    # priority rank, which could strand most of the budget (for example, a
    # single rank-8 action received only one eighth of the available budget).
    weights = [1 / max(1, int(item.get("priorityRank", 1) or 1)) for item in ranked]
    total_weight = sum(weights) or 1.0
    allocations = [int(budget_usd * (weight / total_weight)) for weight in weights]
    # Keep the budget ledger exact. Rounding remainder goes to the highest
    # ranked envelope; it remains explicitly provisional unless it has a
    # verified unit cost.
    if allocations:
        allocations[0] += max(0, budget_usd - sum(allocations))
    for item, allocated_budget in zip(ranked, allocations):
        rank = int(item.get("priorityRank")) if item.get("priorityRank") is not None else None
        actions.append(
            {
                "interventionId": str(item.get("id")),
                "name": str(item.get("name")),
                "category": str(item.get("category")),
                "measurementUnit": str(item.get("measurementUnit")) if item.get("measurementUnit") is not None else None,
                "costStatus": str(item.get("costStatus")),
                "priorityRank": rank,
                "targetQuantity": int(item.get("targetQuantity")) if item.get("targetQuantity") is not None else None,
                "unitCostUsd": int(item.get("unitCostUsd")) if item.get("unitCostUsd") is not None else None,
                "estimatedProgramCostUsd": _estimated_program_cost_usd(item),
                "allocatedBudgetUsd": allocated_budget,
                "allocationBasis": allocation_method_label,
                "rationale": str(item.get("sourceNote")),
            }
        )
    return actions


def _attach_ranking_metadata(
    actions: list[dict[str, object]],
    interventions: list[dict[str, object]],
) -> list[dict[str, object]]:
    """Expose the ranking without disguising it as an effect estimate.

    The catalog's priorityRank is comparative source evidence. It is not a
    measured temperature reduction, causal effect, or site-suitability score.
    Keeping that distinction in the response makes the ranking auditable and
    prevents downstream clients from inventing scientific precision.
    """
    catalog_by_id = {str(item.get("id")): item for item in interventions}
    ranked_catalog = sorted(
        [item for item in interventions if item.get("priorityRank") is not None],
        key=lambda item: (int(item.get("priorityRank", 9999) or 9999), str(item.get("name", ""))),
    )
    max_rank = max((int(item.get("priorityRank", 1) or 1) for item in ranked_catalog), default=1)
    for action in actions:
        source = catalog_by_id.get(str(action.get("interventionId")), {})
        rank = action.get("priorityRank")
        if rank is None:
            action.update({
                "rankingScore": None,
                "rankingMethod": "Macro benchmark only; no comparative action rank is claimed.",
                "evidenceBasis": "coarse_benchmark",
                "uncertaintyLevel": "very_high",
            })
            continue
        rank_value = int(rank)
        score = 100.0 if max_rank <= 1 else 100.0 - (70.0 * ((rank_value - 1) / max(1, max_rank - 1)))
        cost_status = str(source.get("costStatus", action.get("costStatus", "ranking_only")))
        action.update({
            "rankingScore": round(max(30.0, min(100.0, score)), 1),
            "rankingMethod": "Comparative priority rank from the cited source trail; not a causal effect or predicted temperature reduction.",
            "evidenceBasis": "comparative_source_with_public_cost_anchor" if _is_unit_cost_status(cost_status) else "comparative_source",
            "uncertaintyLevel": "high" if cost_status == "ranking_only" else "moderate_for_cost_only",
        })
    return actions


def _whole_city_benchmark_actions(
    budget_usd: int,
    interventions: list[dict[str, object]],
    *,
    allocation_method_label: str,
) -> list[dict[str, object]]:
    benchmark = next((item for item in interventions if str(item.get("id")) == "whole-city-cooling-package"), None)
    if not isinstance(benchmark, dict):
        return []
    return [
        {
            "interventionId": str(benchmark.get("id")),
            "name": str(benchmark.get("name")),
            "category": str(benchmark.get("category")),
            "measurementUnit": str(benchmark.get("measurementUnit")) if benchmark.get("measurementUnit") is not None else None,
            "costStatus": str(benchmark.get("costStatus")),
            "priorityRank": None,
            "targetQuantity": 1,
            "unitCostUsd": int(benchmark.get("unitCostUsd")) if benchmark.get("unitCostUsd") is not None else None,
            "estimatedProgramCostUsd": _estimated_program_cost_usd(benchmark),
            "allocatedBudgetUsd": budget_usd,
            "allocationBasis": allocation_method_label,
            "rationale": str(benchmark.get("sourceNote")),
        }
    ]


def recommended_actions(
    budget_usd: int,
    interventions: list[dict[str, object]],
    *,
    allocation_method_label: str,
    planning_mode: PlanningMode,
) -> list[dict[str, object]]:
    actions: list[dict[str, object]]
    if planning_mode == "whole_city_benchmark":
        actions = _whole_city_benchmark_actions(
            budget_usd,
            interventions,
            allocation_method_label=allocation_method_label,
        )
    elif planning_mode == "benchmark_share":
        actions = _ranked_actions(
            budget_usd,
            interventions,
            allocation_method_label=allocation_method_label,
            include_verified_unit_cost=True,
        )
    else:
        if planning_mode == "best_under_budget":
            verified_actions, remaining_budget = _optimized_verified_actions(
                budget_usd,
                interventions,
                allocation_method_label=allocation_method_label,
            )
        else:
            verified_actions, remaining_budget = _verified_actions(
                budget_usd,
                interventions,
                allocation_method_label=allocation_method_label,
            )

        if planning_mode == "evidence_first":
            actions = verified_actions if verified_actions else _ranked_actions(
                budget_usd,
                interventions,
                allocation_method_label=f"{allocation_method_label} No verified unit-cost projects are loaded yet, so the planner fell back to ranked comparative evidence.",
            )
        else:
            ranked_actions = _ranked_actions(
                remaining_budget,
                interventions,
                allocation_method_label=(
                    f"{allocation_method_label} Remaining budget after verified unit-cost projects is distributed across ranked comparative actions."
                    if verified_actions
                    else f"{allocation_method_label} No verified unit-cost projects are loaded yet, so the planner fell back to ranked comparative evidence."
                ),
            )
            actions = verified_actions + ranked_actions
    return _attach_ranking_metadata(actions, interventions)


def allocation_summary(budget_usd: int, actions: list[dict[str, object]], *, allocation_method_label: str) -> dict[str, object]:
    total_allocated = sum(
        int(action.get("allocatedBudgetUsd", 0) or 0)
        for action in actions
        if isinstance(action, dict)
    )
    unallocated = max(0, budget_usd - total_allocated)
    coverage = (total_allocated / budget_usd) if budget_usd > 0 else 0.0
    return {
        "totalAllocatedBudgetUsd": total_allocated,
        "unallocatedBudgetUsd": unallocated,
        "allocationCoveragePct": round(coverage, 4),
        "allocationMethod": allocation_method_label,
    }


def evidence_summary(actions: list[dict[str, object]], *, evidence_context: dict[str, object] | None = None) -> dict[str, object]:
    verified = 0
    ranking_only = 0
    benchmark_only = 0
    for action in actions:
        if not isinstance(action, dict):
            continue
        status = str(action.get("costStatus", ""))
        if _is_unit_cost_status(status):
            verified += 1
        elif status == "ranking_only":
            ranking_only += 1
        elif status == "benchmark_only":
            benchmark_only += 1
    if verified > 0:
        readiness_label = "Partially costable"
        explanation = "At least one recommended action has a seed public unit-cost estimate, but the scenario still depends partly on non-unit-cost evidence."
    elif ranking_only > 0 or benchmark_only > 0:
        readiness_label = "Benchmark only"
        explanation = "This scenario is driven by comparative or benchmark evidence, not a validated intervention unit-cost table."
    else:
        readiness_label = "No evidence"
        explanation = "This scenario does not yet have structured intervention evidence attached."
    summary = {
        "verifiedUnitCostCount": verified,
        "rankingOnlyCount": ranking_only,
        "benchmarkOnlyCount": benchmark_only,
        "readinessLabel": readiness_label,
        "explanation": explanation,
    }
    if evidence_context is not None:
        city_name = str(evidence_context.get("cityName", "This city"))
        release_stage = str(evidence_context.get("releaseStage", "upload_first"))
        action_ready = bool(evidence_context.get("actionReadiness", False))
        limitations = [str(item) for item in evidence_context.get("limitations", []) if isinstance(item, str)]
        summary.update({
            "recommendationStatus": "evidence_anchored_planning_proxy" if release_stage == "bundled" and action_ready else "review_required" if release_stage == "validated_review" else "not_releasable",
            "evidenceScope": str(evidence_context.get("evidenceScope", "upload_first")),
            "truthStatus": str(evidence_context.get("truthStatus", "unknown")),
            "limitations": limitations,
            "plainLanguage": (
                f"{city_name} has registered evidence that can guide where to investigate and which intervention types to compare. "
                "The ranked actions are planning proxies, not guaranteed temperature reductions, health outcomes, or approved projects."
                if release_stage == "bundled" and action_ready
                else f"{city_name} does not yet have enough promoted evidence for city-specific recommendations. These outputs are review material, not decisions."
            ),
        })
    return summary


def confidence_score(actions: list[dict[str, object]], *, planning_mode: PlanningMode, benchmark_cost: int | None) -> float | None:
    if not actions:
        return None
    total_allocated = sum(int(action.get("allocatedBudgetUsd", 0) or 0) for action in actions if isinstance(action, dict))
    if total_allocated <= 0:
        return 0.2
    verified_allocated = sum(
        int(action.get("allocatedBudgetUsd", 0) or 0)
        for action in actions
        if isinstance(action, dict) and _is_unit_cost_status(action.get("costStatus"))
    )
    benchmark_allocated = sum(
        int(action.get("allocatedBudgetUsd", 0) or 0)
        for action in actions
        if isinstance(action, dict) and str(action.get("costStatus")) == "benchmark_only"
    )
    verified_share = verified_allocated / total_allocated
    benchmark_share = benchmark_allocated / total_allocated
    score = 0.22
    if planning_mode == "whole_city_benchmark":
        score = 0.38
    elif planning_mode == "benchmark_share":
        score = 0.3
    elif planning_mode == "evidence_first":
        score = 0.48
    elif planning_mode == "best_under_budget":
        score = 0.42
    score += verified_share * 0.4
    score += benchmark_share * 0.08
    if benchmark_cost and benchmark_cost > 0:
        score += 0.05
    return round(min(score, 0.95), 2)


def heat_reduction_proxy_c(actions: list[dict[str, object]], *, planning_mode: PlanningMode) -> float | None:
    if not actions:
        return None
    total_allocated = sum(int(action.get("allocatedBudgetUsd", 0) or 0) for action in actions if isinstance(action, dict))
    if total_allocated <= 0:
        return 0.0
    verified_allocated = sum(
        int(action.get("allocatedBudgetUsd", 0) or 0)
        for action in actions
        if isinstance(action, dict) and _is_unit_cost_status(action.get("costStatus"))
    )
    weighted_actions = []
    for index, action in enumerate(actions, start=1):
        if not isinstance(action, dict):
            continue
        budget = int(action.get("allocatedBudgetUsd", 0) or 0)
        if budget <= 0:
            continue
        status = str(action.get("costStatus"))
        evidence_weight = 1.0 if _is_unit_cost_status(status) else 0.68 if status == "ranking_only" else 0.45
        category = str(action.get("category", "")).lower()
        layer_weight = 1.0 if any(token in category for token in ("tree", "forest", "green", "plant")) else 0.92 if "shade" in category else 0.84 if "roof" in category or "surface" in category else 0.72
        priority_rank = int(action.get("priorityRank") or index)
        priority_weight = max(0.35, 1 - ((priority_rank - 1) / max(1, len(actions) - 1)))
        budget_weight = min(1.0, 0.25 + (budget / max(1, total_allocated)))
        weighted_actions.append(evidence_weight * layer_weight * priority_weight * budget_weight)
    structural_gain = 0.12
    if planning_mode == "best_under_budget":
        structural_gain = 0.18
    elif planning_mode == "evidence_first":
        structural_gain = 0.20
    elif planning_mode == "benchmark_share":
        structural_gain = 0.14
    elif planning_mode == "whole_city_benchmark":
        structural_gain = 0.10
    weighted_sum = sum(weighted_actions)
    verified_share = verified_allocated / total_allocated if total_allocated > 0 else 0.0
    proxy = structural_gain * (0.8 + weighted_sum)
    proxy += verified_share * 0.6
    proxy += min(0.35, total_allocated / 1_500_000)
    return round(min(proxy, 4.0), 2)


def equity_score_proxy(actions: list[dict[str, object]], *, planning_mode: PlanningMode) -> float | None:
    if not actions:
        return None
    total_allocated = sum(int(action.get("allocatedBudgetUsd", 0) or 0) for action in actions if isinstance(action, dict))
    if total_allocated <= 0:
        return 0.0
    scored_actions = []
    for index, action in enumerate(actions, start=1):
        if not isinstance(action, dict):
            continue
        budget = int(action.get("allocatedBudgetUsd", 0) or 0)
        if budget <= 0:
            continue
        name = f"{action.get('name', '')} {action.get('category', '')}".lower()
        equity_weight = 1.0
        if any(token in name for token in ("school", "transit", "shade", "tree", "curb", "park")):
            equity_weight = 1.15
        if any(token in name for token in ("benchmark", "whole-city")):
            equity_weight = 0.9
        status = str(action.get("costStatus"))
        evidence_weight = 1.0 if _is_unit_cost_status(status) else 0.88 if status == "ranking_only" else 0.76
        priority_rank = int(action.get("priorityRank") or index)
        priority_weight = max(0.5, 1 - ((priority_rank - 1) / max(1, len(actions))))
        scored_actions.append(equity_weight * evidence_weight * priority_weight * (budget / total_allocated))
    planning_weight = {
        "best_under_budget": 0.86,
        "evidence_first": 0.92,
        "benchmark_share": 0.74,
        "whole_city_benchmark": 0.68,
    }.get(planning_mode, 0.8)
    proxy = planning_weight * (0.4 + sum(scored_actions))
    return round(min(proxy, 1.0), 2)


def exhaustive_estimate_summary(
    actions: list[dict[str, object]],
    interventions: list[dict[str, object]],
) -> dict[str, object]:
    verified_rows = [
        item
        for item in interventions
        if _is_unit_cost_status(item.get("costStatus"))
        and isinstance(item.get("unitCostUsd"), (int, float))
        and int(item.get("unitCostUsd", 0) or 0) > 0
        and isinstance(item.get("targetQuantity"), (int, float))
        and float(item.get("targetQuantity", 0) or 0) > 0
    ]
    if not verified_rows:
        return {
            "available": False,
            "estimatedCostUsd": None,
            "fundedCostUsd": sum(int(action.get("allocatedBudgetUsd", 0) or 0) for action in actions if isinstance(action, dict)),
            "remainingGapUsd": None,
            "coveragePct": None,
            "costableActions": 0,
            "methodology": "No exhaustive estimate is available yet because the repo has no seed-costed unit rows with explicit target quantities.",
        }
    total_cost = sum(
        int(item.get("unitCostUsd", 0) or 0) * int(float(item.get("targetQuantity", 0) or 0))
        for item in verified_rows
    )
    funded_cost = sum(
        int(action.get("allocatedBudgetUsd", 0) or 0)
        for action in actions
        if isinstance(action, dict) and _is_unit_cost_status(action.get("costStatus"))
    )
    gap = max(0, total_cost - funded_cost)
    coverage = (funded_cost / total_cost) if total_cost > 0 else None
    return {
        "available": total_cost > 0,
        "estimatedCostUsd": total_cost if total_cost > 0 else None,
        "fundedCostUsd": funded_cost,
        "remainingGapUsd": gap if total_cost > 0 else None,
        "coveragePct": round(coverage, 4) if coverage is not None else None,
        "costableActions": len(verified_rows),
        "methodology": "Exhaustive estimate is computed across seed public unit-cost rows that declare explicit target quantities in the planner data contract.",
    }


def benchmark_summary(budget_usd: int, benchmark_cost: int | None, *, benchmark_explanation: str) -> dict[str, object]:
    if not benchmark_cost or benchmark_cost <= 0:
        return {
            "wholeCityBenchmarkUsd": None,
            "budgetGapUsd": None,
            "budgetCoveragePct": None,
            "benchmarkLabel": "No benchmark available",
            "explanation": "This repository does not currently have a whole-city benchmark anchor for this scenario.",
        }
    gap = max(0, benchmark_cost - budget_usd)
    coverage = budget_usd / benchmark_cost
    if coverage >= 1.0:
        label = "At or above benchmark"
    elif coverage >= 0.5:
        label = "Substantial benchmark coverage"
    elif coverage >= 0.1:
        label = "Partial benchmark coverage"
    else:
        label = "Early-stage benchmark coverage"
    return {
        "wholeCityBenchmarkUsd": benchmark_cost,
        "budgetGapUsd": gap,
        "budgetCoveragePct": round(coverage, 4),
        "benchmarkLabel": label,
        "explanation": benchmark_explanation,
    }


def benchmark_scenario(
    city_id: str,
    city_name: str,
    budget_usd: int,
    interventions: list[dict[str, object]],
    cost_sources: list[dict[str, object]],
    *,
    label: str | None = None,
    preset_key: str | None = None,
    planning_mode: PlanningMode = "benchmark_share",
    evidence_context: dict[str, object] | None = None,
) -> dict[str, object]:
    strategy = resolve_planning_strategy(city_id)
    benchmark = cost_source_by_id(cost_sources, strategy.benchmark_source_id)
    benchmark_cost = int(benchmark.get("estimatedCostUsd", 0)) if isinstance(benchmark, dict) and benchmark.get("estimatedCostUsd") else 0
    benchmark_share = (budget_usd / benchmark_cost) if benchmark_cost > 0 else 0.0
    actions = recommended_actions(
        budget_usd,
        interventions,
        allocation_method_label=f"{planning_mode_label(planning_mode)} mode. {strategy.allocation_method_label}",
        planning_mode=planning_mode,
    )
    ordered_interventions = [str(item.get("name")) for item in actions]
    summary_parts = [strategy.summary_template.format(city_name=city_name, budget_usd=budget_usd)]
    summary_parts.append(f"Planning mode: {planning_mode_label(planning_mode)}.")
    if preset_key:
        summary_parts.append(f"Scenario preset: {preset_key}.")
    if ordered_interventions:
        summary_parts.append(f"Current conservative priority order: {', '.join(ordered_interventions)}.")
    if benchmark_cost > 0:
        summary_parts.append(
            f"Against the published Los Angeles whole-city cooling benchmark of about ${benchmark_cost:,.0f}, this budget covers roughly {benchmark_share * 100:.2f}% of a large-city package."
        )
    if planning_mode in {"best_under_budget", "evidence_first"}:
        summary_parts.append("When verified unit-cost rows are present, these modes fund them first. When they are absent, the planner falls back to ranked comparative evidence instead of inventing precision.")
    summary_parts.append("Temperature reduction and equity scores are now transparent proxy estimates derived from the action mix, not city-calibrated causal outputs.")
    return {
        "id": f"scenario-{city_id}-{uuid4().hex[:10]}",
        "label": label or f"Scenario what-if ${budget_usd:,.0f}",
        "cityId": city_id,
        "planningMode": planning_mode,
        "budgetUsd": budget_usd,
        "estimatedCostUsd": budget_usd,
        "heatReductionC": heat_reduction_proxy_c(actions, planning_mode=planning_mode),
        "equityScore": equity_score_proxy(actions, planning_mode=planning_mode),
        "confidence": confidence_score(actions, planning_mode=planning_mode, benchmark_cost=benchmark_cost if benchmark_cost > 0 else None),
        "summary": " ".join(summary_parts),
        "recommendedActions": actions,
        "allocationSummary": allocation_summary(
            budget_usd,
            actions,
            allocation_method_label=f"{planning_mode_label(planning_mode)} mode. {strategy.allocation_method_label}",
        ),
        "evidenceSummary": evidence_summary(actions, evidence_context=evidence_context),
        "benchmarkSummary": benchmark_summary(
            budget_usd,
            benchmark_cost if benchmark_cost > 0 else None,
            benchmark_explanation=strategy.benchmark_explanation,
        ),
        "exhaustiveEstimateSummary": exhaustive_estimate_summary(actions, interventions),
    }
