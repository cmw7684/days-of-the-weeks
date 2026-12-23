#!/usr/bin/env python3
"""Make Reckoner puzzles and add them to content/reckoner.json.

    python3 tools/reckoner/make.py --until 2027-04-30          fill every missing day up to that date
    python3 tools/reckoner/make.py --check                     check every puzzle already in the file

Needs python3 with numpy, and gcc (it compiles solver.c the first time). Every puzzle has exactly one answer, and can be
solved by logic with any two of its facts unknown. Days already in the file are never changed.
"""
import argparse, ctypes, datetime, itertools, json, multiprocessing, os, random, subprocess, tempfile, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'content', 'reckoner.json')
T = ["...##", "....#", "..#..", "#....", "##..."]   # '#' is sand; mirrored half the time
SPACING = 10                                        # days before the same fact may come back (eased if nothing fits)

F = {}
for line in open(os.path.join(HERE, 'facts.txt'), encoding='utf-8'):
    line = line.strip()
    if not line or line.startswith('#'): continue
    cat, num, clue = line.split('|')
    assert 2 <= len(num) <= 4 and num[0] != '0' and len(set(num)) == len(num), 'bad number: ' + line
    F.setdefault(len(num), []).append((int(num), cat, clue))

lib_path = os.path.join(tempfile.gettempdir(), 'reckoner_solver_%d.so' % int(os.path.getmtime(os.path.join(HERE, 'solver.c'))))
if not os.path.exists(lib_path):
    subprocess.run(['gcc', '-O3', '-shared', '-fPIC', os.path.join(HERE, 'solver.c'), '-o', lib_path + '.%d' % os.getpid()], check=True)
    os.replace(lib_path + '.%d' % os.getpid(), lib_path)
lib = ctypes.CDLL(lib_path); I = ctypes.c_int
TY={'fact':1,'square':2,'cube':3,'prime':4,'mult':5,'ds':6,'times':7,'plus':8,'rev':9,'sum':10,'multds':11,'primeds':12,'prod':13}
Q={'times':4,'sum':4,'rev':4,'square':3,'cube':3,'plus':1,'mult':1,'prime':1,'ds':-2,'multds':1,'primeds':1,'prod':5}
class P:
    def __init__(s,S):
        s.n=len(S);s.ix={k:i for i,(k,_) in enumerate(S)};A=I*s.n
        s.len=A(*[len(c) for _,c in S]);s.cell=(I*(s.n*4))(*[x for _,c in S for x in ([r*5+q for r,q in c]+[0]*4)[:4]]);s.A=A
    def solve(s,cl,drop=()):
        t=[0]*s.n;a=[0]*s.n;b=[0]*s.n
        for k,c in cl.items():
            if k in drop:continue
            i=s.ix[k];t[i]=TY[c[0]]
            if c[0] in('fact','mult','ds','primeds'):a[i]=c[1]
            elif c[0]=='multds':a[i],b[i]=c[1],c[2]
            elif c[0] in('times','plus'):a[i]=c[1];b[i]=s.ix[c[2]]
            elif c[0]=='rev':b[i]=s.ix[c[1]]
            elif c[0] in('sum','prod'):a[i]=s.ix[c[1]];b[i]=s.ix[c[2]]
        r=I();z=lib.solve(s.n,s.len,s.cell,s.A(*t),s.A(*a),s.A(*b),None,ctypes.byref(r));return z,r.value
def slots(T):
    S=[];num={};n=0
    for r in range(5):
        for c in range(5):
            if T[r][c]=='#':continue
            a=(c==0 or T[r][c-1]=='#') and c<4 and T[r][c+1]!='#'
            d=(r==0 or T[r-1][c]=='#') and r<4 and T[r+1][c]!='#'
            if a or d:
                n+=1
                if a:
                    cs=[];x=c
                    while x<5 and T[r][x]!='#':cs.append((r,x));x+=1
                    S.append((f'{n}A',cs))
                if d:
                    cs=[];x=r
                    while x<5 and T[x][c]!='#':cs.append((x,c));x+=1
                    S.append((f'{n}D',cs))
    return S
