# Parse genuine KCOR output workbooks, not estimated substitutes.
from pathlib import Path
import pandas as pd
import re,sys,hashlib
root=Path('/tmp/kcor-holdout-20261204/observational')
rows=[]
for f in sorted((root/'inputs').glob('*.xlsx')):
    s=f.stem; od=root/'outputs'/s; out=od/'result.xlsx'
    if not out.exists(): continue
    x=pd.read_excel(out,'dose_pairs')
    z=x[(x.YearOfBirth==1950)&(x.Dose_num==1)&(x.Dose_den==0)].sort_values('t')
    if len(z)!=156: raise ValueError((s,len(z),z.t.tolist()))
    r=z.iloc[-1]; diag=pd.read_excel(out,'theta0_diagnostics')
    fit=diag[diag.YearOfBirth==1950].set_index('Dose')
    txt=(od/'stdout.txt').read_text()
    flags=re.findall(r'2021_24: any_non_ok_status=(True|False), quality_flag=(True|False)',txt)
    if not flags: raise ValueError(('missing diagnostic flag',s))
    nonok,flag=flags[-1]
    inp=pd.read_excel(f,sheet_name='2021_24')[['Dose','Alive','Dead']].to_numpy().astype('<i8')
    rows.append(dict(fixture=s, kcor=r.KCOR,ci_lo=r.CI_lower,ci_hi=r.CI_upper,theta_num=r.theta_num,theta_den=r.theta_den,num_status=r.theta0_status_num,den_status=r.theta0_status_den,any_non_ok=nonok,quality_flag=flag,fit_rms1=fit.loc[1,'fit_residual_rms'],fit_rms0=fit.loc[0,'fit_residual_rms'],khat1=fit.loc[1,'k_hat'],khat0=fit.loc[0,'k_hat'],sha256=hashlib.sha256(inp.tobytes()).hexdigest()))
p=pd.DataFrame(rows);p.to_csv(root/'production_results.csv',index=False,float_format='%.10g')
print('RESULT COUNT',len(p))
print(p.to_csv(index=False,float_format='%.9g'))
