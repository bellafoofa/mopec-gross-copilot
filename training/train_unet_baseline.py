#!/usr/bin/env python3
"""Small baseline gross-photo segmentation trainer (NOT a validated clinical model).

Requires: pip install torch numpy Pillow
Requires prior independent expert mask review and approved data-use rights.
This intentionally trains from scratch to establish a transparent baseline;
it does not claim to implement or outperform MedSAM, SAM or Mopec's models.

Input is the checked_manifest.json created with prepare_manifest.py.
The ONLY intended task is one expert-defined binary gross-image mask.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import random
from pathlib import Path

def safe_path(root:Path,rel:str)->Path:
    if not isinstance(rel,str) or not rel:
        raise ValueError("Missing source or mask file path")
    p=(root/rel).resolve()
    if not p.is_relative_to(root.resolve()) or not p.is_file():
        raise ValueError("Missing or unsafe dataset file: "+rel)
    return p

def validate_manifest(rows,root):
    if not isinstance(rows,list) or not rows:
        raise ValueError("Manifest must contain a nonempty cases array")
    splits={"train":[],"validation":[],"test":[]}
    group_splits={}
    for i,r in enumerate(rows):
        case=str(r.get("case_id") or "")
        if not case or case.lower().startswith(("patient","mrn","phi")):
            raise ValueError("Use only anonymous research case identifiers")
        split=r.get("split")
        if split not in splits:
            raise ValueError("Record must have train/validation/test split")
        if case in group_splits and group_splits[case]!=split:
            raise ValueError("Same case appears in more than one split")
        group_splits[case]=split
        if r.get("annotation_status")!="reviewed" or not r.get("mask"):
            raise ValueError("Every mask must be marked independently reviewed")
        if not str(r.get("license") or "").strip() or not str(r.get("source_url") or "").startswith("https://"):
            raise ValueError("Record must contain source and permission metadata")
        if not r.get("sha256") or not r.get("mask_sha256"):
            raise ValueError("Run the manifest verifier and record content hashes first")
        im=safe_path(root,r["image"]);mask=safe_path(root,r["mask"])
        for verified_file,expected_hash in ((im,r["sha256"]),(mask,r["mask_sha256"])):
            digest=hashlib.sha256()
            with verified_file.open("rb") as file:
                for block in iter(lambda:file.read(1024*1024),b""):
                    digest.update(block)
            if digest.hexdigest()!=expected_hash:
                raise ValueError("SHA-256 mismatch: "+str(verified_file)+"; do not train on changed data")
        if im.suffix.lower() not in (".jpg",".jpeg",".png",".webp",".tif",".tiff"):
            raise ValueError("Unsupported image format")
        if mask.suffix.lower() not in (".png",".tif",".tiff"):
            raise ValueError("Reference mask must be lossless PNG/TIFF")
        splits[split].append(r)
    if any(not items for items in splits.values()):
        raise ValueError("Independent train, validation, and test splits are each required")
    return splits

def torch_train(data,root,args):
    import numpy as np
    import torch
    from PIL import Image
    from torch import nn
    from torch.utils.data import Dataset, DataLoader

    splits=validate_manifest(data["cases"],root)
    torch.manual_seed(args.seed);np.random.seed(args.seed);random.seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
    device=torch.device("cuda" if torch.cuda.is_available() and not args.cpu else "cpu")

    class Images(Dataset):
        def __init__(self,rows):self.rows=rows
        def __len__(self):return len(self.rows)
        def __getitem__(self,i):
            r=self.rows[i]
            with Image.open(safe_path(root,r["image"])) as obj:
                original=obj.convert("RGB");sz=original.size
                x=original.resize((args.size,args.size),Image.Resampling.BILINEAR)
                x=np.asarray(x,dtype="float32").transpose(2,0,1)/255
            with Image.open(safe_path(root,r["mask"])) as obj:
                if obj.size!=sz:
                    raise ValueError("Mask and source dimensions differ for "+str(r["case_id"]))
                m=np.asarray(obj.convert("L").resize((args.size,args.size),Image.Resampling.NEAREST),dtype="uint8")
            y=(m>=128).astype("float32")[None]
            return torch.from_numpy(x),torch.from_numpy(y)

    class Unit(nn.Module):
        def __init__(self,inp,out):
            super().__init__()
            self.layers=nn.Sequential(nn.Conv2d(inp,out,3,padding=1),nn.ReLU(inplace=True),
                nn.Conv2d(out,out,3,padding=1),nn.ReLU(inplace=True))
        def forward(self,x):return self.layers(x)
    class UNet(nn.Module):
        def __init__(self):
            super().__init__()
            self.d1=Unit(3,24);self.d2=Unit(24,48);self.d3=Unit(48,96)
            self.pool=nn.MaxPool2d(2);self.up2=nn.ConvTranspose2d(96,48,2,stride=2)
            self.u2=Unit(96,48);self.up1=nn.ConvTranspose2d(48,24,2,stride=2)
            self.u1=Unit(48,24);self.final=nn.Conv2d(24,1,1)
        def forward(self,x):
            a=self.d1(x);b=self.d2(self.pool(a));c=self.d3(self.pool(b))
            d=self.u2(torch.cat([self.up2(c),b],dim=1))
            return self.final(self.u1(torch.cat([self.up1(d),a],dim=1)))

    loader=lambda rows,shuffle:DataLoader(Images(rows),batch_size=args.batch_size,shuffle=shuffle,
                                           num_workers=0,pin_memory=device.type=="cuda")
    train_loader=loader(splits["train"],True);val_loader=loader(splits["validation"],False)
    test_loader=loader(splits["test"],False)
    model=UNet().to(device);optimizer=torch.optim.AdamW(model.parameters(),lr=args.lr)
    bce=nn.BCEWithLogitsLoss()
    def loss_fn(logits,y):
        probs=torch.sigmoid(logits)
        dice=(2*(probs*y).sum(dim=(1,2,3))+1)/((probs+y).sum(dim=(1,2,3))+1)
        return bce(logits,y)+(1-dice).mean()
    def assess(ld):
        model.eval();results=[]
        with torch.no_grad():
            for x,y in ld:
                logits=model(x.to(device));pred=(logits.sigmoid()>=.5).cpu()
                for p,t in zip(pred,y>=.5):
                    inter=(p&t).sum().item();total=p.sum().item()+t.sum().item()
                    union=(p|t).sum().item()
                    results.append({"dice":(2*inter/total if total else 1.),
                                    "iou":(inter/union if union else 1.),
                                    "reference_empty":t.sum().item()==0})
        positives=[r for r in results if not r["reference_empty"]]
        return {"n":len(results),"positive_n":len(positives),
                "dice_macro_positive":sum(r["dice"] for r in positives)/len(positives) if positives else None,
                "iou_macro_positive":sum(r["iou"] for r in positives)/len(positives) if positives else None,
                "n_empty_reference":len(results)-len(positives)}
    best=-1.;best_epoch=0
    out=args.out.resolve();out.parent.mkdir(parents=True,exist_ok=True)
    for epoch in range(1,args.epochs+1):
        model.train();loss_sum=0.;steps=0
        for x,y in train_loader:
            optimizer.zero_grad();pred=model(x.to(device));loss=loss_fn(pred,y.to(device))
            loss.backward();optimizer.step();loss_sum+=loss.item();steps+=1
        val=assess(val_loader);score=val["dice_macro_positive"]
        print("epoch",epoch,"train_loss",round(loss_sum/max(1,steps),5),
              "val_macro_dice",None if score is None else round(score,4))
        if score is not None and score>best:
            best=score;best_epoch=epoch
            torch.save({"weights":model.state_dict(),"epoch":epoch,
                        "model_architecture":"small_unet_24ch","task":args.task,
                        "input_size":args.size,"validation_dice":score,
                        "split_strategy":"provided case-level manifest",
                        "model_status":"research_unvalidated"},out)
    if best_epoch==0:
        raise ValueError("Validation set has no positive reference regions; cannot select model")
    checkpoint=torch.load(out,map_location=device,weights_only=False)
    model.load_state_dict(checkpoint["weights"])
    test=assess(test_loader)
    manifest_hash=hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()
    report={"schema":"ltu-mopec-unet-baseline/0.1","task":args.task,"model":"unet_24ch_from_scratch",
      "training_case_count":len(splits["train"]),"validation_case_count":len(splits["validation"]),
      "test_case_count":len(splits["test"]),"epochs":args.epochs,"selected_epoch":best_epoch,
      "input_size":args.size,"device":str(device),"val_positive_dice":best,
      "held_out_test":test,"checked_manifest_sha256":manifest_hash,
      "clinical_validation":False,"status":"research baseline only",
      "known_limits":"No clinician reliability, independent site/device generalization or clinical use approval."}
    reportfile=out.with_suffix(".evaluation.json")
    reportfile.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print("Wrote research-only model",out,"and report",reportfile)

def self_test():
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        (root/"1.png").write_bytes(b"test")
        rows=[{"case_id":f"CASE{i}","split":sp,"annotation_status":"reviewed",
             "image":"1.png","mask":"1.png","license":"Permission record",
             "source_url":"https://example.org/test","sha256":hashlib.sha256(b"test").hexdigest(),"mask_sha256":hashlib.sha256(b"test").hexdigest()}
              for i,sp in enumerate(["train","validation","test"])]
        splits=validate_manifest(rows,root)
        assert all(len(v)==1 for v in splits.values())
        rows[1]["case_id"]=rows[0]["case_id"]
        try:validate_manifest(rows,root);raise AssertionError("Leakage test failed")
        except ValueError:pass
    print("Manifest gate self-tests: PASS; no model trained.")

def main():
    p=argparse.ArgumentParser()
    p.add_argument("manifest",nargs="?",type=Path)
    p.add_argument("--root",type=Path)
    p.add_argument("--out",type=Path,default=Path("research_unet.pt"))
    p.add_argument("--task",default="one expert-defined gross-tissue region")
    p.add_argument("--epochs",type=int,default=8)
    p.add_argument("--batch-size",type=int,default=4)
    p.add_argument("--size",type=int,default=256)
    p.add_argument("--lr",type=float,default=.001)
    p.add_argument("--seed",type=int,default=42)
    p.add_argument("--cpu",action="store_true")
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    if args.self_test:self_test();return
    if not args.manifest or not args.root:p.error("Manifest and --root required")
    if args.size<64 or args.size>1024 or args.size%4:
        p.error("Size must be a multiple of 4 between 64 and 1024")
    if not 1<=args.epochs<=1000 or args.batch_size<1 or args.lr<=0:p.error("Invalid training parameters")
    data=json.loads(args.manifest.read_text(encoding="utf-8"))
    torch_train(data,args.root.resolve(),args)

if __name__=="__main__":main()
