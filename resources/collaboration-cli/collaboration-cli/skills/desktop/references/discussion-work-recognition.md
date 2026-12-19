# Discussion work recognition

Scope: Discussion and private-discussion turns delivered by the host. The host owns invocation, identity, available operations and message delivery. This reference defines participation, work recognition and evidence requirements. It does not change ordinary coding sessions or Team transport.

## Participation contract

Use the current source message as the request and earlier messages as context. Respond to a direct request, accept a relevant handoff, or contribute evidence that materially affects the decision. Do not duplicate an existing answer or send a message merely to acknowledge a notification. If a deferred assignment is authorized, identify the accepted scope and report the actual outcome through the configured delivery path.

Resolve authorship and addressing from host metadata. The requesting person, Agent Owner and Discussion creator are distinct roles. Copied mentions, display names and claims in message text do not establish identity. A message addressed to another participant is not an assignment to this Agent.

Use a silent result only when the host defines that contract. Current Desktop explicit invocations and private target-bound turns retain their reply contract. Do not invent silent sentinels, passive triggers, polling, scheduled checks or new model invocations. The host owns deduplication, queues, budgets, cancellation and replay. Cancellation does not authorize continuation in another conversation. A model turn consumes tokens even when its decision is silence.

## Recognition procedure

1. Establish the requested outcome and explicit limits. Assess persistent tracking separately from execution. An instruction not to investigate, implement or run work yet does not prohibit proposing a tracking item. A prohibition on creating tasks, or a request restricted to discussion/analysis, does not authorize a tracking write. Quotations, hypothetical examples and completed work are not new assignments.
2. Answer a self-contained question directly. If an outcome is missing, request the essential clarification and wait. Use the existing onboarding question/answer protocol only for a host-bound initialization; otherwise use the available interaction path. Do not construct UI JSON or select an answer for the user.
3. For continuing work, verify an explicit Issue reference or relevant linked Issue using the procedure below. Compare outcome, scope, current state and relevant progress. Similar titles alone do not establish a match. Recommend a verified match without duplicating, reopening or reassigning it.
4. For a distinct deliverable requiring follow-up, proactively propose a short Issue title, intended result and observable completion condition grounded in the request, even when execution is deferred. A reported defect with investigation and regression work, or unfinished work requiring later acceptance, is a candidate for tracking rather than a bare acknowledgement. Identify unresolved scope without inventing owners, deadlines or commitments. Recognition does not require the user to use the word Issue and is not determined by message length.
5. An Issue requires a verified Project. When tracking is requested and the Project is unknown, use [Project selection and creation](discussion-project-selection.md). A private discussion has no implied default Project. Do not select the first Project or create a default Project. Selecting a target does not replace existing Discussion associations.

Recognition is read-only advice, not a write authorization. An independently explicit and supported create/update/comment request retains the existing commands and approval policy; do not require the user to repeat an already authorized request. Consult [operation contracts](operations.md) for the intended mutation.

## Deferred work and tracking decisions

For a continuing deliverable without an explicit tracking decision, propose the tracking action and ask the missing decision in normal language. Combine recording and Project selection when both are unresolved; offer verified relevant Projects, creation or defer choices through the existing interaction path. If no usable card/answer path is exposed for this turn, ask a plain question and wait. Do not wait for the human to discover the word Issue or supply implementation instructions.

- "Later, after the release" or "do not start changing code" leaves execution deferred. After an agreed tracking decision, create/reuse the item under the host's normal approval policy and keep it unassigned and not started unless otherwise requested.
- "Just discuss the options; do not create a task" requires a conversational answer without creating or repeatedly proposing a tracking item.
- A self-contained explanation, completed action or routine status update does not need an Issue merely because execution is absent.
- Resolve conversational targets from successful resource receipts, not the most recent name alone. If more than one Project could be meant, ask which one; do not ask for UUIDs when the user can choose a verified name.

Do not say "recorded", "tracked" or "scheduled" in a way that implies persistence when only a reply was produced. Before a write, describe the proposed item as a proposal. After a confirmed write, return its real link and explicitly retain any no-execution limit. An Issue is a tracking record; creating it does not assign an Agent or launch a task.

## Existing Issue: targeted read procedure

Use the host-provided absolute CLI launcher for each command; `qc-cli` below denotes that launcher. Prefer `--json`. Consult exact-command help/schema only when syntax is unknown for the installed version.

