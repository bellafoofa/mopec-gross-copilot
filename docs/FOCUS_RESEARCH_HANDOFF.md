# Mopec Gross Copilot · Focus / research handoff (December 2026)

**Live Focus interface:** https://mopec-gross-copilot.isabellachandler169.workers.dev/focus.html

**Scope:** LTU student research proof of concept for Mopec Objective 1 (gross-photo annotation copilot) with a bounded connection to Objective 2 (source-supported pathology knowledge retrieval). This is **not** Mopec's production software, an approved hospital system, a calibrated diagnostic image AI, or evidence that it reduces patient bills.

## 1. What changed and why

The older research UI had a large sidebar, several pages, a four-step tutorial, tiny controls, duplicated image options, and many unvalidated AI-related outputs. The Focus route places the specimen photograph in a single dominant canvas. Its toolbar only exposes Pan, Outline, Measure, Undo, Check quality, Analyze image, Results and Fit. A clearly visible Clippy button opens an on-demand panel; Help and technical settings live behind ? and More.

Selection/camera/billing integrations are **not** claimed; we intentionally did not add speculative barcode/LIS links to the main surface. Future Mopec integration should build on PathCam/Capture DX rather than duplicate existing specimen identification and imaging functionality.

The main screen works on browser-based phone, tablet and desktop layouts; simulated widths 360–1440px had zero horizontal overflow. Physical touchscreen, accessibility/assistive technology and hardware compatibility still need study.

## 2. Sponsor/clinical basis — user-supplied documents

The August 17, 2026 Mopec Statement of Work prioritizes:
- **Objective 1:** platform for annotating pathology images, model label suggestions, confidence framework, reviewer feedback and active learning.
- **Objective 2:** versioned pathology terminology / SOP / knowledge retrieval, source citations and traceability.
- Related future work: WSI dataset factory, annotation QA, broader CaptureDX workflow assistant.

The November 6 meeting notes with Mike, Roseann, Professor Peponis and the LTU team emphasize actual specimen workflow, accurate linked photo/case ID, hand-free capture/dictation, prioritized AI image analysis, tissue-specific model learning and a PA/pathologist reviewer. A large camera was reportedly discussed (~200MP) but exact imaging contract and lab approvals remain unverified. Roseann may help with approved datasets and annotation standards. Peponis recommended observing PAs at work; these observations and patient-related testing are not documented as completed.

Mopec mentioned a **potential** 40–70% reduction in annotation effort as a sponsor goal, not a measured result. The meeting minutes mention billing and specimen sampling possibilities but do not establish any approved AI billing/diagnosis workflow or actual reduction in patient charges. Preserve those boundaries.

## 3. Working Focus functions (research only)

- Read only public photo library of attributed gross specimen images or import local approved JPEG/PNG/WebP. Selected source and its title are metadata, **not model inference or independent ground truth**.
- Use the canvas to pan/zoom, trace manually and compare AI-box proposals. Model suggestions are pending until accepted, rejected or redrawn.
- Local image QC reports dimensions, clipped bright/dark proportions, mean brightness and Laplacian edge measure. These are *computer-vision heuristics*, not sensitivity-validated clinical image adequacy. A "no flags" result is not a clinical pass.
- Manual distance tools report pixels until an operator calibrates a known ruler segment; camera perspective and physical calibration accuracy are not machine verified.
- Cloud research models are user-triggered; the default **Quick preview** uses existing Cloudflare Mistral Small 3.1; an optional Qwen 3.8 27B alternative is behind More. Exact model ID and elapsed time are captured. The model never supplies validated diagnostic confidence.
- Clippy answers text and image questions using a research LLM, can include image data when authorized, and links to LTU student draft references where available. Current source retrieval is a limited local draft library, **not Ashlyn's production RAG, not Mopec SOP approval, not CAP-licensed corpus**. User evaluation feedback is exportable.
- Review & export produces normalized region coordinates, image source, screen measurements, unreviewed/accepted/rejected/replaced regions, QC and model details, and explicit research status. In Dataset & validation, an **Export manual mask PNG** action rasterizes accepted manual polygons at the original image dimensions as a binary white-target/black-background candidate mask (browser-size limit 16 megapixels). **It is not ground truth until independently expert reviewed and matched to the source image.** No clinical signoff or patient identifiers.

