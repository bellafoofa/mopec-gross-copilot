# Mopec Gross Copilot — Friday Classroom Practice v22

**Website:** https://mopec-gross-copilot.isabellachandler169.workers.dev/practice.html?practice=1&case=kidney-cysts

**Users:** LTU students, professors, and Mopec reviewers. PUBLIC/SYNTHETIC RESEARCH IMAGES ONLY. This is not a diagnostic medical device and must never receive identifiable patient data.

## Implemented capabilities

- Original Capture DX-style workstation, improved Capture landing page, official attributed kidney photo and specimen viewer.
- Real public image upload, local QC, manual polygons/brush/measurements, overlay and reviewer evidence export.
- Qwen vision and Clippy through distinct server routes (/api/v22/vision and /api/v22/ask; v19 used only if the new route is temporarily unavailable), without visitor API keys.
- Clippy has a prominent button and contextual local workflow suggestions; it does not automatically send cloud requests.
- Synthetic session ID separate from catalog specimen ID, so a demo QR does not silently relabel an image.
- One active public image checkpoint can be saved/restored in that browser; added views/imported images are not persisted and require manual export.
- Objective 1 to Objective 2 JSON handoff with accepted/edited versus unverified/rejected proposals and a pending RAG adapter contract.

## Five-minute practice demonstration

1. Scan the QR code or open the website. Select Polycystic kidney (CDC) and click Start kidney practice. The image is sourced from CDC PHIL #861 and has **no expert ground-truth mask**.
2. In AI Analysis click Run local QC. Explain that blur/glare/exposure flags are unvalidated heuristics.
3. Demonstrate manual Polygon marking. Any region is a user suggestion until independently checked.
4. Optionally click Analyze image to request Qwen preliminary proposals. A live Qwen test returned structured preliminary proposals, but cloud inference can still time out, be rate-limited, or provide unusable results. If it fails, keep working with local QC and manual annotations; NEVER claim fake model results.
5. Open Ask Clippy using the prominent top button or right-side dock. Show its locally generated next-step advice and optionally ask an image/SOP question. Source excerpts may be LTU research drafts, not approved clinical SOP.
6. In Review & Evidence record a research review decision and notes. Use Export Obj 1 → 2 to save a traceable handoff for the future knowledge/RAG pipeline.

## Device testing and limitations

| Function | Current verification |
| --- | --- |
| Public landing and actual CDC sample | Browser verified on deployed site |
| Local QC and annotation tools | Existing code; initial live workflow exercised |
| Phone responsive navigation and Clippy | Tested in simulated mobile browser |
| iPad Safari / Apple Pencil / native camera | Still requires physical testing |
| Cloud Qwen inference | Endpoint configured; reliable structured output and accuracy NOT established |
| Expert masks / SAM-based tissue segmentation | Not integrated or validated |
| Ashlyn RAG service / Neo4j retrieval | Exported data contract only; no live integration |
| Hospital LIS/Epic, PHI and authentication | NOT SUPPORTED |

## Research evaluation plan

Agree with Mopec on one kidney annotation class and exact target definition. Build expert-reviewed masks with independent labels and case-level splits. Compare manual and AI-assisted time and corrections. Report Dice/IoU and detection errors, never language-model percent values as clinical confidence. Evaluate RAG answers separately for exact citations, source-version correctness and appropriate abstention.

## Public sources / reference guidance

- CDC source photo: https://commons.wikimedia.org/wiki/File:Polycystic_kidneys,_gross_pathology_CDC_PHIL.png
- Current CAP cancer protocols: https://www.cap.org/protocols-and-guidelines/cancer-protocols/current-cancer-protocols/
- Mopec PathCam: https://www.mopec.com/pathcam/
- HHS de-identification guidance: https://www.hhs.gov/hipaa/for-professionals/privacy/special-topics/de-identification/index.html
- SAM 2 reference: https://github.com/facebookresearch/sam2
- MedSAM reference: https://github.com/bowang-lab/MedSAM

Neither public source titles nor model labels are independent expert pixel-level ground truth.
