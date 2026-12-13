# Same grouped-person generator as local benchmark.py. Synthetic only.
import numpy as np,pandas as pd,hashlib
from scipy.special import expit
from itertools import product
from pathlib import Path
from datetime import date,timedelta
T=156; N=240000; SEED=1261204; SWITCH=65; W=np.arange(T)
X,U,Q=np.array(list(product([0,1],[0,1],[0,1])),int).T
P=(np.where(X==1,.35,.65)*np.where(U==1,np.where(X==1,.40,.15),np.where(X==1,.60,.85))*np.where(Q==1,np.where(U==1,.24,.10),np.where(U==1,.76,.90)))
BASE=.00115*np.exp((.085/52.)*(W+.5))*(1+.35*np.exp(-.5*((W-80)/8)**2)*(W>=65))
S=[
('random_null',0,0,0,1,1,False,'fast'),
('random_harm',0,0,0,1.25,1.25,False,'fast'),
('random_benefit',0,0,0,.75,.75,False,'fast'),
('measured_selection_null',-1.5,0,0,1,1,False,'fast'),
('hidden_selection_null',-.9,-1.5,-2.,1,1,False,'fast'),
('hidden_selection_benefit',-.9,-1.5,-2.,.8,.8,False,'fast'),
('hidden_selection_harm',-.9,-1.5,-2.,1.25,1.25,False,'fast'),
('delayed_benefit',-.9,-.8,0,1,.70,False,'fast'),
('delayed_harm',-.9,-.8,0,1,1.4,False,'fast'),
('rollout_null',-.9,-1.5,-2.,1,1,True,'fast'),
('rollout_benefit',-.9,-1.5,-2.,.8,.8,True,'fast'),
('rollout_harm',-.9,-1.5,-2.,1.25,1.25,True,'fast'),
('slow_recovery_null',-.5,-.7,-3.,1,1,False,'slow'),
('late_shock_null',-.5,-.7,2.,1,1,False,'shock')]
R={'random_null','hidden_selection_null','slow_recovery_null','late_shock_null','rollout_benefit','delayed_harm'}
root=Path('/work/observational/inputs');root.mkdir(exist_ok=True,parents=True)
def gen(s,rng):
    name,sx,su,sq,ee,el,co,ht=s
    qcurve=1.6*np.exp(-W/18.) if ht=='fast' else 1.6*np.exp(-np.maximum(W-SWITCH,0)/12.) if ht=='slow' else .15+1.8*np.exp(-.5*((W-88)/13)**2)*(W>=65)
    hh=(.70*X+.85*U)[None,:]+qcurve[:,None]*Q[None,:]
    prob=expit(.65+sx*X+su*U+sq*Q)
    if rng is None: nt=N*P;v=nt*prob
    else: nt=rng.multinomial(N,P);v=rng.binomial(nt,prob)
    state=np.zeros((2,2,len(P)),float);state[0,0]=nt-v;state[1,1]=v
    ns=np.zeros((T,2,2,len(P)));ds=np.zeros_like(ns)
    for t in range(T):
        if co and t in (26,65):
            elig=state[:,0,:];pp=expit((-.35 if t==26 else -.6)+sx*X+su*U+sq*Q*np.exp(-t/18.))
            new=elig*pp if rng is None else rng.binomial(elig.astype(int),pp)
            state[:,0]-=new;state[:,1]+=new
        ns[t]=state
        H=BASE[t]*np.exp(hh[t])[None,None,:]*np.array([1,ee if t<SWITCH else el])[None,:,None]
        p=-np.expm1(-H);d=state*p if rng is None else rng.binomial(state.astype(int),p)
        ds[t]=d;state-=d
    assert np.allclose(ns[1:].sum(axis=2),(ns[:-1]-ds[:-1]).sum(axis=2),atol=1e-6)
    return ns.sum(axis=(2,3)),ds.sum(axis=(2,3))
def save(s,suffix,rng):
    n,d=gen(s,rng);rows=[];start=date.fromisocalendar(2021,24,1)
    for g in (0,1):
        r=np.rint(np.r_[n[:,g],n[-1,g]-d[-1,g]]).astype(np.int64)
        for t in range(T):
            dt=start+timedelta(days=int(7*t));rows.append((dt.isocalendar().week,dt,1950,'M',g,int(r[t]),int(r[t]-r[t+1]),0))
    df=pd.DataFrame(rows,columns=['ISOweekDied','DateDied','YearOfBirth','Sex','Dose','Alive','Dead','DCCI'])
    assert df.Dead.ge(0).all()
    key=s[0]+suffix
    with pd.ExcelWriter(root/(key+'.xlsx'),engine='openpyxl') as w:df.to_excel(w,sheet_name='2021_24',index=False)
    arr=df[['Dose','Alive','Dead']].to_numpy(dtype=np.int64)
    return key,hashlib.sha256(arr.astype('<i8').tobytes()).hexdigest()
hashes=[]
for i,s in enumerate(S):
    hashes.append(save(s,'',None))
    if s[0] in R:
        rng=np.random.default_rng(SEED+10007*i)
        for j in range(4):hashes.append(save(s,f'_r{j}',rng))
pd.DataFrame(hashes,columns=['fixture','sha256']).to_csv(root.parent/'fixture_hashes.csv',index=False)
print('prepared',len(hashes),'workbooks')
