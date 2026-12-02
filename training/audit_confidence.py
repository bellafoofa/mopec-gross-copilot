#!/usr/bin/env python3
"""Measure held-out binary-classifier calibration on independently expert-reviewed records.

Do not run on a language model's self-reported visual_support_pct. That is not
a calibrated probability. Requires a frozen model, one case/row and independent labels.

Input: {"model_id":"...", "task":"...", "cases":[
 {"case_id":"DEMO001","split":"test","probability":0.7,
  "expert_label":1,"expert_review":"reviewed","site":"lab-A"}]}
"""
from __future__ import annotations
import argparse
import json
from math import log
from pathlib import Path

def validate(data):
    rows=data.get("cases")
    if not isinstance(rows,list) or not rows:
        raise ValueError("cases must be a nonempty array")
    if not data.get("model_id") or not data.get("task"):
        raise ValueError("Document a frozen model_id and a defined target task")
    seen=set()
    for r in rows:
        if r.get("split")!="test":raise ValueError("Calibration report uses only held-out test records")
        if r.get("expert_review")!="reviewed":raise ValueError("All ground truth labels must be expert reviewed")
        p=r.get("probability")
        if isinstance(p,bool) or not isinstance(p,(float,int)) or not 0<=p<=1:
            raise ValueError("Model probability must be a number in [0,1]")
        y=r.get("expert_label")
        if y not in (0,1) or isinstance(y,bool):raise ValueError("expert_label must be binary 0 or 1")
        case=r.get("case_id")
        if not isinstance(case,str) or not case.strip() or case in seen:
            raise ValueError("Each case_id must be unique and nonempty")
        seen.add(case)
    return rows

def calibration(data,bins=10):
    rows=validate(data)
    n=len(rows)
    buckets=[[] for _ in range(bins)]
    for r in rows:
        p=r["probability"]
        buckets[min(bins-1,int(p*bins))].append(r)
    table=[];ece=0.
    for i,group in enumerate(buckets):
        if not group:continue
        mean_p=sum(r["probability"] for r in group)/len(group)
        observed=sum(r["expert_label"] for r in group)/len(group)
        ece+=len(group)/n*abs(mean_p-observed)
        table.append({"range":[i/bins,(i+1)/bins],"n":len(group),
                      "mean_predicted":round(mean_p,5),"fraction_positive":round(observed,5)})
    brier=sum((r["probability"]-r["expert_label"])**2 for r in rows)/n
    logloss=-sum(r["expert_label"]*log(max(1e-12,r["probability"]))+
                 (1-r["expert_label"])*log(max(1e-12,1-r["probability"])) for r in rows)/n
    tp=sum(r["probability"]>=.5 and r["expert_label"]==1 for r in rows)
    fp=sum(r["probability"]>=.5 and r["expert_label"]==0 for r in rows)
    tn=sum(r["probability"]<.5 and r["expert_label"]==0 for r in rows)
    fn=sum(r["probability"]<.5 and r["expert_label"]==1 for r in rows)
    return {
      "schema":"ltu-mopec-confidence-audit/0.1","model_id":data["model_id"],
      "task":data["task"],"test_n":n,"positives":tp+fn,"negatives":tn+fp,
      "ece_10_bins":round(ece,5),"brier_score":round(brier,5),
      "log_loss":round(logloss,5),"calibration_bins":table,
      "threshold_0_5":{"tp":tp,"fp":fp,"tn":tn,"fn":fn},
      "not_independently_verified_by_this_script":True,
      "clinical_calibration_established":False,
      "required_before_clinical_confidence":"Independent expert labels, prespecified test plan, enough cases and positive examples, subgroup/site/device analysis, intervals, model version, prospective validation, and human factors testing."
    }

def self_test():
    a={"model_id":"frozen-v1","task":"binary research label",
       "cases":[{"case_id":str(i),"split":"test","probability":p,
                 "expert_label":y,"expert_review":"reviewed"}
                for i,(p,y) in enumerate([(0.9,1),(0.1,0),(0.4,1),(0.6,0)])]}
    r=calibration(a)
    assert r["test_n"]==4
    assert abs(r["brier_score"]-.185)<1e-9
    assert r["threshold_0_5"]=={"tp":1,"fp":1,"tn":1,"fn":1}
    print("Confidence audit self-test: PASS")

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("records",nargs="?",type=Path)
    ap.add_argument("--out",type=Path,default=Path("calibration_report.json"))
    ap.add_argument("--self-test",action="store_true")
    args=ap.parse_args()
    if args.self_test:self_test();return
    if not args.records:ap.error("Provide a held-out expert-reviewed prediction manifest")
    r=calibration(json.loads(args.records.read_text(encoding="utf-8")))
    args.out.write_text(json.dumps(r,indent=2)+"\n",encoding="utf-8")
    print("Audited",r["test_n"],"records. Research metrics only; clinical confidence not established.")

if __name__=="__main__":main()
