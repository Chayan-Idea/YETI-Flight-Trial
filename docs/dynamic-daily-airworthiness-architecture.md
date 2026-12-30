# Dynamic Daily Airworthiness Checklist — Architecture

## Decisions
- Publication: Preview and Publish.
- Removal: disable/archive; never hard-delete a checkpoint from the master.
- Existing approved baseline: 16 sections and 63 checkpoints migrated without changing their source descriptions or printed identifiers.
- The published JSON definition becomes the checklist source of truth. PDF is a generated report, not the checklist master.

## Data model
- `data/daily-airworthiness-checklist.json` is the canonical published master.
- Sections and checkpoints have stable IDs, explicit order, enabled state and retained archival state.
- Checkpoints carry description, acceptance criteria, response type, remarks/photo-evidence capabilities and mandatory state.
- Each published revision is immutable and report records retain the revision they were completed against.

## Admin lifecycle
1. Load published master into an isolated draft.
2. Add/edit/duplicate/reorder/disable/archive sections and checkpoints.
3. Validate stable IDs, ordering, required fields and historical compatibility.
4. Preview the complete user checklist and generated report.
5. Explicitly publish a validated revision through an authenticated GitHub-controlled workflow.
6. Keep the prior published revision available for rollback.

## Security and hosting
GitHub Pages cannot securely hold repository write credentials. Never embed a personal access token or workflow secret in browser JavaScript. The editor may prepare a draft, but publishing must be performed by a GitHub-authenticated workflow/approval path. No Supabase is introduced.

## Migration stages
1. Baseline extraction and validation (this change).
2. Dynamic renderer behind a compatibility boundary; retain existing response keys and evidence stores.
3. Admin draft editor and secure publication workflow.
4. New Premium Aerospace Inspection Report generator, using the same model for preview and export.
5. Regression, migration verification, staged deployment and live checks.

## Safety constraints
- Do not mutate the Loading-Unloading or Flight Trial SOP modules.
- Preserve existing Daily Airworthiness answers, trial information, signatures, Photo Evidence and Post Flight Observation.
- Keep historical checklist versions addressable.
- Do not switch the active user renderer until baseline equivalence and regression tests pass.