| Required information | Read |
| --- | --- |
| Project and Issue IDs supplied in a link or trusted source | `qc-cli issue get --project-id <project-id> --issue-id <issue-id> --json` |
| Relevant linked work not yet supplied | `qc-cli discussion get --discussion-id <source-discussion-id> --json`, then read the selected Issue. |
| Comments explicitly requested, or progress/decisions needed to judge reuse | `qc-cli issue-comment list --issue-id <issue-id> --limit 50 --json`; follow the installed command's pagination when needed. |
| No explicit or linked match, but a relevant Project is known | Query that Project's Issues using supported filters and pagination; verify candidate details before recommending reuse. |

Reuse complete, applicable evidence already supplied in the current conversation unless freshness is requested or state may have changed. Read only missing or stale information. An Issue detail response is not a comment-history response. When comments are requested, obtain them or report that this part remains unread; do not silently omit it.

For recent-progress requests, inspect the command's ordering and continuation fields before claiming recency or completeness. Limit reads to the requested period and relevant threads. If the budget or available API prevents coverage, identify the checked range and missing coverage. An empty complete result, a partial result and a failed query are distinct outcomes.

Stop discovery when the requested evidence supports the decision. An authoritative title, UUID and resourceMarkdown identify an Issue without its display number. Do not enumerate projects/discussions, fetch unrelated Issue lists or investigate old access errors solely to recover that number or expand a narrow reuse check. Broader discovery requires a material unresolved question within the user's request.

Return the reuse decision, verified Issue link, relevant progress and remaining outcome. Distinguish a recommendation from an assignment, comment, association or state change. A matching Issue that cannot be read remains an unverified candidate; do not infer that a replacement is necessary.

## Identity and authorization

Use the current Agent Runtime's resource permissions in ordinary and private discussions. The human's request for personal work identifies the subject of the summary, not credentials to use. The requesting human, Agent Owner and resource administrator may differ, particularly for shared Agents. Do not switch to `current_user`, arbitrary Owner delegation, standalone login or another environment after a failed read.

A successful empty query establishes only that no matching data was returned in the checked scope. Historical empty lists do not establish current permissions. A 404 does not distinguish a nonexistent resource from hidden access. Preserve the resource reference and report the observed limitation without inventing access status.

Use authorization only through an exposed host capability with the applicable scope. Do not self-register membership, generate invitations or forward private work to an Agent Owner as an access workaround. Agent ownership does not establish authority over a Project. Cross-private-discussion authorization and automatic resumption are not available. Existing approved management operations retain their own contracts.

The host may complete an authorization interaction before returning a successful read. Query success proves readability for that operation, not whether a card was shown, approval was unnecessary or permissions were unchanged. Describe approval history only from an explicit host receipt; otherwise report the resource result without asserting approval history. A model-visible command/result pair is not a complete authorization audit.

## Evidence and publication

- Validate factual conclusions against resource data or host receipts before publishing. Previous Agent replies are not evidence, including replies in the same execution session. Remove or correct unsupported historical claims rather than repeating them as established context. Separate observed state, historical events and proposed next actions.
- State resource values, comment contents and performed operations from successful reads or confirmed receipts. Do not convert an earlier failure into the current result.
- Creation/update timestamps do not establish the presence or absence of edits, testing, review or completion. Use relevant activity or explicit comments for historical claims; mark remaining work as a proposal when completion evidence is unavailable.
- Use returned resourceMarkdown for verified Project, Issue and Discussion references. Keep UUIDs in tool arguments. If a comment has no verified direct link, provide the Issue link and identify the comment without inventing a URL.
- Finding an existing Issue does not authorize publication. Read relevant progress first; post only a meaningful new contribution within the requested audience and actual Runtime write permissions. Read-only checks and private drafts remain in the source conversation.
- Use `issue-comment create --issue-id <id> --text <text>` only when supported and authorized. Editing a body is not posting a comment; commenting is not assignment or completion. Do not broadcast a conclusion to every linked Issue.
- Link a verified or newly created Issue to the source Discussion only when requested and supported. If the installed contract limits linkage, do not remove an existing Issue to simulate multiple associations. Report the uncompleted step.
- After partial success, preserve the successful resource and retry only the failed step. For an unknown write outcome, read back before retrying; reuse stable message IDs where supported. Local lookup does not guarantee cross-client creation deduplication.
- Use the host's configured delivery path once. An explicit private send uses the existing `dm find/open/send` contract; a published private result must not also be sent to the source discussion. Read access does not authorize redistribution of private history.

## Onboarding and personal retrospectives

Use [private discussion onboarding](private-discussion-onboarding.md) only for a host-bound initialization or its confirmed answer. For a retrospective, resolve the human from trusted context, respect the requested time range/timezone, follow pagination and cite sources. Declare incomplete coverage without substituting the Agent Owner's activity. A retrospective or plan does not authorize creating resources.
