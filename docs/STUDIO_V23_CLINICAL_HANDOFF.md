# Mopec Capture & Analysis Studio — Clinical and Engineering Handoff

**Working Studio:** https://mopec-gross-copilot.isabellachandler169.workers.dev/studio.html  
**Previous UI preserved:** [Focus](https://mopec-gross-copilot.isabellachandler169.workers.dev/focus.html) and older workstation pages.  
**Prepared:** 2 December 2026 · Lawrence Technological University / Mopec educational collaboration.

## A. Sponsor requirements and a precise scope

Based on LTU–Mopec's August 17, 2026 statement of work and sponsor meeting minutes, the primary requirement is a **PA-centered annotation workstation** (Objective 1) with future **pathology knowledge retrieval** (Objective 2). The broader five-track statement lists an annotation copilot, knowledge graph/RAG, dataset factory, annotation QC, and workflow assistant as possible development tracks—not a promise that this student project finishes five commercial products.

Mopec's September 8/November 6 conversations emphasized actual specimen intake, barcode/camera pairing, gross-photo QA, human review, training on a narrow tissue task, voice/dictation and mobile/iPad access, plus eventual integration with CaptureDX/PathCam. Professor Peponis recommended observing an actual PA. Roseann offered clinical guidance and possible dataset introductions, but the notes do **not** establish completed expert validation, authorized clinical data access, integration APIs or trained clinical performance.

## B. What the new Studio actually does

- **Capture & QR:** eight attributed public gross sample images and permitted local image import. QR scanning opens a catalog-backed case link on the same origin, with on-device camera scanning via BarcodeDetector or the locally bundled Apache 2.0 jsQR fallback when available. A pasted QR link works if camera access is unavailable. **The public website cannot connect to real patients, EPIC, LIS or PathCam.**
- **Image QC:** grayscale/camera-image screening for dimensions, bright clipping, dark regions, local 6×6 tile warnings and low Laplacian edge detail. It offers suggestions such as changing light angle, checking focus or recapturing, and a user can mark images for review or quarantine. The original pixels remain unchanged. **These are uncalibrated screening heuristics; a pass is not diagnostic adequacy.**
- **Preprocessing:** preview brightness, contrast, saturation, 90° rotation and crop; save a transformed *copy* and preserve source context for this browser session. Re-analysis is necessary after changing image pixels. Adjustments cannot reconstruct clipped, obscured, blurry or missing tissue.
- **Vision:** one available multimodal research model produces provisional image text and **candidate boxes**. Source-provided organ label and model hypothesis are displayed separately. An AI box is not an expert pixel mask, and there are no validated diagnostic confidence percentages.
- **Annotations:** Pan, Polygon with clear Finish action, Brush, Erase, pixel-distance measurement and local seeded color-region-growing. User accepts/rejects/corrects proposals. A candidate binary mask PNG and JSON reviewer record can be exported, but no expert ground truth is invented.
- **Dataset Quality:** browser-local image batch screening with dimensions, clipping/darkness/edge-detail heuristics, SHA-256 exact duplicates, case-group field, split assignment, quarantine/keep decisions and candidate manifest export. Optional matching binary mask PNG gets dimension and binary-screen checks. Local inspection does not upload files. Dataset manifest explicitly marks training and expert verification as incomplete.
- **Insight:** persistent, toggleable Mopec Insight assistant connected to a **free-tier-limited** server-owned Cloudflare Workers AI model. Default Llama 4 Scout, alternatives Mistral Small and Qwen. Supports direct-image Q&A, human review notes and links to research reference notes. The student's reference collection is **not an institutional SOP corpus**. A source link is not proof that its contents are applicable, clinically approved or correct.

## C. Ground truth: what the research terms mean

These require different expert reference standards:

| Task | Reference standard | Minimum evaluation |
| --- | --- | --- |
| Image classification | Verified specimen/tissue category or independently established diagnosis, including negative and unknown classes | Per-class confusion matrix, sensitivity/specificity, AUROC/AUPRC as appropriate; calibrated probabilities where legitimately available; subgroup/site analysis |
| Feature detection | Expert-reviewed boxes/points with exact target definitions, including absent features | Precision/recall, localization IoU thresholds, sensitivity/false positives per image, missed-region analysis |
| Pixel segmentation | Expert-created masks registered to the original image, with multi-reviewer adjudication | Dice, IoU, boundary error (if applicable), lesion-size stratification, disagreement and uncertainty |
| Gross morphology description | PA/pathologist-reviewed image/statement pairs with grounded visible evidence | Expert factual accuracy, unsupported assertion count, omissions, actionable usefulness, inter-reviewer agreement |
| Clinical diagnosis/staging | Microscopic/pathologist findings, ancillary testing, relevant records and current approved criteria | Clinical validation on independent patients—not inferable from gross photography alone |
| Assistant/RAG | Institution-permitted, versioned protocol/expert-reviewed QA with exact passage IDs | Citation precision, unsupported-answer rate, refusal/abstention, document-version correctness, clinical review |
| Image-quality disposition | Clinician-assessed adequacy with documented defect type, site/camera, and retake decisions | Sensitivity/false alarms for each type and whether repair/retake actually helps expert performance |

**Do not infer an 85% confidence percentage from verbal model certainty.** A softmax/probability becomes credible only after a defined prediction target, independent held-out labels and reliability/calibration testing; an LLM self-rated percentage is not calibrated.

The current Studio deliberately keeps unvalidated suggestions reviewable. Before introducing another tissue family, lock a narrow first objective—for example, specimen/background or kidney-specific visible region boundaries—with Roseann/PA advisors, a shared annotation guide and adjudicated independent reference masks.

## D. Real data preparation and controlled training

1. Obtain explicit rights to **download, annotate, store, reproduce, train, fine-tune, distribute and demonstrate** each image; hospital/proprietary data should never be placed in this public demo.
2. For each authorized image record source ID, anonymous specimen/case group, organ, view type, orientation, scale/camera information if available, processing/fixation conditions, source license, permitted use, and expert-review provenance.
3. Label by at least one qualified reviewer, preferably independent double-review on a subset; adjudicate disagreements with another qualified specialist and document unknown/unassessable categories.
4. Use **case-/specimen-level** splits and hold out other site/camera examples. Do not allow photos from the same specimen or near-duplicates to leak across train/validation/test. Track class distribution, patient demographics if ethically permitted, rare variants, pediatric cases, fixative differences, old cameras and absent/negative cases.
5. Run the offline tools `training/prepare_manifest.py` (case splits, hashes), `training/train_unet_baseline.py` (small research U-Net binary mask baseline), `training/evaluate_segmentation_v22.py` and `training/audit_confidence.py`. **No pretrained commercial segmentation service is deployed by this Studio**. A future SAM2/MedSAM service needs rights review, own evaluation and appropriately resourced inference hosting.
6. Version every annotation/model/dataset/protocol and only release new versions after independent QA. Do **not** train automatically from an AI model accepting itself, from unverified thumbs-up, or from model-generated descriptions.

## E. Gross-photo and medical reference/data source shortlist

| Source | Fit | Caveat |
| --- | --- | --- |
| [CDC PHIL](https://phil.cdc.gov/) | Selected public-source gross pathology photographs and case metadata | Rights/licensing differ by item; captions are not masks |
| [Johns Hopkins Surgical Pathology Photo Website](https://apps.pathology.jhu.edu/specimen-images/) | Gross specimen educational photos and anatomic context | Viewing access is not ML training/redistribution permission; request license |
| [UCT Digital Pathology](https://www.digitalpathology.uct.ac.za/) | Educational gross/microscopic pathology photos | Noncommercial CC BY-NC-SA or per-item restrictions—verify exact use |
| [UAB PEIR](https://peir.path.uab.edu/wiki/Main_Page) | Additional instructional pathology gallery | Noncommercial and item-specific use conditions |
| [ASCPedia](https://www.ascp.org/education/education-resources-tools/ascpedia) | Expert educational reference material | Not a freely licensed expert-mask training dataset |
| [GDC / TCGA](https://portal.gdc.cancer.gov/) | Microscopic whole-slide imaging and linked research metadata | **Different modality** from gross photography; cannot count its performance as gross-image accuracy |
| [SAM 2 official repository](https://github.com/facebookresearch/sam2) | Promptable segmentation foundation model | Tool/model, not a verified gross-photo dataset; benchmark on approved expert labels |

Mopec's own permitted image set and qualified annotations are the highest-value potential source; notes say access and permitted use must be confirmed. Consider a controlled photo-data creation protocol with a standard scale/color reference, anonymized case IDs, camera metadata, strict tissue labels, rotated/blurred/glare failure cases and independent expert review. No published gallery above automatically supplies all that.

## F. Clinical workflow and human factors to test

- Pathologists' assistants at a workstation with gloves, a tablet or foot pedal, and under time pressure; include mouse/keyboard/phone/iPad landscape and portrait.
- The user should see the current specimen ID, source/permission, QC state, capture view, AI model/status and pending reviewer decisions, without hunting through multiple pages.
- QC problems must distinguish unusable photography from legitimate dark tissue, naturally heterogeneous tissue or an absent abnormality. Never delete the original; quarantine only from a *candidate training set* pending expert review.
- A gross photo may support candidate differential considerations and additional review suggestions, but cannot certify cancer subtype, tumor grade/stage, margins, specimen completeness, negative histology, CPT code, or lower patient charges.
- A real workflow would need patient/case association from the LIS and barcode scanner, an audit trail, review signatures, secure offline/on-prem options, access controls, backups, license rules, documented model validation, institution-approved SOPs, and appropriate regulatory/legal review.
- Verify accessibility (keyboard navigation, touch targets, screen-reader prompts, color-vision accessibility), latency distributions, error rates and whether total **PA time and error burden** improves compared with manual baseline.
- Include difficult specimens: normal/negative biopsies, multifocal disease, complex renal sinus/perinephric tissue interfaces, variable fixation, unusual anatomy, low-quality legacy photographs, tissue partially out of view and exact image/source mismatches.

## G. Verification and honesty (December 2, 2026)

Live tests on permitted public/synthetic data confirmed: source-backed case QR link opens the selected renal public photo; persistent Mopec Insight + sidebar; image QC local dimensions and 6×6 warning preview; preprocessing preview for brightness/contrast/rotation; actual polygon completion without prompt; brush stroke capture; locally seeded color-region segmentation proposal; dataset screening of a synthetic low-resolution image; local paired synthetic image/mask with size and approximate-binary checks; source/model separated image analysis. Simulated widths 360, 390, 600, 768, 1024 and 1440 px had zero horizontal overflow.

Observed **individual** Llama 4 Scout requests on public renal photos: about 9.2–9.6 seconds for structured visual suggestions; image chat varied from ~7.4 seconds to substantially longer. These are isolated functional measurements, **not** an accuracy, reliability or speed SLA. A cancellable assistant request was added; quota and provider failures remain possible.

**Not established by these tests:** medical accuracy, independent ground-truth validity, institutional QC thresholds, camera calibration, clinical security, production model training or safe continuous learning, full smartphone/iPad hardware acceptance, real barcode/LIS/EPIC integration, actual insurance/CPT billing or patient savings. Human clinical trials and expert-reviewed datasets remain outstanding.

## H. Prioritized next engagement with Mopec

Ask Mike to confirm permitted platform/data access, deployment/licensing/security requirements and existing CaptureDX/PathCam functions to avoid duplicate development. Ask Roseann for one target task, approved annotator instructions, permissioned expert-reviewed images, a difficult-case set and a PA workflow observation. Ask Professor Peponis to coordinate a measured usability study. Connect Ashlyn's Objective 2 RAG endpoint only after a versioned, licensed reference corpus and source-level correctness evaluation are available.

Medical sources and standards: [FDA Good Machine Learning Practice](https://www.fda.gov/medical-devices/artificial-intelligence-enabled-medical-devices/good-machine-learning-practice-medical-device-development-guiding-principles), [SAM 2](https://github.com/facebookresearch/sam2), [CAP Cancer Protocols and licensing](https://www.cap.org/protocols-and-guidelines/cancer-protocols). Verify authorization before indexing protected CAP/AAPA text.

> **Public-site safety boundary:** No patient-identifying data, restricted clinical images, sponsor credentials or proprietary Mopec documents may be uploaded or pasted into this public student Cloudflare service without a separately approved secure environment. A private conversation with ChatGPT does not confer clinical data authorization to a publicly accessible website.
