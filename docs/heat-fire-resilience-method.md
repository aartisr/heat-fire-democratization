# Heat–Fire Resilience Method

Heat-fire-democratization now includes a tract-scale resilience lens adapted
from the methodological direction of [Urban Heat Democratization](https://github.com/aartisr/urban-heat-democratization)
by [Aarti S Ravikumar](https://ai-aarti.com/). The implementation is an
independent TypeScript realization for this product, with attribution recorded
in [`ATTRIBUTION.md`](../ATTRIBUTION.md).

## What the model does

For each selected city scope, the simulator:

1. Normalizes surface temperature across the tract sample using min–max scaling.
2. Builds a centroid-proxy graph. Adjacent candidate tracts receive conductance
   \(w_{ij}=e^{-2.2|h_i-h_j|}(0.65+0.7c_{ij})\), where `h` is normalized heat
   and `c` is mean canopy fraction.
3. Computes a normalized graph Laplacian and its second eigenvalue \(\lambda_2\).
   A Fiedler-vector sweep finds the lowest-conductance candidate cut
   \(\phi(S)=cut(S,\bar S)/min(vol(S),vol(\bar S))\).
4. Infers cooling sinks from high canopy and lower relative heat, then computes
   least-cost access using `cost = distance / conductance`.
5. Runs 64 seeded edge-retention trials at four retention probabilities. The
   `p=0.80` mean is reported as sink reliability with a 95% normal-approximation
   interval.

The resulting priority is deliberately simple and inspectable:

\[
priority = 0.65(heat) + 0.35(1 - coolingAccess)
\]

## Interpretation boundary

These outputs are derived planning proxies. They do not model wind, fuel
continuity, flame spread, smoke chemistry, traffic, walking safety, shelter
capacity, or emergency operations. They must not be used for dispatch,
evacuation orders, or life-safety guarantees. Candidate bottlenecks and sinks
should be checked against local fire agencies, real facilities, field data, and
community knowledge.

Every result carries a method version, seed, trial count, truth status, and
limitations so a future observed-data adapter can be compared against this
deterministic baseline.
