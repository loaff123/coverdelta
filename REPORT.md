# How much can the ranking change?

## Data and task

An analyst comparing two proposed boundaries can count a pixel twice in separate zonal summaries. This is useful for estimating each share, but subtracting the most favourable value for A and the least favourable for B can require two different layouts on the same land. [Coverage fractions](https://isciences.gitlab.io/exactextractr/reference/coverage_fraction.html) address the area of intersection. This project additionally bounds the distribution of the covered material inside that intersection. The workflow is a proposed use case. No analyst study or evidence of actual planning decisions is claimed.

The default grid comes from Dewitz, J., 2023, [National Land Cover Database (NLCD) Impervious Products](https://doi.org/10.5066/P9JZ7AO3), U.S. Geological Survey data release, CC0 1.0. The [catalogue entry](https://data.usgs.gov/datacatalog/data/USGS%3A649595c3d34ef77fcb01dc9e) describes the legacy product. Values are mapped estimates of percent impervious surface, with no measured subpixel reference here. Only the 120 numerical values come from this dataset. The boundaries are illustrative. All other presets are synthetic.

The MRLC WCS 1.0.0 request in [source.json](evidence/source.json) selects NLCD_2021_Impervious_L48 in EPSG:5070, a 360 m by 300 m rectangle. Convert grid coordinates to metres using E = 1618695 + 30x and N = 1924755 − 30y. Run `python3 tests/source.py` for an optional network check or pass the saved GeoTIFF path. It checks the entire response digest before reading the transform and byte tile at fixed offsets. Changed encoding requires manual review. Offline runs use the values in cases.mjs.

## Computation

1. **Overlay.** geometry.mjs validates rings using integer thousandths and checks nonadjacent segments for contact. Split the x-axis at grid lines, vertices, row crossings and inter-ring crossings. Between cuts, the vertical order of active edges and row boundaries is fixed. Toggle two membership bits while scanning down each slice. Lengths between successive edges are affine in x, so the midpoint rule integrates each piece exactly in real arithmetic. Vertex cuts handle vertical edges. Coincident edges give a zero-length strip between toggles. This avoids rasterising narrow pieces onto an arbitrary finer lattice.
2. **Allocation.** In each cell put the capacities in the order neither, A only, B only, both. Let x be the four amounts covered, bounded by zero and those capacities. Their sum lies in [L,H], from the reported percentage plus or minus the allowance divided by 100 and clipped to [0,1]. Unknown cells use [0,1]. With zone areas a and b, multiply x by the coefficients (0, 100/a, −100/b, 100/a − 100/b) and sum over cells.
3. **Sharpness.** To maximise, fill positive coefficients in descending order up to H, then fill the rest in that order only if needed to reach L. Moving available mass from a smaller to a larger coefficient never worsens the objective. Positive extra mass helps until capacity or H binds. Negative extra mass can be removed until L binds. Negate the objective for the minimum. Every part admits any covered area up to its capacity under the divisible model. Each cell can take its optimum independently, so the two witnesses attain the endpoints and interpolation gives all intermediate values. Adding smoothness or discrete building shapes would change this argument.
4. **Baselines.** For a zone occupying fraction c of a pixel, the marginal covered amount ranges from max(0,L+c−1) to min(H,c). Sum and normalise each zone separately. Subtracting these ranges drops the common allocation constraint. The uniform estimate uses the central input percentage times c. All three methods use the same overlay and same uncertainty inputs in one solve. Compare interval width and sign, without claiming speed gains or improved ground-truth accuracy.

For E edges and S slabs, overlay time is bounded by O(E² + E·rows + S·(E log E + rows)). Storage is O(S + E + rows·columns). Allocation takes constant work per pixel. Double precision is used after the integer predicates. Slabs narrower than 1e−13 cells are skipped and per-cell closure residuals go to the largest part. The code checks area drift, normalises roundoff at tied or saturated bounds and treats differences within 1e−6 points as ties in the UI. This is numerical evidence, without certified outward rounding.

## Reports and checks

JSON records input, areas in pixels, zone ranges in percent, contrast in percentage points and cells in row-major order. Each cell gives parts, min and max in fractions of a **whole pixel**. The table multiplies them by 100. CSV uses one-based row and column, a blank missing percentage and the same four-part order for each group. Tied allocations may be nonunique. CLI verification checks exact replay of the parsed report by this implementation. It cannot authenticate where data came from. UTF-8 JSON inputs are limited to 16 MiB with unique keys. Batch mode accepts at most 100 designs totalling 100,000 cells.

| Test | Result |
| --- | --- |
| Washington example with zero allowance | Separate [−17.36, 1.73], joint [−16.99, 1.19], uniform −7.68 points |
| One pixel, 50% covered, identical half-pixel zones | Separate [−100, 100], joint [0, 0] |
| Same pixel, opposite halves | Joint [−100, 100], uniform 0. No improvement over separate bounds |
| Three cells, shared centre, ±10 points | Separate [−5, 35], joint [5, 25] |
| Independent Python reference, seed 821367 | 297 designs, 2,260 cells. 205 tighter, 92 ties |
| 30 solves plus JSON serialisation on 128 × 128, two 64-vertex zigzags | p95 206.879 ms, process peak RSS 279.57 MiB. Gates 1,000 ms and 400 MiB |

The [reference](tests/oracle.py) uses rational signed triangle fans, half-plane clipping and enumeration of vertices of each box cut by a sum interval. It checks feasibility and both achieved objectives. There are 288 seeded variations of eight families, four hand cases and five presets. Maximum area or feasibility discrepancy was 3.56e−15 cells or less, maximum objective or range error below 4.27e−14 points. Acceptance tolerances were 1e−8 and 1e−6 respectively. Swapping extremal allocations fails this independent check. A separate tamper test adds 0.125 to one saved allocation and requires CLI rejection. Review found a tiny inverted interval for saturated slivers and an array-hole validation gap. Both have regression tests in tests/core.mjs. These checks sample the domain and cannot prove every floating-point case.

[Seed 314157](evidence/baseline.json) uses 100 pairs of overlapping concave zones on 8 × 8 grids per row. Numbers are mean widths in percentage points.

| Allowance | Missing process | Separate | Joint | Uniform available |
| --- | --- | ---: | ---: | ---: |
| 0 | None | 33.31 | 26.66 | 100 |
| 5 | None | 51.89 | 31.83 | 100 |
| 5 | Probability 1/12 per pixel | 66.19 | 35.64 | 3 |

All 300 intervals narrowed, yet **none resolved the sign**. This generator favours heavy overlap and spatially unstructured values. It gives no estimate of real-world success rates. [Stress timings](evidence/bench.json) include the first call at full size, use nearest-rank p95 and exclude input generation. These timings apply to one Linux Node process, without browser rendering. Large cases can pause the interface. Use row and column lookup for dense or very thin maps.

[Browser tests](tests/browser.mjs) serve the project subpath and compare eight response bodies. Chromium at 1280, 390 and 320 CSS pixels passed 27 axe scans and 15 JSON download replays, CSV comparisons, keyboard selection, reset, swap, tolerance changes, editing, bad import recovery, language switching and refresh. These are emulated viewports and automated checks. Other browser engines, physical devices and assistive technology sessions remain untested. Inputs stay in the tab. Saving a report exports the supplied data.

Runtime is plain JavaScript. Development uses Playwright and playwright-core (Apache-2.0), axe-core (MPL-2.0) and optional fsevents (MIT). None are served by the static site. The reference and source audit use only Python's standard library.