DIG={L:np.array([v for v in range(10**(L-1),10**L) if len(set(str(v)))==L]) for L in(2,3,4)}
primes=set(p for p in range(2,10000) if all(p%q for q in range(2,int(p**.5)+1)))
sq=set(i*i for i in range(100));cu=set(i**3 for i in range(22))
def ds(v):return sum(map(int,str(v)))
UN={'square':lambda v:v in sq,'cube':lambda v:v in cu,'prime':lambda v:v in primes}
def fill(S,rnd):
    g={};fx={};order=S[:];rnd.shuffle(order)
    order.sort(key=lambda s:-len(s[1])*(rnd.random()+.5))
    def ok(cs,v):
        for c,d in zip(cs,str(v)):
            d=int(d)
            if c in g:
                if g[c]!=d:return False
            elif any(g[e]==d for e in g if e[0]==c[0] or e[1]==c[1]):return False
        return True
    used=set();nice=0
    for n,cs in order:
        if all(c in g for c in cs):continue
        L=len(cs);pf=[f for f in F[L] if f[0] not in used and ok(cs,f[0])]
        if pf and len(fx)<7:
            f=rnd.choice(pf);fx[n]=f;v=f[0]
        else:
            pn=[v for v in DIG[L] if (int(v) in sq or int(v) in cu) and ok(cs,int(v))]
            pa=pn or [v for v in DIG[L] if ok(cs,int(v))]
            if not pa:return None
            v=int(rnd.choice(pa))
        used.add(v)
        for c,d in zip(cs,str(v)):g[c]=int(d)
    val={n:int(''.join(str(g[c]) for c in cs)) for n,cs in S}
    if any(cs and g[cs[0]]==0 for _,cs in S) or len(set(val.values()))<12:return None
    for n,cs in S:
        if n not in fx:
            m=[f for f in F[len(cs)] if f[0]==val[n]]
            if m and len(fx)<7:fx[n]=rnd.choice(m)
    return g,val,fx
def options(n,val):
    v=val[n];o=[]
    if v in sq:o+=[(('square',),9)]
    if v in cu:o+=[(('cube',),9)]
    for a,x in val.items():
        if a==n:continue
        for k in(2,3,4,5):
            if v==k*x:o+=[(('times',k,a),12)]
        if v<1000 and str(v)==str(x)[::-1]:o+=[(('rev',a),12)]
        if 0<abs(v-x)<=100 :o+=[(('plus',v-x,a),3 if abs(v-x)<=30 else 1)]
        for b,y in val.items():
            if a<b and b!=n and v==x+y:o+=[(('sum',a,b),12)]
            if a<b and b!=n and v==x*y:o+=[(('prod',a,b),20)]
    if v in primes:o+=[(('prime',),1.5),(('primeds',ds(v)),2.5)]
    for k in(7,8,9,11,12,13,15,17,19,21,23,25,29,31,37,41,43,47):
        if v%k==0 and v//k>1:o+=[(('mult',k),2 if k>10 else 1),(('multds',k,ds(v)),1.5)]
    o+=[(('ds',ds(v)),1)]
    return o
def acyc(cl):
    pairs=set()
    for n,c in cl.items():
        if c[0] in('plus','times','rev'):
            p=frozenset((n,c[-1]))
            if p in pairs:return False
            pairs.add(p)
    return True

def generate(args):
    """Search for good puzzles for `secs` seconds."""
    seed,secs=args;rnd=random.Random(seed);t0=time.time();out=[];n1=0
    while time.time()-t0<secs:
        TT=T if rnd.random()<.5 else [r[::-1] for r in T]
        S=slots(TT);r=fill(S,rnd)
        if not r:continue
        g,val,fx=r;ks=[f[1] for f in fx.values()]
        if not 5<=len(fx)<=7 or len(set(ks))<4 or max(ks.count(k) for k in ks)>2 or not({'j','n','a'}&set(ks)) or (rnd.random()<.8 and not {'j','n'}&set(ks)):continue
        nf=[n for n,_ in S if n not in fx];op={n:options(n,val) for n in nf}
        if sum(any(x[1]>=9 for x in op[n]) for n in nf)<2:continue
        n1+=1;p=P(S);pick=lambda n:rnd.choices([x[0] for x in op[n]],[x[1] for x in op[n]])[0]
        def cost(cl):
            if not acyc(cl):return 1e9
            q=sum(Q[cl[n][0]] for n in nf)+1.5*len({cl[n][0] for n in nf})
            z=5*p.solve(cl)[0]
            if z>25:return 500+z-.05*q
            z+=sum(p.solve(cl,(f,))[0] for f in fx)
            if z:return 100+z-.05*q
            return sum(p.solve(cl,(x,y))[0] for x in fx for y in fx if x<y)-.05*q
        cl={n:('fact',f[0]) for n,f in fx.items()};best=None
        cl.update({n:pick(n) for n in nf});cur=cost(cl)
        for _ in range(400):
            c2=dict(cl)
            for n in rnd.sample(nf,rnd.choice([1,1,2])):c2[n]=pick(n)
            k=cost(c2)
            if k<=cur:cl,cur=c2,k
        if any(p.solve(cl,(f,))[0] for f in fx) or p.solve(cl)[0]:continue
        fs=list(fx);pr=[p.solve(cl,(x,y))[0]==0 for i,x in enumerate(fs) for y in fs[:i]]
        q=sum(Q[cl[n][0]] for n in nf)+1.5*len({cl[n][0] for n in nf})
        if sum(pr)<len(pr):continue
        out.append((q,p.solve(cl)[1],sum(pr)/len(pr),TT,S,g,val,{n:list(f) for n,f in fx.items()},cl))
    return out

