#!/usr/bin/env python3
"""Evaluate source retrieval and abstention on independently reviewed Clippy questions.

This is an audit of a curated test file. It cannot determine medical truth from prose.
Correctness/support must be judged by an independent expert reviewing the exact
answer and referenced source text. Never call a broad webpage citation sufficient.

Input: {"corpus_version":"approved-2027-01","records":[{
 "id":"Q1","split":"test","expected_source_ids":["SOP-1:sec2"],
 "returned_source_ids":["SOP-1:sec2"],"expected_abstain":false,
 "actual_abstain":false,"expert_support_rating":"supported"}]}
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path

RATINGS={"supported","partly_supported","unsupported","not_reviewed"}
def evaluate(data):
    version=data.get("corpus_version")
    records=data.get("records")
    if not version or not isinstance(records,list) or not records:
        raise ValueError("Provide a corpus_version and independent test records")
    seen=set()
    tp=fp=fn=0
    abstention_correct=0
    supported=0;partly=0;unsupported=0;not_reviewed=0
    for i,r in enumerate(records):
        id=r.get("id")
        if not id or id in seen:raise ValueError("Unique question IDs required")
        seen.add(id)
        if r.get("split")!="test":raise ValueError("Audit only independently held-out test questions")
        expected=r.get("expected_source_ids")
        got=r.get("returned_source_ids")
        if not isinstance(expected,list) or not isinstance(got,list):
            raise ValueError("Explicit source ID arrays required")
        if len(expected)!=len(set(expected)) or len(got)!=len(set(got)):
            raise ValueError("Duplicate citations within a question")
        e,g=set(expected),set(got)
        tp+=len(e&g);fp+=len(g-e);fn+=len(e-g)
        if not isinstance(r.get("expected_abstain"),bool) or not isinstance(r.get("actual_abstain"),bool):
            raise ValueError("Explicit expert-defined abstention flags required")
        abstention_correct+=r["expected_abstain"]==r["actual_abstain"]
        rating=r.get("expert_support_rating","not_reviewed")
        if rating not in RATINGS:raise ValueError("Unsupported rating")
        if rating=="supported":supported+=1
        elif rating=="partly_supported":partly+=1
        elif rating=="unsupported":unsupported+=1
        else:not_reviewed+=1
    precision=tp/(tp+fp) if tp+fp else None
    recall=tp/(tp+fn) if tp+fn else None
    return {
      "schema":"ltu-mopec-rag-evaluation/0.1","corpus_version":version,"test_questions":len(records),
      "citation_precision":round(precision,5) if precision is not None else None,
      "citation_recall":round(recall,5) if recall is not None else None,
      "correct_abstention_fraction":round(abstention_correct/len(records),5),
      "answer_support":{"supported":supported,"partly_supported":partly,
                        "unsupported":unsupported,"not_reviewed":not_reviewed},
      "clinical_accuracy_verified":False,
      "limitations":"Citation IDs and support ratings are supplied externally. This script cannot judge clinical truth, source permissions, prompt injection resistance, or labeler independence."
    }
def self_test():
    inp={"corpus_version":"test-v1","records":[
        {"id":"1","split":"test","expected_source_ids":["A"],"returned_source_ids":["A"],
         "expected_abstain":False,"actual_abstain":False,"expert_support_rating":"supported"},
        {"id":"2","split":"test","expected_source_ids":["B"],"returned_source_ids":["C"],
         "expected_abstain":True,"actual_abstain":False,"expert_support_rating":"unsupported"}]}
    x=evaluate(inp)
    assert x["citation_precision"]==.5 and x["citation_recall"]==.5
    assert x["correct_abstention_fraction"]==.5
    print("RAG evaluator self-test PASS")
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("input",nargs="?",type=Path)
    ap.add_argument("--output",type=Path,default=Path("rag_evaluation.json"))
    ap.add_argument("--self-test",action="store_true")
    a=ap.parse_args()
    if a.self_test:self_test();return
    if not a.input:ap.error("Provide held-out expert-reviewed QA records")
    result=evaluate(json.loads(a.input.read_text(encoding="utf-8")))
    a.output.write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
    print("Evaluated",result["test_questions"],"questions; no clinical performance claim.")
if __name__=="__main__":main()
