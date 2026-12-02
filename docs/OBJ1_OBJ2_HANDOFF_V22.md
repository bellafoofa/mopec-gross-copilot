# Objective 1 → Objective 2 bounded research handoff, v0.2

**Status:** Data contract and exporter implemented in the v22 classroom interface. The separate Objective 2 RAG engine is NOT connected. No patient data or ground-truth tissue masks are provided by this student app.

## Objective 1 payload

The Export Obj 1 → 2 action in Review & Evidence serializes the active public-image session, source provenance and reviewer decisions:

- schema: ltu-mopec-obj1-to-obj2/0.2
- case and image native dimensions.
- objective_1.accepted_or_edited_proposals — AI-suggested boxes accepted/edited by the user, not automatically medically verified.
- objective_1.unverified_or_rejected_proposals — kept apart from findings used for context.
- objective_1.human_polygons with source-relative coordinates and review status.
- objective_1.measurements with pixels and optional user-entered calibration; no invented clinical distances.
- objective_1.ground_truth_masks_present = false, because the bundled public catalog has no independently reviewed ground-truth masks.
- unresolved conditions: missing QC, operator scale, outstanding review, and so forth.
- raw_research_export for reproducibility, never for verbatim incorporation into a clinical report.

## Proposed future Objective 2 service

A separately approved RAG connector would accept this research-only structure and a question, retrieve context from a specified, versioned corpus, and return an answer containing:

- answer text and status (answered / insufficient evidence / conflicting sources).
- evidence passages with document title, version, section, stable source reference and exact short supporting quotation.
- retrieval request ID, corpus snapshot, model and prompt versions.
- explicit uncertainty and statements that could not be supported.

The Objective 2 pipeline must not treat unreviewed computer-vision text as proven pathology and cannot silently alter the PA's annotation or review decision. Clinical procedures must come from current institution-approved sources. LTU reference drafts must be visibly labeled as drafts.

## Evaluation before integration

A formal Clippy/RAG evaluation should score passage retrieval relevance, claim-level citation support, correct source version, appropriate abstention, hallucinated claims and time needed to locate a reference. Use questions developed with Roseann and compare to expert-reviewed expected responses.

## Security and data rights

Do not send hospital records, identifiable metadata, copyrighted protocols, or proprietary Mopec materials to this public demo. A future connected application requires a data-use agreement, approved hosting, authenticated roles, sanitized logging and explicit model-provider processing terms.

## Related development tools

The repository already includes training/prepare_manifest.py for SHA-256 fingerprints, case-level splits and expert-mask provenance. This is an ingestion validator, not a trained model or a clinical accuracy report. Tissue segmentation evaluation must be done with independent reviewed masks and a frozen evaluation set.

Reference sources:
- https://www.cap.org/protocols-and-guidelines/cancer-protocols/current-cancer-protocols/
- https://www.mopec.com/pathcam/
- https://github.com/facebookresearch/sam2
- https://github.com/bowang-lab/MedSAM
