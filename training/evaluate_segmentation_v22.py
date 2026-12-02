#!/usr/bin/env python3
"""Research-only batch Dice/IoU evaluator for independent expert masks.

No pretrained model, ground truth, or clinical claim is bundled with this script.
Input: {"cases":[{"case_id":"DEMO-001","split":"test","mask":"gt/001.png",
                  "prediction":"pred/001.png","expert_review":"reviewed"}]}.
Uses Pillow only when evaluating PNG masks. Run with --self-test for stdlib-only checks.
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import sys

def metrics(gold, pred):
    if len(gold) != len(pred):
        raise ValueError("Gold and prediction arrays differ in shape")
    if not gold:
        raise ValueError("Masks are empty")
    tp = fp = fn = 0
    for a, b in zip(gold, pred):
        a, b = bool(a), bool(b)
        tp += a and b
        fp += (not a) and b
        fn += a and (not b)
    gold_n, pred_n = tp + fn, tp + fp
    dice = (2*tp/(2*tp+fp+fn)) if gold_n+pred_n else 1.0
    iou = (tp/(tp+fp+fn)) if gold_n+pred_n else 1.0
    precision = tp/(tp+fp) if tp+fp else None
    recall = tp/(tp+fn) if tp+fn else None
    return dict(dice=round(dice,6),iou=round(iou,6),
                precision=round(precision,6) if precision is not None else None,
                recall=round(recall,6) if recall is not None else None,
                true_positive_pixels=tp,false_positive_pixels=fp,
                false_negative_pixels=fn,reference_foreground_pixels=gold_n,
                prediction_foreground_pixels=pred_n,
                empty_reference=gold_n==0)

def safe_file(root, relative):
    if not isinstance(relative,str):
        raise ValueError("Expected relative image path")
    path=(root/relative).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError("Missing or unsafe image path: "+str(relative))
    if path.suffix.lower() not in {".png",".tif",".tiff"}:
        raise ValueError("Masks must be lossless PNG/TIFF: "+str(relative))
    return path

def evaluate(manifest, root, include_train=False):
    try:
        from PIL import Image
    except ImportError as exc:
        raise RuntimeError("Install Pillow for mask evaluation: pip install Pillow") from exc
    cases=manifest.get("cases")
    if not isinstance(cases,list):
        raise ValueError("Manifest must contain a cases array")
    results=[]
    seen=set()
    for item in cases:
        if not isinstance(item,dict):
            raise ValueError("Each case must be an object")
        case_id=item.get("case_id")
        split=item.get("split")
        if not case_id or split not in ("train","validation","test"):
            raise ValueError("Each record requires case_id and train/validation/test split")
        if split=="train" and not include_train:
            continue
        if item.get("expert_review")!="reviewed":
            raise ValueError("Reference mask not independently marked expert-reviewed: "+str(case_id))
        pair=(case_id,item.get("image",item.get("mask")))
        if pair in seen:
            raise ValueError("Duplicate case/image pair: "+str(pair))
        seen.add(pair)
        gold_file=safe_file(root,item.get("mask") or item.get("gold_mask"))
        pred_file=safe_file(root,item.get("prediction") or item.get("pred_mask"))
        with Image.open(gold_file) as a, Image.open(pred_file) as b:
            if a.size != b.size:
                raise ValueError("Mask dimensions differ for "+str(case_id))
            g=[x>127 for x in a.convert("L").getdata()]
            p=[x>127 for x in b.convert("L").getdata()]
        scored=metrics(g,p)
        results.append(dict(case_id=case_id,split=split,gold_mask=str(gold_file.relative_to(root)),
                            pred_mask=str(pred_file.relative_to(root)),width=a.width,height=a.height,**scored))
    if not results:
        raise ValueError("No eligible expert-reviewed validation/test masks; cannot report accuracy")
    positives=[r for r in results if not r["empty_reference"]]
    return {
        "schema":"ltu-mopec-segmentation-evaluation/0.2",
        "status":"research_metrics_not_clinical_validation",
        "n_cases":len(results),"n_reference_positive":len(positives),
        "n_empty_reference":len(results)-len(positives),
        "macro_dice_positive_cases":round(sum(x["dice"] for x in positives)/len(positives),6) if positives else None,
        "macro_iou_positive_cases":round(sum(x["iou"] for x in positives)/len(positives),6) if positives else None,
        "case_results":results,
        "limitations":"Scores only mask overlap against supplied files; expert accuracy, independence, clinical utility, dataset rights and bias require external verification."
    }

def self_test():
    assert metrics([1,1,0,0],[1,0,1,0])["dice"] == 0.5
    assert metrics([1,1,0,0],[1,0,1,0])["iou"] == 0.333333
    assert metrics([0,0],[0,0])["empty_reference"]
    assert metrics([1,1],[1,1])["dice"] == 1
    assert metrics([1,0],[0,1])["dice"] == 0
    print("Segmentation metric self-tests: PASS")

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("manifest",nargs="?",type=Path)
    parser.add_argument("--root",type=Path)
    parser.add_argument("--out",type=Path,default=Path("segmentation_evaluation.json"))
    parser.add_argument("--include-train",action="store_true")
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test:
        self_test();return
    if not args.manifest or not args.root:
        parser.error("Manifest and --root are required outside --self-test")
    root=args.root.resolve()
    data=json.loads(args.manifest.read_text(encoding="utf-8"))
    result=evaluate(data,root,args.include_train)
    args.out.write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
    print("Evaluated",result["n_cases"],"case(s); macro Dice:",result["macro_dice_positive_cases"])
    print("Research-only metrics; no verified medical claims.")

if __name__=="__main__":
    main()
