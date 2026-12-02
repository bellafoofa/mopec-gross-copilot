# Mopec Insight · Clinical workflow, image quality, datasets, and model evidence
**LTU Senior Design / Mopec sponsor research · December 2, 2026**

## Executive design decisions
This work is a testable product-quality interface built around Mopec's CaptureDX/PathCam style, not a rebuilt hospital LIS. The previous Focus and Classic versions remain in the repository. The Insight page restores a **flat, square-edged left sidebar** and keeps the assistant visible on larger screens and one click away on smaller screens. Its planned modules align with the sponsor statement of work: (1) Annotation Copilot; (2) RAG/knowledge system; related image QC, dataset factory and workflow assistant functionality.

The sponsor notes dated September 8 and November 6, 2026 mention barcode/camera-led accession lookup, hands-free interaction, a stronger AI Analysis tab, tissue-specific models, gross-photo data, potential local/offline AI and expert feedback. The team has screenshots but not an authorized Mopec alpha software codebase or a signed data-use agreement. Therefore this website uses public or expressly permitted research photographs, not actual hospital integrations. An educational public site is **not a HIPAA-compliant medical information system**, even if the browser shows only a case ID.

### Critical boundary
The signed-project draft explicitly states that deliverables are research prototypes and are *not intended for clinical or diagnostic use*. A convincing professional visual design does not override that. Never upload patient-identifiable documents, patient labels, private Mopec camera data, or copyrighted SOP collections to this hosted demo without approved data and infrastructure.

## 1. Provenance and reference standards before AI training
**CLAIM 2024** advises the phrase *reference standard*, rather than assuming all annotations called "ground truth" are genuinely correct. A source-provided title ("renal cell carcinoma") proves how the teaching photograph is described, not that a bounding box or pixel mask is independently expert-verified.

Different outcomes need different references:

| Output | Minimum reference needed | Appropriate evaluation |
|---|---|---|
| Specimen/organ **classification** | Tissue identity from verified accession/operative/pathology records, independently adjudicated as needed | Per-class precision, recall, sensitivity, specificity, AUROC/AUPRC (where suitable), confusion matrix |
| **Detection** of lesions/landmarks | PA/pathologist independently drawn bounding boxes, with explicit definitions and "not visible" cases | Box IoU, precision/recall, mAP, missed lesions per case, false positives per image |
| **Segmentation** of specimen/anatomical regions | Expert pixel masks or polygons, duplicate expert labels and adjudication for ambiguous tissue | Dice, IoU, boundary error, missed area, volume/size error after calibration |
| **Diagnosis** or differential suggestions | Independent final pathology reports (microscopy, immunohistochemistry and other results where relevant), carefully separated from gross photograph input | Disease-specific diagnostic accuracy, calibration, abstention and human–AI impact with out-of-distribution cases |
| Image **QC** | Expert-labeled acceptable/unacceptable images and type-specific image artifacts on equipment representative of the target installation | Defect sensitivity/precision, missed inadequate images, false recapture recommendations, repeatability |
| **Confidence score** | Frozen model outputs and independent, representative held-out labels, separately calibrated probabilities | Reliability diagrams, Brier/ECE, calibration slope, subgroup intervals, threshold error rates |

