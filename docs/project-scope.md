# Project scope

## Purpose and initial demo

The PAASCU Accreditation Hub supports internal pre-accreditation preparation. Computer Studies is the initial demo and covers Information Technology (IT), Information Systems (IS), Computer Science (CS), and Entertainment and Multimedia Computing (EMC). It is not an official PAASCU evaluation, rating, or accreditation decision.

## Planned dashboards

- **College dashboard:** College users see criterion readiness limited to assigned colleges and programs, prepare an SSR narrative for a criterion, link versioned supporting evidence, and revise returned submissions.
- **SQMO dashboard:** SQMO reviewers filter readiness across colleges, inspect claim-by-claim advisory findings and frozen evidence, judge each material claim, and return or approve the submission for internal documentation review.
- **Admin dashboard:** Administrators manage users and roles, colleges and programs, criteria/configuration, and system-level oversight.

## Submission and review flow

1. A College user writes an SSR narrative against the relevant criterion and links supporting evidence.
2. Submission creates an immutable attempt and freezes its selected evidence versions. A new attempt is created for each resubmission; prior narratives, evidence, AI findings, reviewer judgments, and return feedback remain in history.
3. An AI review evaluates material narrative claims against readable excerpts from the frozen evidence and records separate claim findings and citations. The current local implementation is a clearly marked simulation; no live AI provider is configured.
4. SQMO verifies each material claim by accepting its AI rating or recording a corrected rating with a reason. The service records reviewer and timestamp separately from the AI result.
5. SQMO returns the attempt with feedback or approves it for internal documentation review. Approval requires a completed AI check and a judgment for each material finding; AI results never set approval status.
6. On resubmission, the comparison view opens the current attempt beside the immediately preceding returned attempt, shows narrative and evidence-version changes, retains the College response and previous feedback, and compares reliably matched claims.

Readiness is calculated per program and accreditation cycle using the instrument version assigned to that record. Its numerator is approved required criteria, and its denominator is all applicable required criteria, including criteria without submissions. Each criterion counts once per selected program and cycle. An empty required-criteria catalog is reported as **Not configured**, not as complete. Publishing a new instrument version does not alter older record or attempt assignments.

Approval in this workflow is only for internal documentation review. It is not PAASCU approval, a formal assessment, or an accreditation decision.

## Current implementation and boundaries

The starter provides a React/Vite frontend, Django API, local SQLite development setup, Docker Compose with PostgreSQL 16 and pgvector, role-scoped dashboards, institutional Google sign-in, criterion readiness, versioned SSR submission attempts, protected evidence files, SQMO claim judgments, and return/resubmission comparisons.

The default non-containerized development setup continues to use SQLite. The Compose PostgreSQL database uses a separate named volume.

Uploaded files are stored in the Compose `evidence_data` volume and are served only through authenticated API download views that check the parent record's college scope. Use fictional files for local testing.

The local claim checker is simulated and advisory because this repository has no configured AI provider. A live provider integration and operational review of its data handling remain future work. The sample Computer Studies criterion is explicitly marked as sample content and is not an official PAASCU criterion catalog. Agriculture, SBM, Nursing, Education, and Computer Studies can be represented in the existing college/program and versioned-instrument model, but official wording must come from an authorized catalog.

The accreditation data model separates reusable institutional structure from versioned survey instruments. Colleges contain academic programs, and each Accreditation Record links one program to one immutable instrument version. Instrument areas, sub-areas, standards, and criteria belong to a specific instrument version, allowing a new published version to coexist with older assigned versions.

Backend access foundation: Django users can be assigned the Admin, SQMO, or College role. College users are additionally assigned to one or more colleges and can only see accreditation records, submissions, and evidence belonging to those colleges. SQMO users can review across colleges and hold internal submission approval authority. Admin users can manage account assignments but do not receive SQMO approval authority solely from the Admin role. The Admin Dashboard's User Management screen supports name/email search, pending-access review, PAASCU role changes, and college assignments; administrators cannot change their own PAASCU role there. Django staff and superuser permissions remain separate from PAASCU roles.

Institutional Google sign-in uses Django sessions. Access is limited to Google-verified email addresses matching a configured exact school domain. First-time Google accounts receive no role or college assignments; an administrator must grant access. OAuth client credentials and the allowed domain are configured through local environment variables.
