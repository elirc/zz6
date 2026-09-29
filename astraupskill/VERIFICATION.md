# Recorded checks and the limits of the demo transaction

The command evidence below identifies the finite suite, static checks and production build accepted for this delivery. Each record includes the exact arguments, start and finish times, log path and terminal exit code. Test totals come from the actual runner output. Installation attempts or shell commands are never counted as tests, and an unfinished process is not reported as a passing check.

Regression coverage includes invalid publication input, successful version transitions and recipient output, late fan-out failure, failure at the final outer audit, exception link corruption, malformed decisions, role and tenant rejection, review rollback, acknowledgment rollback and stable retry, historical-version eligibility, employee counts and audit visibility. Existing permission, isolation, validation and terminal-review tests remain part of the suite.

The package lock contained incomplete optional dependency records without versions, which prevented npm from resolving its tree. Those malformed metadata entries were removed before npm rebuilt the lock. This repair concerns repeatable dependency installation; it does not change the application's storage model or imply a security audit of every package.

No original database was reset or migrated. The implementation uses the process-local mock database. The transaction helper clones and restores JavaScript graphs, and nested service calls share the same synchronous boundary. It provides no persistence across restart or coordination between worker processes. The application still uses an explicit demo session selector rather than real identity-provider authentication.

Exception eligibility is intentionally conservative: current published version, uncompleted acknowledgment, matching tenant and reciprocal links. Historical pending exceptions are not silently approved after a newer policy is published. A later archival-resolution feature needs its own command and tests. Keep these rules, the original snapshots and the recorded evidence together when extending the portal, so a future reader can distinguish verified behavior from planned production features.

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)

## Recorded command evidence

The full suite passed **24 tests**. Counts refer to tests, not commands.

| Check | Exact command arguments | Exit | Evidence |
|---|---|---:|---|
| `resume14-tests-01` | `["npm.cmd", "test"]` | 0 | [record](evidence/resume14-tests-01.json), [log](evidence/resume14-tests-01.log) |
| `resume14-types-01` | `["npm.cmd", "run", "typecheck"]` | 0 | [record](evidence/resume14-types-01.json), [log](evidence/resume14-types-01.log) |
| `resume14-lint-02` | `["npm.cmd", "run", "lint", "--", "--max-warnings=0"]` | 0 | [record](evidence/resume14-lint-02.json), [log](evidence/resume14-lint-02.log) |
| `resume14-build-01` | `["npm.cmd", "run", "build", "--", "--webpack"]` | 0 | [record](evidence/resume14-build-01.json), [log](evidence/resume14-build-01.log) |
| `resume14-lock-01` | `["npm.cmd", "install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline"]` | 0 | [record](evidence/resume14-lock-01.json), [log](evidence/resume14-lock-01.log) |
