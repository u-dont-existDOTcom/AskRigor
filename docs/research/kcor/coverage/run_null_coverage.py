#!/usr/bin/env python3
"""Frozen randomized-null coverage experiment. No real health records.
Run unmodified KCOR.py via ordinary CLI (not its special Monte Carlo mode).
Two generators with identical distributions in each randomized arm:
gamma/Gompertz exactly specified, and eight health strata with transient illness.
Population null is exactly 1 for every time point, independently of KCOR output.
"""
from pathlib import Path
from datetime import date,timedelta
import numpy as np, pandas as pd, subprocess, os, sys, json, re, hashlib, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from itertools import product
ROOT=Path('/work')
HERE=ROOT/'null_coverage'
T=156
N=120000
REPS=120
SENS=60
SEED=2026120404
START=date.fromisocalendar(2021,24,1)
W=np.arange(T)
BASE=.00115*np.exp((.085/52)*(W+.5))
X,U,Q=np.array(list(product([0,1],[0,1],[0,1])),int).T
P=(np.where(X==1,.35,.65)*np.where(U==1,np.where(X==1,.40,.15),np.where(X==1,.60,.85))*np.where(Q==1,np.where(U==1,.24,.10),np.where(U==1,.76,.90)))
assert np.isclose(P.sum(),1)
def prob(name):
    if name=='gamma':
        h=.0013*np.expm1(.085/52*np.arange(T+1))/(.085/52)
        surv=1/(1+h)
    else:
        base=BASE*(1+.35*np.exp(-.5*((W-80)/8)**2)*(W>=65))
        h=base[:,None]*np.exp(.7*X[None,:]+.85*U[None,:]+(1.6*np.exp(-W/18))[:,None]*Q[None,:])
        surv=np.r_[1,np.exp(-np.cumsum(h,axis=0))@P]
    probs=np.r_[-np.diff(surv),surv[-1]]
    assert len(probs)==T+1 and np.all(probs>=0) and np.isclose(probs.sum(),1)
    return probs/probs.sum()
def prepare(name,i):
    key=f'{name}_{i:03d}'
    inp=HERE/'inputs'/f'{key}.xlsx'
    rng=np.random.default_rng(np.random.SeedSequence([SEED,0 if name=='gamma' else 1,i]))
    rows=[]
    for dose in [0,1]:
        deaths=rng.multinomial(N,prob(name))[:-1]
        alive=N-np.r_[0,np.cumsum(deaths[:-1])]
        assert np.all(deaths<=alive) and np.array_equal(alive[1:],alive[:-1]-deaths[:-1])
        for j in range(T):
            dt=START+timedelta(days=7*j)
            rows.append((dt.isocalendar().week,dt,1950,'M',dose,int(alive[j]),int(deaths[j]),0))
    df=pd.DataFrame(rows,columns=['ISOweekDied','DateDied','YearOfBirth','Sex','Dose','Alive','Dead','DCCI'])
    with pd.ExcelWriter(inp,engine='openpyxl') as wr: df.to_excel(wr,sheet_name='2021_24',index=False)
    return key
def run_one(args):
    name,i,anchor=args; key=f'{name}_{i:03d}'; folder=HERE/'outputs_v2'/f'{key}_a{anchor}'
    folder.mkdir(exist_ok=True,parents=True)
    inp=HERE/'inputs'/f'{key}.xlsx'; out=folder/f'{key}_a{anchor}.xlsx'; log=folder/'stdout.txt'
    env=os.environ.copy()
    env.update(DATASET='KCOR_NULL_COVERAGE', SA_COHORTS='2021_24',SA_DOSE_PAIRS='1,0',SA_YOB='1950',SA_ANCHOR_WEEKS=str(anchor),OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',PYTHONNOUSERSITE='1')
    env.pop('MONTE_CARLO',None)
    base=dict(scenario=name,rep=i,anchor=anchor)
    try:
        with log.open('w') as f:
            r=subprocess.run([sys.executable,str(ROOT/'KCOR/code/KCOR.py'),str(inp),str(out),'Primary Analysis',str(folder/'log.txt')],env=env,cwd=ROOT/'KCOR/code',stdout=f,stderr=subprocess.STDOUT,timeout=90)
        if r.returncode!=0:return dict(**base,run_status='error',error=r.returncode)
        d=pd.read_excel(out,sheet_name='dose_pairs')
        x=d[(d.YearOfBirth==1950)&(d.Dose_num==1)&(d.Dose_den==0)].sort_values('t')
        assert len(x)==T
        z=x.iloc[-1]
        txt=log.read_text()
        f=re.findall(r'2021_24: any_non_ok_status=(True|False), quality_flag=(True|False)',txt)
        assert len(f)>0
        nonok,flag=f[-1]
        lo,hi,val=float(z.CI_lower),float(z.CI_upper),float(z.KCOR)
        ok=(str(z.theta0_status_num)=='OK' and str(z.theta0_status_den)=='OK' and nonok=='False' and flag=='False' and np.isfinite([lo,hi,val]).all())
        return dict(**base,run_status='completed',kcor=val,lo=lo,hi=hi,covered=bool(lo<=1<=hi),accepted=bool(ok),theta1=float(z.theta_num),theta0=float(z.theta_den),status1=str(z.theta0_status_num),status0=str(z.theta0_status_den),flag=flag,nonok=nonok)
    except Exception as e:return dict(**base,run_status='error',error=repr(e))
def main():
    (HERE/'inputs').mkdir(exist_ok=True,parents=True)
    plan={'population_per_arm':N,'weeks':T,'seed':SEED,'reps_each':REPS,'anchor_sensitivity_reps_each':SENS,'truth':1,'version':'13fea2f962ef7da41b299e45a5c0c58c472f0c31','quiet_weeks':'2021-30 to 2022-24','primary_anchor':4,'sensitivity_anchor':7,'acceptance':'Both dose statuses OK and both summary flags false, finite interval. No stopping based on results.'}
    (HERE/'plan.json').write_text(json.dumps(plan,indent=2))
    for name in ['gamma','heterogeneous']:
        for i in range(REPS):prepare(name,i)
    tasks=[(s,i,4) for s in ['gamma','heterogeneous'] for i in range(REPS)]+[(s,i,7) for s in ['gamma','heterogeneous'] for i in range(SENS)]
    # Interleave regimes. Preserve frozen sequence, independent of outputs.
    tasks=sorted(tasks,key=lambda x:(x[1],x[2],x[0]))
    print('START',len(tasks),'ordinary CLI fits',flush=True)
    results=[]
    with ProcessPoolExecutor(max_workers=4) as pool:
        fs={pool.submit(run_one,t):t for t in tasks}
        for f in as_completed(fs):
            results.append(f.result())
            if len(results)%12==0 or len(results)==len(tasks):
                pd.DataFrame(results).sort_values(['scenario','anchor','rep']).to_csv(HERE/'results.csv',index=False)
                print('COMPLETED',len(results),'of',len(tasks), 'errors',sum(r['run_status']!='completed' for r in results),flush=True)
    print('ALL_DONE',len(results),flush=True)
if __name__=='__main__':main()
