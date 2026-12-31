"""Independent rational geometry and box-vertex checks. Python 3.10+."""
import json
import random
import subprocess
from collections import Counter
from copy import deepcopy
from fractions import Fraction as F
from itertools import product
from math import isfinite
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEED = 821367
AREA_TOL = 1e-8
PP_TOL = 1e-6


def side(p, q, r):
    return (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0])


def area(poly):
    return abs(sum((side(poly[0], a, b) for a, b in zip(poly[1:], poly[2:])), F(0))) / 2


def clip(poly, convex):
    """Clip a convex piece against successive left half-planes."""
    for a, b in zip(convex, convex[1:] + convex[:1]):
        if not poly:
            break
        old, poly = poly, []
        p = old[-1]
        v = side(a, b, p)
        for q in old:
            w = side(a, b, q)
            if v*w < 0:
                poly.append(tuple((v*y-w*x)/(v-w) for x, y in zip(p, q)))
            if w >= 0:
                poly.append(q)
            p, v = q, w
    return poly


def fan(zone):
    """A signed sum of triangle indicators equals the polygon indicator a.e."""
    points = [tuple(F(str(x)) for x in p) for p in zone]
    origin = points[0]
    pieces = []
    total = F(0)
    for a, b in zip(points[1:], points[2:]):
        turn = side(origin, a, b)
        total += turn
        if turn:
            pieces.append((1, [origin, a, b]) if turn > 0 else (-1, [origin, b, a]))
    assert total
    if total < 0:
        pieces = [(-s, poly) for s, poly in pieces]
    return abs(total)/2, pieces


def overlay(case):
    a, fa = fan(case['a'])
    b, fb = fan(case['b'])
    both = [(i*j, clip(p, q)) for i, p in fa for j, q in fb]

    def cells():
        for y, row in enumerate(case['grid']):
            for x, value in enumerate(row):
                box = [(x,y), (x+1,y), (x+1,y+1), (x,y+1)]
                u, v, overlap = (sum(sign*area(clip(t, box)) for sign, t in fan)
                                 for fan in (fa, fb, both))
                parts = (1-u-v+overlap, u-overlap, v-overlap, overlap)
                assert min(parts) >= 0 and sum(parts) == 1
                yield value, parts
    return a, b, cells()


def vertices(parts, lo, hi):
    # At a vertex at least three box faces are tight. Both ends of the
    # remaining one-dimensional feasible segment include all such vertices.
    for free in range(4):
        choices = [(F(0), cap) if i != free and cap else (F(0),)
                   for i, cap in enumerate(parts)]
        for fixed in product(*choices):
            rest = sum(fixed)
            low = max(F(0), lo-rest)
            high = min(parts[free], hi-rest)
            if low <= high:
                for x in {low, high}:
                    yield (*fixed[:free], x, *fixed[free+1:])


def objective(a, b, alloc):
    _, only_a, only_b, both = alloc
    return 100*(only_a+both)/a, 100*(only_b+both)/b


def verify(case, report):
    assert case == report['input']
    a, b, cells = overlay(case)
    geometry_error = pp_error = 0.
    missing = 0
    low = high = uniform = overlap = F(0)
    a_low = a_high = b_low = b_high = F(0)
    allocated = {'min': 0., 'max': 0.}

    def compare(observed, expected, area=False):
        nonlocal geometry_error, pp_error
        assert type(observed) in (float, int) and isfinite(observed)
        error = abs(observed - float(expected))
        assert error <= (AREA_TOL if area else PP_TOL), (observed, float(expected))
        if area:
            geometry_error = max(geometry_error, error)
        else:
            pp_error = max(pp_error, error)

    compare(report['areaA'], a, True)
    compare(report['areaB'], b, True)
    for (value, parts), r in zip(cells, report['cells'], strict=True):
        overlap += parts[3]
        for got, want in zip(r['parts'], parts, strict=True):
            compare(got, want, True)
        if value is None:
            missing += int(parts[0] < 1)
            lo, hi = F(0), F(1)
        else:
            lo = F(max(0, value-case['error']),100)
            hi = F(min(100, value+case['error']),100)
            s, t = objective(a, b, parts)
            uniform += (s-t)*value/100
        extreme = [objective(a, b, v) for v in vertices(parts, lo, hi)]
        delta = [s-t for s, t in extreme]
        result_a, result_b = zip(*extreme)
        low += min(delta)
        high += max(delta)
        a_low += min(result_a)
        a_high += max(result_a)
        b_low += min(result_b)
        b_high += max(result_b)
        for key, expected in [('min',min(delta)), ('max',max(delta))]:
            witness = r[key]
            for got, cap in zip(witness, parts, strict=True):
                compare(got, min(cap,max(0,got)), True)
            mass = sum(witness)
            compare(mass, min(hi,max(lo,mass)), True)
            x, y = objective(float(a),float(b),witness)
            compare(x-y, expected)
            allocated[key] += x-y

    compare(report['overlap'], overlap, True)
    assert missing == report['missing']
    if missing:
        assert report['uniform'] is None
    else:
        compare(report['uniform'], uniform)
        assert low <= uniform <= high
    compare(report['low'], low)
    compare(report['high'], high)
    compare(allocated['min'], low)
    compare(allocated['max'], high)
    for key, bounds in [('aRange',(a_low, a_high)), ('bRange',(b_low, b_high))]:
        for got, want in zip(report[key], bounds, strict=True):
            compare(got, want)
    separate_low, separate_high = a_low-b_high, a_high-b_low
    compare(report['separate'][0], separate_low)
    compare(report['separate'][1], separate_high)
    assert separate_low <= low <= high <= separate_high
    return geometry_error, pp_error, separate_low < low or high < separate_high


