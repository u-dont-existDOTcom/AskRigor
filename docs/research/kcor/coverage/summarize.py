#!/usr/bin/env python3
"""Compare actual ordinary KCOR outputs and simple randomized death-risk ratios."""
from pathlib import Path
import math
import numpy as np,pandas as pd
from scipy.stats import binomtest
P=Path('/tmp/kcor-holdout-20261204/null_coverage')
rr=[]
for f in sorted((P/'inputs').glob('*.xlsx')):
    d=pd.read_excel(f,sheet_name='2021_24')
    name,i=f.stem.rsplit('_',1)
    a=d[d.Dose==1].sort_values('DateDied');b=d[d.Dose==0].sort_values('DateDied')
    n1=int(a.Alive.iloc[0]);n0=int(b.Alive.iloc[0]);d1=int(a.Dead.sum());d0=int(b.Dead.sum())
    assert n0==n1==120000 and len(a)==len(b)==156
    for g in [a,b]:assert np.array_equal(g.Alive.iloc[1:].to_numpy(),(g.Alive-g.Dead).iloc[:-1].to_numpy())
    r=(d1/n1)/(d0/n0);se=math.sqrt(1/d1-1/n1+1/d0-1/n0);lo=r*math.exp(-1.96*se);hi=r*math.exp(1.96*se)
    rr.append(dict(scenario=name,rep=int(i),n1=n1,n0=n0,deaths1=d1,deaths0=d0,rr=r,rr_lo=lo,rr_hi=hi,rr_covers=lo<=1<=hi))
r=pd.DataFrame(rr);r.to_csv(P/'direct_risk_ratio.csv',index=False)
print('DIRECT RR',len(r),'datasets')
for s,g in r.groupby('scenario'):print(s,len(g),'coverage',g.rr_covers.sum(),'median',g.rr.median(),'width',(g.rr_hi-g.rr_lo).mean())
def summarize():
    d=pd.read_csv(P/'results.csv')
    d=d[d.run_status=='completed'].copy()
    if len(d)==0:return
    d=d.merge(r,on=['scenario','rep'],how='left',validate='many_to_one')
    d.to_csv(P/'paired_results.csv',index=False)
    groups=[]
    for (s,a),g in d.groupby(['scenario','anchor']):
        ok=g[g.accepted==True]; n=len(g);m=len(ok);c=int(ok.covered.sum())
        ci=binomtest(c,m).proportion_ci(confidence_level=.95,method='wilson') if m else (np.nan,np.nan)
        groups.append(dict(scenario=s,anchor=a,n=n,n_accepted=m,n_flagged=n-m,coverage_all=int(g.covered.sum()),coverage_accepted=c,coverlo=float(ci.low) if m else np.nan,coverhi=float(ci.high) if m else np.nan,accepted_false_harm=int((ok.lo>1).sum()),accepted_false_benefit=int((ok.hi<1).sum()),mean_interval_width=(ok.hi-ok.lo).mean(),kcor_median=ok.kcor.median(),kcor_q025=ok.kcor.quantile(.025),kcor_q975=ok.kcor.quantile(.975),rr_coverage=int(g.rr_covers.sum()),rr_accepted_subset_coverage=int(ok.rr_covers.sum()),rr_median=g.rr.median(),rr_interval_width=(g.rr_hi-g.rr_lo).mean(),rr_sd=g.rr.std(),kcor_sd=ok.kcor.std(),kcor_mean_se=(np.log(ok.hi)-np.log(ok.lo)).mean()/3.92))
    z=pd.DataFrame(groups);z.to_csv(P/'summary.csv',index=False);print(z.to_string(index=False))
summarize()
