#!/usr/bin/env python3
"""Turn written claims into Tall Tales puzzles and add them to content/tales.json.

    python3 tools/tales/make.py claims.json    add the days in claims.json (see README for the format)
    python3 tools/tales/make.py --check        prove every puzzle in the file again

layouts.json is a bank of proved seating plans (who fibs and what each person says about the others); layouts.c made it.
This script seats the claims, never changes days already in the file, and needs only plain Python 3.
"""
import datetime, itertools, json, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'content', 'tales.json')
#        Mon  Tue  Wed  Thu  Fri  Sat  Sun
FIBS  = [5,   5,   5,   6,   6,   6,   5]
LEVEL = [0,   0,   1,   2,   2,   3,   1]
BAND  = [(.5, 1), (0, .5), (0, 1), (.5, 1), (0, .5), (0, .6), (0, 1)]   # easier plans leave more people provable at once

def nb(i): return [j for j in range(12) if abs(i % 3 - j % 3) + abs(i // 3 - j // 3) == 1]
def holds(s, m):
    k, a, b = s; t = lambda n: sum(m[n * 3:n * 3 + 3])
    return {'is': lambda: m[a] == b, 'same': lambda: m[a] == m[b], 'diff': lambda: m[a] != m[b], 'table': lambda: t(a) == b,
            'nb': lambda: sum(m[j] for j in nb(a)) == b, 'more': lambda: t(a) > t(b)}[k]()
LINES = list(itertools.product((0, 1), repeat=12))

def proved(p):
    """True if logic settles everyone from every possible group of `need` known people."""
    fib = tuple(s[0] for s in p['seats']); fits = [m for m in LINES if sum(m) == p['n']]
    if fib not in fits: return False
    ok = [frozenset(k for k, m in enumerate(fits) if m[i] == fib[i] and holds(p['seats'][i][3], m) != bool(fib[i])) for i in range(12)]
    me = fits.index(fib)
    if not all(me in o for o in ok): return False
    for start in itertools.combinations(range(12), p['need']):
        left = frozenset.intersection(*(ok[i] for i in start)); known = set(start)
        while len(known) < 12:
            new = [i for i in range(12) if i not in known and len({fits[k][i] for k in left}) == 1]
            if not new: return False
            for i in new: known.add(i); left &= ok[i]
    return True

def flip(lay, sym):
    """Mirror a plan left-right and/or front-back, so it looks new."""
    h, v = sym & 1, sym >> 1
    seat = lambda i: ((3 - i // 3) if v else i // 3) * 3 + ((2 - i % 3) if h else i % 3)
    tab = lambda t: 3 - t if v else t
    fib, say = [0] * 12, [None] * 12
    for i in range(12):
        k, a, b = lay['say'][i]
        if k in ('same', 'diff'): a, b = sorted((seat(a), seat(b)))
        elif k in ('is', 'nb'): a = seat(a)
        elif k == 'table': a = tab(a)
        else: a, b = tab(a), tab(b)
        fib[seat(i)] = lay['fib'][i]; say[seat(i)] = [k, a, b]
    return fib, say

def main():
    data = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {'days': {}}; days = data['days']
    if len(sys.argv) != 2: raise SystemExit(__doc__)
    if sys.argv[1] != '--check':
        bank = json.load(open(os.path.join(HERE, 'layouts.json'))); draft = json.load(open(sys.argv[1], encoding='utf-8'))
        used = {p['plan'] for p in days.values()}; seen = {s[1].lower() for p in days.values() for s in p['seats']}; errors = []
        for d in sorted(draft):
            w = datetime.date.fromisoformat(d).weekday(); c = draft[d]
            if d in days: print(d, 'already there, left alone'); continue
            bad = []
            if len(c) != 12: bad.append('needs exactly 12 claims')
            if sum(not x['true'] for x in c) != FIBS[w]: bad.append('needs exactly %d false claims' % FIBS[w])
            for x in c:
                if len(x['c']) > 100: bad.append('claim over 100 characters: ' + x['c'])
                if len(x['s']) > 130: bad.append('story over 130 characters: ' + x['s'])
                if x['c'].lower() in seen: bad.append('claim used before: ' + x['c'])
                seen.add(x['c'].lower())
            if bad: errors += [d + ' ' + b for b in bad]; continue
            rnd = random.Random('tales-' + d); plans = [(i, l) for i, l in enumerate(bank) if l['lv'] == LEVEL[w]]
            plans.sort(key=lambda x: x[1]['open']); lo, hi = BAND[w]; plans = plans[int(lo * len(plans)):max(1, int(hi * len(plans)))]
            choice = [(i, l, s) for i, l in plans for s in range(4) if '%d.%d' % (i, s) not in used]
            count = lambda i: sum(u.split('.')[0] == str(i) for u in used)
            least = min(count(i) for i, _, _ in choice); i, l, s = rnd.choice([x for x in choice if count(x[0]) == least])
            fib, say = flip(l, s); pools = {0: [x for x in c if x['true']], 1: [x for x in c if not x['true']]}
            for p in pools.values(): rnd.shuffle(p)
            seats = []
            for q in range(12): x = pools[fib[q]].pop(); seats.append([fib[q], x['c'], x['s'], say[q]])
            days[d] = {'n': sum(fib), 'need': l['need'], 'plan': '%d.%d' % (i, s), 'seats': seats}; used.add(days[d]['plan'])
        if errors: print('\n'.join(errors)); raise SystemExit('Nothing saved. Fix these and run again.')
        with open(OUT, 'w', encoding='utf-8') as f:
            f.write('{"days": {\n' + ',\n'.join(json.dumps(d) + ': ' + json.dumps(p, ensure_ascii=False, separators=(',', ':')) for d, p in sorted(days.items())) + '\n}}\n')
    bad = [d for d, p in days.items() if not proved(p)]
    print(len(days), 'days,', min(days), 'to', max(days) + '.', 'All good.' if not bad else 'NOT PROVED: ' + ', '.join(bad)); raise SystemExit(bool(bad))

if __name__ == '__main__': main()