def hardness(x):
    p=P(x[4]);fx=x[7]
    return sum(p.solve(x[8],(f,))[1] for f in fx)/len(fx)+.12*p.solve(x[8],tuple(fx))[0]

def pack(x):
    g=x[5];return {'g':''.join(str(g[(r,c)]) if (r,c) in g else '#' for r in range(5) for c in range(5)),
        'c':{n:([x[7][n][1],x[7][n][2]] if n in x[7] else list(x[8][n])) for n,_ in x[4]}}

CATS='sghmpajn'
def facts_in(p):return [c[1] for c in p['c'].values() if c[0] in CATS]

def check(days):
    known={(k,t):v for L in F.values() for v,k,t in L};bad=[]
    for d,p in days.items():
        rows=[''.join('#' if ch=='#' else '.' for ch in p['g'][r*5:r*5+5]) for r in range(5)];S=slots(rows)
        val={n:int(''.join(p['g'][r*5+c] for r,c in cs)) for n,cs in S};cl={}
        for n,c in p['c'].items():
            if c[0] in CATS:
                cl[n]=('fact',val[n])
                if known.get((c[0],c[1]),val[n])!=val[n]:bad.append(d+' '+n+': answer does not match facts.txt')
            else:cl[n]=tuple(c)
        s=P(S);fx=[n for n in cl if cl[n][0]=='fact']
        # the solver only ever removes impossible digits, so finishing the grid proves the answer is the only one
        if set(cl)!=set(val) or any(s.solve(cl,z)[0] for z in [()]+list(itertools.combinations(fx,2))):bad.append(d+': not solvable as promised')
    return bad

def save(data):
    days=sorted(data['days'].items())
    with open(OUT,'w',encoding='utf-8') as f:
        f.write('{"days": {\n'+',\n'.join(json.dumps(k)+': '+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in days)+'\n}}\n')

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--until');ap.add_argument('--start');ap.add_argument('--check',action='store_true');ap.add_argument('--pool',help=argparse.SUPPRESS)
    a=ap.parse_args();data=json.load(open(OUT,encoding='utf-8')) if os.path.exists(OUT) else {'days':{}};days=data['days']
    if a.until:
        D=datetime.date;d=D.fromisoformat(a.start) if a.start else D.today();want=[]
        while d<=D.fromisoformat(a.until):
            if d.isoformat() not in days:want.append(d)
            d+=datetime.timedelta(1)
        pool=[];tries=0;used={}
        for p in days.values():
            for f in facts_in(p):used[f]=used.get(f,0)+1
        if a.pool:
            import pickle
            for f in a.pool.split(','):pool+=pickle.load(open(f,'rb'))
            taken={p['g'] for p in days.values()};pool=[x for x in pool if pack(x)['g'] not in taken]
        while want:
            # enough choice to match each weekday's difficulty and keep facts apart
            if len(pool)<len(want)*1.6+8 or tries:
                n=os.cpu_count() or 1;print('searching:',len(pool),'found so far, for',len(want),'days',flush=True)
                with multiprocessing.Pool(n) as mp:
                    for r in mp.map(generate,[(random.randrange(1<<30),90) for _ in range(n)]):pool+=r
                if len(pool)<len(want)*1.6+8:continue
            gap=max(4,SPACING-2*tries);tries+=1;pool.sort(key=hardness);left=list(pool);size=len(left);rank={id(x):i/size for i,x in enumerate(left)};todo=[]
            for d in sorted(want,key=lambda d:([0,3,4,5,2,1,6][d.weekday()],d)):
                near=set()
                for k in range(-gap,gap+1):
                    p=days.get((d+datetime.timedelta(k)).isoformat())
                    if p:near|=set(facts_in(p))
                target=[.05,.2,.4,.55,.75,.95,.5][d.weekday()]
                ok=[x for x in left if not near&{f[2] for f in x[7].values()}]
                if not ok:todo.append(d);continue
                b=min(ok,key=lambda x:abs(rank[id(x)]-target)-.004*x[0]+.04*sum(used.get(f[2],0) for f in x[7].values()));left.remove(b);days[d.isoformat()]=pack(b)
                for f in b[7].values():used[f[2]]=used.get(f[2],0)+1
            pool=left;want=todo;save(data)
    bad=check(days);print(len(days),'days,',min(days),'to',max(days)+'.','All good.' if not bad else '\n'.join(bad));raise SystemExit(bool(bad))