## 4. What a confidence score would *really* require

Never call a language model's self-assigned `visual_support_pct` the probability of a correct diagnosis. The current Focus UI hides those values. Proper approaches depend on the task:

1. Define one target (e.g. kidney specimen/background mask, renal sinus fat boundary, gross lesion ROI). Include an "unknown/not assessable" class and annotation instructions agreed by qualified PAs/pathologists.
2. Use documented expert-reviewed reference annotations; reconcile disagreements between reviewers. Ideally maintain independent double labels and adjudication, with evidence of reviewer qualifications and inter-annotator agreement.
3. Train on permitted, representative images with a **case-level** split. Lock test cases before model tuning; evaluate other facilities/cameras, age groups/tissue variants and failure modes separately where available and ethically appropriate.
4. **Segmentation:** compute Dice/IoU versus expert masks and report omission/commission errors, small-object performance, failures and calibration where probabilities actually exist. **Detection:** sensitivity, precision, recall, false positives per image, localization and calibration of objectness scores if supported. **Classification:** AUROC/AUPRC, sensitivity/specificity at prespecified thresholds, confidence intervals, Brier score, ECE and calibration plots. These are different measures; don't substitute one for another.
5. Reserve a prospectively validated calibration split (or other prespecified calibration plan) and independent test set. A model softmax number is not automatically a calibrated probability; many foundation-model verbal scores are not probabilistic at all.
6. Choose a review/abstention threshold with the institution based on consequences of misses, reviewer burden and case mix. The user-proposed "85% confidence" remains **a discussion target**, not measured accuracy or permission to automate a clinical decision.
7. Report human-with-AI performance: correction time, clinician error rate, overlooked findings, added steps and downstream false reassurance. Validate again after model/data drift or software changes.

`training/audit_confidence.py` supports *research scoring* of held-out expert-reviewed binary model probabilities. It cannot independently determine whether the expert labels are true or whether the model is fit for clinical use.

## 5. Ground truth and model training — implemented offline tooling

The website exports **candidate research annotations and operator-accepted manual binary masks**. It does not verify professional credentials or convert a proposed AI bounding box into an expert mask. To actually train a segmentation baseline using permitted data, follow an authorized offline pipeline. No patient data or proprietary dataset is bundled with the repo.

1. Obtain approved images + expert-generated binary masks for one specific gross-photo task. Record individual rights to annotate, train and demo. Ensure institutional de-identification and provider permissions.
2. Make a JSON manifest with unique anonymous `case_id`, `organ`, `image`, `mask`, `source_url`, `license`, `expert_review: reviewed`, `deidentified_verified: true`. Do not mix images from the same specimen across train, validation, test.
3. Validate hashes and make case-level splits:
   `python training/prepare_manifest.py data/manifest.json --root data --out data/checked_manifest.json`
4. Install PyTorch, NumPy, Pillow in an approved research environment, then train a **small U-Net from scratch** on this one binary task:
   `python training/train_unet_baseline.py data/checked_manifest.json --root data --task "kidney foreground" --out output/research_unet.pt --epochs 15`
   The script now rechecks each image/mask SHA-256 before fitting, selects on validation Dice and reports held-out test metrics. A checkpoint and JSON report are created only after actual training with a complete verified manifest. This is *not* a trained SAM/MedSAM model and cannot be assumed to perform well.
5. A separate full-resolution mask comparison tool is `training/evaluate_segmentation_v22.py`. The website's imported-reference mask preview can be resampled; offline measurement should be preferred for any formal report. To add exported manual masks to the training manifest, independently review every mask against the exact source image, confirm class definitions and file dimensions, record true reviewer provenance and rights, and only then mark expert_review as reviewed.
6. A future specialized deployment to Mopec hardware needs model-serving API, authentication, dataset governance and training validation. Current web app does **not** load PyTorch checkpoints, upload masks to a training service or run training in the browser.

## 6. Objective 2 / Clippy evidence and improvement