def corpus():
    # Each family varies scale, traversal order, missingness and error.
    rng = random.Random(SEED)
    def rect(x0,y0,x1,y1):
        return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]]

    yield 'swap', dict(a=rect(0,0,.5,1), b=rect(.5,0,1,1), grid=[[50]], error=0)
    yield 'sliver', dict(a=rect(.999,0,1.5,1), b=rect(1,0,1.501,1), grid=[[None,30]], error=0)
    yield 'touch', dict(a=rect(0,0,1,1), b=rect(1,1,2,2), grid=[[50,None],[None,20]], error=2)
    yield 'shared diagonal', dict(a=[[0,0],[1,0],[0,1]], b=[[1,1],[1,0],[0,1]], grid=[[54]], error=3)
    for i in range(288):
        h, w = rng.randint(1,4), rng.randint(1,5)
        shape = [[20,70],[915,91],[888,910],[530,910],[530,330],[20,330]]
        dx,dy = rng.randrange(90),rng.randrange(80)
        tilted = [[dx+370,dy],[dx+907,dy+300],[dx+540,dy+900],[dx,dy+580]]
        inner = rect(rng.randrange(350),rng.randrange(350),rng.randrange(600,990),rng.randrange(600,990))
        notch = [[0,0],[910,0],[910,200],[260,200],[260,730],[910,730],[910,960],[0,960]]
        name,a,b = [
            ('concave',shape,notch), ('tilted',tilted,inner), ('coincident',tilted,tilted),
            ('contained',rect(0,0,1000,1000),inner), ('crossing',tilted,notch),
            ('adjacent',rect(0,0,450,1000),rect(450,0,1000,1000)),
            ('separated',rect(0,0,150,200),rect(350,350,750,750)), ('offset',shape,tilted)
        ][i%8]
        def scale(zone):
            k = rng.randrange(len(zone))
            poly = [[x*w/1000,y*h/1000] for x,y in zone[k:]+zone[:k]]
            return poly[::-1] if rng.randrange(2) else poly
        grid = [[rng.choice([None,0,100,rng.randrange(101),rng.randrange(101)])
                 for _ in range(w)] for _ in range(h)]
        yield name, dict(a=scale(a),b=scale(b),grid=grid,error=rng.choice([0,0,2,17,100]))


def main():
    if not __debug__:
        raise RuntimeError('Enable Python assertions')
    data = list(corpus())
    examples = subprocess.check_output(['node', '--input-type=module', '-e',
        "import * as examples from './cases.mjs'; console.log(JSON.stringify(examples))"],
        cwd=ROOT, text=True)
    data.extend(('preset_'+k,v) for k,v in sorted(json.loads(examples).items()))
    worst_area = worst_pp = 0.
    tighter = cells = 0
    caught = False
    for start in range(0,len(data),50):
        batch = data[start:start+50]
        output = subprocess.check_output(['node','cli.mjs','--batch'], cwd=ROOT,
                    input=json.dumps([c for _,c in batch]), text=True, timeout=60)
        for j, ((name,case),r) in enumerate(zip(batch,json.loads(output),strict=True), start):
            try:
                area_err, pp_err, better = verify(case,r)
            except AssertionError as exc:
                raise AssertionError((j,name,case,str(exc))) from exc
            worst_area = max(worst_area,area_err)
            worst_pp = max(worst_pp,pp_err)
            tighter += better
            cells += len(r['cells'])
            if name=='swap':
                broken = deepcopy(r)
                cell = broken['cells'][0]
                cell['min'],cell['max'] = cell['max'],cell['min']
                try:
                    verify(case,broken)
                except AssertionError:
                    caught = True
    assert caught and tighter and len(data)>=250
    print(json.dumps(dict(seed=SEED,cases=len(data),cells=cells,
                          families=Counter(n for n,_ in data),
                          strictly_tighter=tighter,max_cell_unit_error=worst_area,
                          max_pp_error=worst_pp,rejected_swapped_allocations=caught),
                     sort_keys=True,indent=2))


if __name__=='__main__':
    main()
