#!/usr/bin/env python3
"""Parse unchanged production KCOR v7.6 outputs from one synthetic fixture per case."""
from pathlib import Path
import json,re,hashlib
import numpy as np
import pandas as pd
ROOT=Path("/tmp/kcor-holdout-20261204")
S={x["key"]:x for x in json.loads((ROOT/"inputs/truth.json").read_text())}
rows=[]
for key,truth in S.items():
    dest=ROOT/"outputs"/key
    file=dest/"result.xlsx"
    entry={"scenario":key,"causal_truth":truth["truth"],"true_pre_HR":truth["pre"],"true_post_HR":truth["post"],
           "n_per_group":truth["n_per_cohort"],"estimator_version":"v7.6 pinned",
           "source_commit":"13fea2f962ef7da41b299e45a5c0c58c472f0c31"}
    if not file.exists():
        entry["run_status"]="not-produced"
        rows.append(entry)
        continue
    try:
        x=pd.read_excel(file,sheet_name="dose_pairs")
        x=x[(x["YearOfBirth"]==1950)&(x["Dose_num"]==1)&(x["Dose_den"]==0)]
        x=x.sort_values("Date")
        assert len(x)>100, len(x)
        last=x.iloc[-1]
        entry.update(run_status="completed",last_week_date=str(last.Date),
                     final_KCOR=float(last.KCOR),CI_lower=float(last.CI_lower),
                     CI_upper=float(last.CI_upper),
                     theta_vax=float(last.theta_num),theta_unvax=float(last.theta_den),
                     status_vax=str(last.theta0_status_num),status_unvax=str(last.theta0_status_den),
                     abnormal_fit=str(last.abnormal_fit),
                     normalized_week_data_rows=int(len(x)))
        y=pd.read_excel(file,sheet_name="theta0_diagnostics")
        y=y[y["YearOfBirth"]==1950]
        for dose,role in [(1,"vax"),(0,"unvax")]:
            match=y[y.Dose==dose]
            if not match.empty:
                z=match.iloc[0]
                entry["theta0_diag_"+role]=str(z["status"])
                entry["quiet_rms_"+role]=float(z["fit_residual_rms"])
                entry["quiet_max_"+role]=float(z["fit_residual_max"])
                entry["n_quiet_"+role]=int(z["n_quiet_bins"])
                entry["theta_iter_"+role]=int(z["n_iter"])
        stdout=(dest/"stdout.txt").read_text()
        match=re.search(r"quality_flag=([^\s,]+)",stdout)
        entry["printed_quality_flag"]=match.group(1) if match else "not_seen"
    except Exception as e:
        entry.update(run_status="parse_failed",error=str(e))
    rows.append(entry)
df=pd.DataFrame(rows)
out=ROOT/"production_kcor_v76_results.csv"
df.to_csv(out,index=False,float_format="%.9g")
print(df[["scenario","causal_truth","run_status","final_KCOR","theta_vax","theta_unvax","status_vax","status_unvax","abnormal_fit","printed_quality_flag"]].to_string(index=False))
print("CSV",out, "SHA256",hashlib.sha256(out.read_bytes()).hexdigest())
print("COMPLETE",len(df[df.run_status=="completed"]),"of",len(df))
