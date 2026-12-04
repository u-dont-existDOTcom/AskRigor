#!/usr/bin/env python3
"""Generate the *same 11 population-limit synthetic cases* as the earlier independent benchmark.
Only fixture generation; the official skirsch/KCOR estimator is not modified.
"""
from pathlib import Path
from datetime import date, timedelta
import argparse, json
import numpy as np
import pandas as pd
from scipy.special import roots_hermitenorm
K=.0013
GAMMA=.085/52
T=260
START=date.fromisocalendar(2021,24,1)
CASES=[
 ("null_equal",1.0,1.0,"gamma","gamma",1.0,1.0,80,"null"),
 ("null_frailty",.3,5.0,"gamma","gamma",1.0,1.0,80,"null"),
 ("null_static_selection",1.0,1.0,"gamma","gamma",.65,.65,80,"null (noncausal persistent group-health difference)"),
 ("null_lognormal",3.0,3.0,"lognormal","gamma",1.0,1.0,80,"null"),
 ("immediate_harm",1.0,1.0,"gamma","gamma",1.4,1.4,80,"causal harm HR 1.4 from enrollment"),
 ("immediate_benefit",1.0,1.0,"gamma","gamma",.65,.65,80,"causal benefit HR 0.65 from enrollment"),
 ("delayed_harm",1.0,1.0,"gamma","gamma",1.0,1.4,80,"causal harm HR 1.4 after week 80"),
 ("delayed_benefit",1.0,1.0,"gamma","gamma",1.0,.65,80,"causal benefit HR 0.65 after week 80"),
 ("hve_rebound",1.0,1.0,"gamma","gamma",.50,1.0,80,"null intervention effect, unrelated health-selection shift after week 80"),
 ("early_harm",1.0,1.0,"gamma","gamma",1.5,1.0,30,"causal harm HR 1.5 until week 30"),
 ("early_benefit",1.0,1.0,"gamma","gamma",.55,1.0,30,"causal benefit HR 0.55 until week 30"),
]
def base(t):
    t=np.asarray(t,dtype=float)
    return K*np.expm1(GAMMA*t)/GAMMA
def integral(t,pre,post,when):
    t=np.asarray(t,dtype=float)
    return pre*base(np.minimum(t,when))+post*np.maximum(base(t)-base(when),0)
def S(L,theta,dist):
    if dist=="gamma":
        return (1+theta*L)**(-1/theta) if theta else np.exp(-L)
    nodes,w=roots_hermitenorm(36)
    sig=np.sqrt(np.log1p(theta))
    z=np.exp(sig*nodes -sig**2/2)
    return w@np.exp(-np.outer(z,L))/np.sqrt(2*np.pi)
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--out",default="/tmp/kcor-holdout-20261204/inputs")
    ap.add_argument("--n",type=int,default=300000)
    args=ap.parse_args()
    p=Path(args.out)
    p.mkdir(parents=True,exist_ok=True)
    t=np.arange(T+1)
    meta=[]
    for name,ta,tb,shapea,shapeb,pre,post,switch,truth in CASES:
        sa=S(integral(t,pre,post,switch),ta,shapea)
        sb=S(base(t),tb,shapeb)
        rows=[]
        for dose,survival in [(1,sa),(0,sb)]:
            remaining=np.rint(args.n*survival).astype(np.int64)
            remaining[0]=args.n
            for j in range(T):
                dt=START+timedelta(days=j*7)
                week=dt.isocalendar().week
                rows.append((week,dt,1950,"M",dose,int(remaining[j]),int(remaining[j]-remaining[j+1]),0))
        df=pd.DataFrame(rows,columns=["ISOweekDied","DateDied","YearOfBirth","Sex","Dose","Alive","Dead","DCCI"])
        assert df["Dead"].ge(0).all() and df["Alive"].gt(0).all()
        # preserve integer risk-set recursion
        for dose,grp in df.groupby("Dose"):
            a=grp.Alive.to_numpy()
            d=grp.Dead.to_numpy()
            assert (a[1:]==a[:-1]-d[:-1]).all()
        with pd.ExcelWriter(p/(name+".xlsx"),engine="openpyxl") as w:
            df.to_excel(w,sheet_name="2021_24",index=False)
        meta.append(dict(key=name,truth=truth,theta_a=ta,theta_b=tb,
                         shape_a=shapea,shape_b=shapeb,pre=pre,post=post,
                         switch_week=switch,n_per_cohort=args.n,
                         start_iso="2021-24",followup_weeks=T,
                         deaths_a=int(df[df.Dose==1].Dead.sum()),
                         deaths_b=int(df[df.Dose==0].Dead.sum())))
    (p/"truth.json").write_text(json.dumps(meta,indent=2))
    print(f"GENERATED {len(CASES)} scenario workbooks at {p}")
if __name__=="__main__":main()
