# Insight 2.2 — research verification and expert-review gate

Status: development candidate, not a clinically validated or expert-approved release. Public or authorized non-identifiable teaching photographs only.

## Design basis
- Mopec PathCam: gross-station capture and annotation — https://www.mopec.com/pathcam/
- SPOT PathSuite Pro: integrated capture, annotation and retrieval — https://spotimaging.com/image-sharing/pathsuite-pro/
- QuPath annotation documentation — https://qupath.readthedocs.io/en/latest/docs/starting/annotating.html
- CVAT objects sidebar — https://docs.cvat.ai/docs/annotation/annotation-editor/objects-sidebar/
- University of Chicago Gross Photography — https://voices.uchicago.edu/grosspathology/sample-page/gross-photography/
- Macroscopic image standardization — https://pubmed.ncbi.nlm.nih.gov/36773090/
- CLAIM 2024 — https://doi.org/10.1148/ryai.240300
- Metrics Reloaded — https://doi.org/10.1038/s41592-023-02151-z
- FDA ML-enabled device transparency principles — https://www.fda.gov/medical-devices/artificial-intelligence-enabled-medical-devices/transparency-machine-learning-enabled-medical-devices-guiding-principles

These sources inform design and study methods; none validates this implementation.

## Engineering checks performed during revision
- JavaScript parse and duplicate HTML ID checks.
- Mocked server output: valid box survives; out-of-bounds and nonnumeric geometry rejected; self-reported confidence suppressed.
- Mocked source conflict: proposed boxes suppressed.
- Mocked assistant statement about hemorrhagic/proteinaceous cyst contents: withheld; unrelated sources not attached.
- No physical device or actual clinical accuracy measurement performed.

## Release gate
Record build SHA, device/browser, case, model version, expected result, observed result, pass/fail, tester, date, corrective action. Do not mark a test as passed unless observed.

| Test | Expected | Status |
|---|---|---|
| Desktop/tablet/phone load | No clipping, all intended controls reachable | Not run |
| Light/dark theme | Readable text, controls, dialogs, alerts | Not run |
| Manual box | Add, select, move, resize, undo, redo; coordinates preserved | Not run on candidate |
| AI review | Focus selected region, accept/reject, original coordinates retained | Not run on candidate |
| Rerun | Old review status preserved in export; no stale overlays | Not run on candidate |
| QC | Show real metrics, reviewer attestation; no clinical adequacy claim | Not run on candidate |
| Chat | Exact visual question, uncertainty, no fabricated citation | Not run with live model |
| Reference comparison | Same photo, independent published reference; compare initial proposal | Not run on candidate |
| Cancel / offline / rate limit | Manual tools remain accessible | Not run on candidate |
| Simultaneous classroom use | Record failure rate and latency, plan fallback | Not run |
| Expert workflow review | PA/pathologist evaluates usability, safety and language | Not performed |

## Scientific validation
1. Agree on intended use, tissue class, target structures, annotation rules, inclusion/exclusion criteria with qualified PA/pathologists.
2. Obtain permissioned image-level and region-level reference data, independently reviewed and separated at case/patient level. Record camera, lighting, magnification, specimen preparation and source.
3. Define task-specific matching before testing. Report detection sensitivity, precision, false positives/image, localization IoU; classify unknown/abstentions separately. For segmentation, Dice and boundary error. Report confidence intervals and stratified failure cases.
4. Assess QC against blinded expert acquisition review across image conditions; report false negatives and false positives. Current thresholds are unvalidated engineering heuristics.
5. Review assistant answers against the original image and approved source passages, checking unsupported claims, citation support, omission and abstention.
6. Do not display probabilities until a probability-producing model is independently calibrated and evaluated (reliability plots, Brier score, calibration error). Do not infer clinical confidence from LLM self-ratings.
7. Evaluate human-AI workflow with task time, correction burden, errors and usability. Use applicable IRB approval/determination before research recruitment.
8. Document approval, unresolved risks and model version. Do not use for patient care without sponsor and institution authorization and applicable regulatory review.

Friday demonstration: qualitative, research-only. A pair of published or derived reference boxes does not establish model accuracy, and the reference must not be given to the model during the initial image analysis.