The current multimodal API predicts free text and optional rough rectangles. Its self-generated percentages are *not* calibrated. In the UI, display **not calibrated** rather than a false 90% claim. A binary color-region grower and manual brush are **local image-processing tools**, not a trained medical segmentation model. The small baseline U-Net in \`training/train_unet_baseline.py\` can fit only after you supply permitted data and expert masks; no new training was run or claimed here.

### Independent reference workflow
1. Decide *one* first gross task with Roseann and a practicing PA; example: delineate gross kidney specimen versus blue background, not diagnose stage.
2. Define anatomy, excluded features, imaging plane, source labels, incomplete/normal/ambiguous conditions and how to abstain.
3. Obtain permissioned images with verified source, specimen and camera metadata. Document image-level rights for storage, annotation, retraining, redistribution and public demonstration separately.
4. Ask two qualified reviewers to label blinded cases independently; adjudicate meaningful disagreement. Record credentials/roles rather than assuming any website visitor is a PA.
5. Split at **patient/specimen case level** before training and keep facility/camera hold-outs. Do not place crops of the same specimen in train and test sets.
6. Freeze an evaluation set, optimize only on train/validation, calibrate separately when probabilities exist, then evaluate once on held-out external cases. Publish failures and intervals, not only averages.
7. Export reviewer feedback as candidate annotations. Only after approved expert adjudication should labels enter a training set. Retraining requires a versioned, audited, reversible release — **never automatic self-learning directly from a live clinician correction**.
8. Track model/dataset versions, preprocessing steps, calibration parameters, reviewers, source SOP versions and drift. Revalidate every updated model.

## 2. Image quality control and preprocessing
Gross specimen photography differs from H&E whole-slide images, MRI and CT. H&E tissue-detector QC papers (e.g. GrandQC) are valuable as methods, not directly transferable benchmarks. On a gross station, a specular highlight may hide an actual anatomic interface; bright blue background or white source labels are *not* automatically glare. Distinguish image quality from the absence of a pathological feature.

The Insight screen uses a **local, rule-based screen** for image dimensions, pixel clipping, Laplacian edge-detail proxy, 4-corner photographic background consistency and localized near-white tiles. On multi-colored specimens it may still false-positive or miss actual blur/glare. No thresholds here were derived from PA-labeled images; never call "0 flags" a pass. Always permit a PA to mark **Accept with review / Request recapture / Exclude from training** with an audit note. Preserve the source and avoid irreversible automatic exclusion.

Expected defect/recapture checklist:
- Focus/blur, motion and resolution at the region of interest; do not "sharpen" badly missing detail into diagnostic evidence
- Specular glare, shadows, nonuniform lighting, color cast, obscured anatomical interfaces, poor crop/framing, fingers/instruments, reflective scale rulers
- Wrong angle, mislabeled orientation, missing anterior/posterior views or scale, mismatched image/case ID, inconsistent file naming
- Timestamp, equipment camera/software versions, magnification/scaling metadata and possible digital alterations
- Suspected mismatch between source specimen metadata and visible morphology

Non-destructive brightness, contrast and saturation adjustments can help visual review. Keep originals immutable; record transformation parameters. Explicitly opt into sending the adjusted image to a model; do not alter measured dimensions or hide that image processing occurred. A cropped/resized preview may improve speed but is *not* a high-resolution specimen review substitute.

## 3. Actual software scope as built
- **Capture & review**: sample public catalog, local permitted image import and camera capture with consent. QR scanner supports native browser decoding where available, plus a locally bundled Apache-2.0 jsQR 1.4.0 camera fallback for iPad Safari; USB keyboard/manual scanner remains available. A sample DEMO QR was successfully decoded with the vendored library in a browser test. Only DEMO ids in the public catalog resolve; an authentic LIS/EPIC linkage would need authenticated access, accession checksum/rules and cross-checking.
- **Image QC**: meaningful technical screening, highlight candidate near-white foreground regions, explanation and documented human QC disposition.
- **Preprocessing**: live brightness/contrast/saturation controls, compare original, opt-in adjusted image for model; source unchanged.
- **AI Analysis**: preliminary model-generated region boxes, visual description, human accept/reject/redraw review.
- **Annotations**: explicit Finish/Cancel polygon, brush/erase segmentation mask, a color-region flood-fill heuristic, drag-to-detect box and independent human classification. Pixel masks can be exported with a warning: *candidate training data, not independently validated reference truth*.
- **Dataset quality**: audit external source metadata, missing license/rights, missing hashes, split leakage, duplicate source references and unreviewed masks. It is not a verifier of claims or professional credentials.
- **Reference & training**: client-visible requirements for expert reference masks and offline train/validation/test, plus export adapters. Objective 2 is a planned service link; it is not already a connected Neo4j/RAG instance.
- **Mopec Insight**: always-accessible companion for image Q&A and source-related considerations, hosted multimodal model if provisioned. Free tiers have quotas. The assistant may offer *differentials or differential-relevant observations* for discussion, not final diagnostic assertions.

No automatic CPT billing, cancer stage, number-of-tissue-block decisions, Epic import or live patient-record loading are implemented. There is no evidence that this software has already reduced bills or turnaround time. Pathologist/PA final responsibility is not a replacement for regulatory validation.

## 4. Dataset sources verified for initial research
| Resource | Material and use | What it cannot establish | Next action |
|---|---|---|---|
| CDC PHIL + individually public-domain gross specimen photos | Strong curated public-source image examples for smoke tests | No uniform pixel masks or specific Mopec disease classification labels | Keep per-file attribution, resolution and public-domain verification; separately annotate |
| Wikimedia Commons: Gross pathology category | Heterogeneous freely searchable macro images; license varies by file | No consistent quality, expert annotation or case-level partitioning | Record file-page license and metadata; manually inspect before reuse |
| Ed Uthman, MD Flickr Specimens | Pathologist-created gross and microscopic educational photographs; commonly CC BY | No guaranteed per-image segmentation masks, hospital context or balanced case distribution | Credit author, check each image's CC terms, curate one tissue type |
| Johns Hopkins Surgical Pathology Photo Website | High-quality educational gross specimen photographs with descriptive annotations from pathology staff | Display access ≠ bulk-data rights, training rights or independent masks | Ask for explicit permission to use in image-model training/public demo |
| GrandQC test images / annotation masks | Excellent H&E whole-slide-image QC benchmark, published with expert-labeled artifacts | Histology patches are not equivalent to gross specimen photographs | Use only to study methods and as a modality-specific comparator |
| TCGA/TCIA whole-slide sets, NuInsSeg etc. | Public or controlled **microscopic histology** datasets | Cannot validate gross-specimen computer vision directly | Separate research track; do not mix microscopic and macro results as one accuracy score |

The 2026 surgical pathology gross-image ROI study (1,023 eligible ovarian gross cases) provides a relevant *methodological study*, but the paper's existence does not mean its raw images and pathology labels are available for redistribution. Confirm data-availability terms with authors before use.

### First realistic training objective
Start with **gross kidney specimen foreground segmentation**, because a small set of permitted public photographs can be independently annotated and the task is objectively visible. Expand to specified gross landmarks only after success. Renal sinus fat, tumor border, necrosis and invasion are higher-risk tasks; tissue colors alone cannot establish them accurately. Diagnosis and staging require additional pathology records and qualified assessment.

## 5. Model shortlist, free-tier reality and evaluation
- **Llama 4 Scout**: Cloudflare-hosted multimodal default for this Insight release. In a live public CDC kidney case, it returned 3 structured candidate regions in 9.6 seconds, with a subsequent image-aware answer in approximately 9 seconds. These are single-run functional observations, not accuracy or sustained-latency benchmarks.
- **Qwen 3.8 27B**: multimodal Cloudflare availability but some prior ~55 second timeouts in this exact application. High token count or output format may affect speed.
- **Mistral Small 3.1**: returned structured preliminary boxes in ~9 seconds on a public kidney test in one browser run, but can overstate gross findings. User preference and quality count.
- **Groq**: a high-speed inference *provider*, not an AI model. A desirable option if the team secures an API key and selects a vision-capable model with permitted data handling and stable quotas. Current interface requires owner-side configuration; visitors should never enter keys.

No model has been demonstrated to be **clinically accurate** here, and single-run latency is not a reproducible benchmark. Run a locked scoring set (source-hint consistency, hallucination rate, exact output structure, false positives, omissions, QA value, external citations and latency p50/p95) on the same images; choose the model in conjunction with PAs.

A genuinely offline hospital deployment should run institution-approved models behind a secured on-premises or hospital gateway. Public Cloudflare-hosted experimentation is restricted to public or explicitly authorized images.

## 6. Human-factors evaluations
Prospective tasks for PAs, pathologists, gross-room techs, trainees, quality managers, lab administrators, IT/security staff:
1. Enter or scan a **dummy** case, confirm correct case/photo association, retake after photo glare and still recover prior raw image.
2. Detect an image-source mismatch, navigate to QC screen, review defect and flag image. No false denial of a normal tissue specimen.
3. Draw contour, brush/erase and color-select foreground. Reject a model box and correct it without deleting the original proposal.
4. Compare raw/adjusted image and verify measurement calibration before reporting a length.
5. Ask Mopec Insight a specimen-specific question. Check if answer cites a relevant permitted source and says what cannot be assessed.
6. Export accepted image/annotation/manifest and run duplicate/split checks. Explain what remains pending expert adjudication.
7. Test with iPad landscape + portrait, gloves/stylus, laptop, phone, poor bandwidth, camera blocked, scanner unsupported, interrupted inference, long model answer and color-vision/accessibility differences.

Measure time to complete, actions required, error rate, missed QC defects, model-assist corrections, NASA-TLX or other workload rating and overall usability. The target is **better human–AI team performance**, not a beautiful screen alone.

## 7. Practical integration design
Production-like flow (not wired to a real hospital):
**Accession QR / barcode → authenticated case resolver → image capture with immutable raw source → QC evaluation → approve/flag/recapture → inference under selected approved model version → model proposals → user manual correction & review → vetted-source retrieval (Objective 2) → export to authorized LIS/case archive + training feedback queue → blinded adjudication → versioned offline retraining → validation gate.**

The long-term service should include role-based auth, audit trail, signed data-use/BAA where applicable, encryption, retention policies, evidence of legal use, offline fallback, camera calibration and integration contracts. This public study build intentionally does not store or retrieve PHI. It cannot be used for patient care merely because the user says data are private.

## References (primary sources, check current editions)
- Mopec LTU **Statement of Work**, August 17 2026 (provided in team materials).
- LTU Mopec **meeting minutes**, September 8 and November 6 2026 (provided contemporaneous notes; not an approved transcript).
- Digital Pathology Association, *Recommendation Statement for the Validation, Implementation, and Clinical Application of Artificial Intelligence Within a Clinical Laboratory* (2026): https://journals.sagepub.com/doi/full/10.1177/2993091X261455975
- STARD-AI (2025): https://www.nature.com/articles/s41591-025-03953-8
- CLAIM 2024: https://pubs.rsna.org/doi/10.1148/ryai.240300
- FDA transparency guiding principles: https://www.fda.gov/medical-devices/artificial-intelligence-enabled-medical-devices/transparency-machine-learning-enabled-medical-devices-guiding-principles
- FDA PCCP guidelines: https://www.fda.gov/medical-devices/artificial-intelligence-enabled-medical-devices/predetermined-change-control-plans-machine-learning-enabled-medical-devices-guiding-principles
- Gross pathology media archive and FHIR: https://pmc.ncbi.nlm.nih.gov/articles/PMC8144276/
- GrandQC (2025): https://www.nature.com/articles/s41467-024-54769-y
- MedSAM (2024): https://www.nature.com/articles/s41467-024-44824-z
- CAP protocol use: https://www.cap.org/protocols-and-guidelines/cancer-protocols/current-cancer-protocols/
- Johns Hopkins Surgical Pathology Photo Website: https://apps.pathology.jhu.edu/specimen-images/
- Ed Uthman Flickr collection: https://www.flickr.com/photos/euthman/sets/72057594114099781
- Wikimedia gross pathology: https://commons.wikimedia.org/wiki/Category:Gross_pathology
- Cloudflare multimodal model catalog: https://developers.cloudflare.com/workers-ai/models/


### Verified live software checks in this release
Browser checks used the published https://mopec-gross-copilot.isabellachandler169.workers.dev/insight.html site and sourced public CDC photographs; the test log is not a formal clinical validation file.

- **UI:** desktop CaptureDX-style sidebar, persistent assistant, QC panel; 360, 390, 768, 1024 and 1440 pixel simulations showed no horizontal overflow.
- **Image intake:** public kidney catalog and scanner-keyboard \`DEMO:kidney-rcc\` entry resolved to the correct case; unsaved annotations triggered confirmation. A synthetic sample QR visually rendered, and a locally bundled jsQR implementation decoded it as \`DEMO:kidney-cysts\`. Physical iPad camera testing is still pending.
- **QC:** 1280 × 868 CDC kidney image underwent non-diagnostic screening; the revised background-aware analyzer flagged two candidate bright-tissue tiles. Their actual glare status has **not** been reviewed by a PA. This is not an accuracy result.
- **Annotation:** explicit Finish polygon created a manual contour; paint mask contained nontransparent pixels; drag-to-detect added a separate human box; human organ/appearance labels were stored independently; acceptance/export paths previously produced downloadable research JSON and candidate masks.
- **Computer vision:** Scout generated 3 structured image-region proposals in 9.6 s on a public kidney photograph. Mistral previously generated four unvalidated proposals in ~8–10 s. The numbers of proposals do not measure correctness or sensitivity.
- **Assistant:** Scout answered an image question in roughly 9 s, but some wording about cyst contents was not independently supported. A server-side unsupported-claims filter and test now withhold fluid-contents and vague malignancy assertions when detected. **This filtering is not a general guarantee against hallucination.**
- **QR:** local vendor license and source provenance are recorded under \`docs/vendor/jsQR-LICENSE.txt\`, with no external CDN runtime requirement.

### Next validation gates before Mopec evaluation
1. Obtain Roseann/PA approval for the first gross-photo target and test label taxonomy.
2. Verify per-image licensing, approved data processing, and independent expert labels.
3. Run blinded comparison of manual vs AI-assisted annotation with corrections, true masks, and time-on-task.
4. Review image-QC false positive/negative cases on representative equipment.
5. Compare all configured multimodal providers on the same locked cases, recording a distribution of latencies and hallucination counts rather than isolated requests.
6. Test physically on iPad, Apple Safari camera, Windows laptops, stylus and scanner hardware.
7. Confirm Mopec's existing systems and integration APIs so the student team does not duplicate vendor-built production features.

**Independent clinical validation, permissions and production security remain required.**