- Expert teams should define a corpus of *approved, versioned* references with exact permissible use, stable document/section IDs and update rules. CAP's current protocol terms require explicit authorization for protocol incorporation into AI/ML systems; don't scrape these documents into an unauthorized vector database.
- Evaluate retrieval separately from answer generation. The available `training/evaluate_clippy_rag.py` accepts externally expert-rated test questions and checks source IDs, abstention and expert answer-support labels. It is not a fully connected retrieval evaluator or medical truth oracle.
- Create a reference QA set containing expected passage(s), unsupported/ambiguous questions, changes in protocol editions, patient-specific queries that should refuse, and prompts with misleading source titles or altered image notes. Keep questions separate from the model's training set.
- Do not automatically retrain from chat thumbs up/down or operator-accepted model guesses. Those are flagged candidate feedback pending expert and data-use review.
- The Focus UI exports a separate bounded Objective 2 adapter context; there is **no live graph/vector/RAG integration** yet. Ashlyn's actual service and approved source corpus are required for this next step.

## 7. QC and human factors validation plan

A strong first proof-of-concept should test one expert-defined gross feature (e.g. background/specimen boundary) rather than many organ/disease classes with no ground truth.

For the same set of approved specimen photos, have PAs complete:
- Manual baseline: inspect, mark target and document time/errors.
- AI-assisted: inspect same task on matched separate cases, accept/modify/reject suggestions, document time/errors.
- Failure cases: blur, specular reflections, low resolution, incomplete/rotated specimen, wrong metadata, no scale, ambiguous histology, network failure, Qwen timeout, model source disagreement, long assistant answer, repeated cases.
- Record number of corrections, annotation overlap against independent masks, missed positives, false positives, user steps, mental effort and usability ratings, not only raw model speed.
- Accessibility: touchscreen/gloves, keyboard, larger type/contrast, color-vision deficiency, foot pedal/voice limitations, iPad landscape/portrait and poor Wi-Fi. Physical-device tests remain pending.

The more relevant benefit is less unnecessary PA documentation/annotation labor without increasing missed findings or confusion. Mopec must decide if proposed functionality duplicates PathCam before building an integration.

## 8. Patient safety, scope and billing

The public demo does not store PHI and must not be used with real patients. Actual clinical deployment would need role-based access, an approved secure installation (possibly on premises), full source and model audit logs, rights management, identity/case association, integration tests, clinical risk management, and applicable institutional and regulatory review.

**Do not claim that fewer photographs, fewer tissue blocks, or AI image findings alone establish a different diagnosis, stage, surgical-pathology code, or lower patient bill.** CPT pathology billing and patient payment depend on the service and payer/hospital process. Investigate costs separately with a certified pathology coder and lab management after demonstrating clinical safety.

## 9. Verification status and known gaps (December 2, 2026)

**Confirmed in automated/browser research tests:** redesigned UI loads the real public CDC kidney photo; local QC runs; manual polygon tool works; source-aware Clippy accepts questions; 4 Qwen/Mistral proposed regions received on separate public tests; QC and region proposals remain visible after errors; simulated 360–1440px layouts do not horizontally overflow; JavaScript syntax and standalone Python self-tests run through GitHub Actions.

**Observed actual model performance, not clinical metrics:** one quick Mistral gross-photo request returned 4 proposals in 8.9 seconds, and a text-only Clippy response in about 5 seconds. Qwen sometimes works, but a Focus request also timed out after ~55 seconds. These isolated observations are **not** repeatable performance distributions or diagnostic validation.

**Still missing:** PA/pathologist usability testing, independent expert reference masks, permissioned patient/proprietary datasets, independent device/site holdout evaluation, verified calibrated model probabilities, validated image-QC thresholds, real model serving for trained segmentation, actual Ashlyn RAG connection, hospital security approvals, LIS/EMR integration, billing impact study and a deployed medical-device quality system.

## 10. Public reference links

- Mopec PathCam product: https://www.mopec.com/pathcam/
- ASCP PA practice analysis (gross photography, QC roles): https://www.ascp.org/boc/docs/default-source/value-of-credentials/practice-analysis-report-for-pathologists%27-assistant-examination-%28pa%29.pdf
- FDA / international good machine learning practice: https://www.fda.gov/media/153486/download
- CAP protocol terms, verify before any AI training or RAG use: https://www.cap.org/protocols-and-guidelines/cancer-protocols/current-cancer-protocols/
- Gross specimen photography principles: https://pubmed.ncbi.nlm.nih.gov/26851666/
- AI calibration/evaluation overview: https://www.ncbi.nlm.nih.gov/books/NBK597473/

This document distinguishes user-provided sponsor notes, public published guidance and behavior actually tested in the student app.
