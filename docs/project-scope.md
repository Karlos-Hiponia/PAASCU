# Project scope

## Purpose and initial demo

The PAASCU Accreditation Hub supports internal pre-accreditation preparation. Computer Studies is the initial demo and covers Information Technology (IT), Information Systems (IS), Computer Science (CS), and Entertainment and Multimedia Computing (EMC). It is not an official PAASCU evaluation, rating, or accreditation decision.

## Planned dashboards

- **College dashboard:** College users prepare and submit a Self-Survey Report (SSR) narrative for a criterion, with links to supporting evidence. The dashboard will show submission status and feedback.
- **SQMO dashboard:** SQMO reviewers verify the AI-identified alignment and gaps, then return the submission for revision or approve it for internal documentation review.
- **Admin dashboard:** Administrators manage users and roles, colleges and programs, criteria/configuration, and system-level oversight.

## Planned review flow

1. A College user writes an SSR narrative against the relevant criterion and links supporting evidence.
2. An AI review checks the narrative and linked evidence for alignment against that criterion and flags missing or unclear areas. AI output is advisory and does not decide the submission.
3. SQMO verifies the findings and supporting material, then returns the submission with feedback or approves it for internal documentation review.

Approval in this workflow is only for internal documentation review. It is not PAASCU approval, a formal assessment, or an accreditation decision.

## Phasing

The starter provides the React/Vite page, Django health endpoint, local SQLite development setup, and project documentation. Docker Compose with PostgreSQL 16 and pgvector is now available as an optional local development stack. Dashboard implementation, Google sign-in, evidence uploads, and AI review are reserved for later phases.

The default non-containerized development setup continues to use SQLite. The Compose PostgreSQL database uses a separate named volume.
