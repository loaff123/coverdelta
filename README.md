# CoverDelta

[Open CoverDelta · 在线体验](https://loaff123.github.io/coverdelta/) · [简体中文](#简体中文)

A 30 m pixel can estimate the fraction of land covered by roads, roofs and other impervious surfaces. It cannot tell you which side of a park boundary contains the pavement. CoverDelta asks whether two zones can still be ranked by their fraction of impervious surface. It also works with other fractional cover grids.

The example uses 120 [USGS NLCD 2021 pixels](https://doi.org/10.5066/P9JZ7AO3) near the Washington Monument and two **illustrative** polygons. Treating each pixel as uniform gives A minus B of **−7.68 percentage points**. Keeping the same pixel totals but moving cover within each pixel gives **−16.99 to +1.19**. The sign can change, even at zero input error.

## Run offline

Use Node.js 22.18 or later. There are no runtime packages.

```sh
node cli.mjs
node cli.mjs --example > design.json
node cli.mjs design.json > report.json
node cli.mjs --verify report.json
node cli.mjs --csv design.json > cells.csv
```

Serve this folder with `python3 -m http.server 8000 --bind 127.0.0.1` and visit <http://127.0.0.1:8000/>. Select a pixel or move with arrow keys to compare its allocations at both endpoints. Increase the error slider, swap the zones or edit the input. Large grids offer row and column lookup. Downloads include your input data. Importing a report recomputes from its input and ignores saved results. Use the CLI to check the whole report.

Try **Simulated · Shared pixel**. The two zones share the central pixel, which drops out of the difference. Subtracting independent intervals gives −5 to +35 points. The shared range is **+5 to +25**. Paste this in Edit JSON or pipe it into `node cli.mjs --summary`.

```json
{"grid":[[80,50,50]],"a":[[0,0],[2,0],[2,1],[0,1]],"b":[[1,0],[3,0],[3,1],[1,1]],"error":10}
```

Use an equal-area grid of 1–128 rows and columns. Values are integer percentages or `null` for unknown cells. The integer error allowance in percentage points applies independently to every known cell, clipped at 0 and 100. Each zone has one simple ring of 3–64 vertices, at least 0.01 cell area. Omit the closing point. Coordinates start at the upper left and run right and down in cell units. Stay inside the grid, including its boundary. Use unsigned decimals with at most three decimal places.

These are feasible ranges under free rearrangement of cover within cells. They carry no probability level. Use pre-aligned grids and polygons. There is no GIS reprojection, satellite classification or spatial smoothness model. Missing cells touching either zone in positive area disable the uniform estimate. See the [technical report](REPORT.md) for assumptions, sources, tolerances and tests.

## Reproduce

```sh
sh tests/run.sh
# Optional performance and Chromium checks
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

Use a POSIX shell, Node.js and Python 3.10+ with assertions enabled. The core checks run offline. Chromium defaults to `/usr/bin/chromium` or set `CHROMIUM`. Test dependencies are locked. Results go to `dist/`. Reference measurements live in [evidence](evidence). The code is [MIT licensed](LICENSE). The NLCD extract is CC0.

## 简体中文

一格 30 米的像元给出不透水面占比，无法说明这些地面落在边界哪一侧。CoverDelta 计算两个区域覆盖率之差的可行范围，帮你判断排名是否可靠。也可用于其他地表覆盖比例网格。

华盛顿纪念碑附近的 120 个像元取自 USGS NLCD 2021，两个区域为假设边界。按像元内均匀分布算，A 比 B 低 7.68 个百分点。保持各像元总量不变，只调整像元内的分布，A 减 B 可以在 −16.99 至 +1.19 个百分点之间变化。仅凭这组数值无法确定谁更高。

运行 `node cli.mjs` 即可离线复算。也可按上方命令启动静态服务，进入页面后点「简中」。点选像元或用方向键检查两端的分配。试试「模拟 · 共享中间像元」，或粘贴上方 JSON。中间像元在两区权重相同，误差抵消，独立估算的 −5 至 +35 个百分点收紧到 +5 至 +25。网页导入只重算输入，完整报告请用 `node cli.mjs --verify report.json` 核验。

输入为 1–128 行、1–128 列的等面积网格，覆盖率用整数百分比，缺失用 null。error 为每格允许的误差，取 0–100 整数。每区用 3–64 个顶点组成无孔简单多边形，面积至少 0.01 格，末尾不重复首点。原点在左上角，向右向下为正，以格为单位，坐标限网格内，最多三位小数。结果假设覆盖物可在格内自由分配，不考虑空间连续性，不是置信区间。需自行对齐坐标与网格。缺失像元与任一区域有正面积交集时，均匀估计停用。

用 `sh tests/run.sh` 离线复测，按上方命令加跑性能和浏览器测试。代码采用 MIT 许可，示例栅格采用 CC0。
