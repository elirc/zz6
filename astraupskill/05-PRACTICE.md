# Publication and exemption exercises

Exercise one: add two memberships for the same tenant user with roles targeted by a publication. Predict the acknowledgment count before running the command. The intended unit is one recipient user for one version, not one row per matching membership. Verify the returned version, stored current pointer, archived predecessor and the audit assignee count, then inspect the recipient IDs themselves.

Exercise two: inject a failure after at least one acknowledgment has been appended during publication. Record an independent copy of the entire mock database before starting. Prove that the failure was reached late, then compare policies, versions, acknowledgments, exception requests and audits. Repeat through createPolicyWithInitialVersion so a newly created parent policy also has to roll back.

Exercise three: corrupt an exception's linked acknowledgment one field at a time. Try a missing row, another policy ID, another version ID, another requester and a missing reciprocal exception ID. Each attempt must reject before committing a decision. Explain why matching the acknowledgment ID alone would not prove the relationship is safe.

Exercise four: acknowledge a pending record, save its timestamp and audit count, then repeat the call with a different optional note. The second call must return the original result and leave history unchanged. Contrast that behavior with approving an already decided exception: the latter is a conflict, not an idempotent retry that can rewrite a reviewer note.

Exercise five: add a peer employee's pending exception and inspect both policy and dashboard summaries as the original employee. The count should remain self-scoped and the tenant audit feed should remain unavailable. Then switch to the manager and verify the tenant count includes both requests. Write down which permission check and predicate produce each difference before changing the UI label.

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
