# Project selection and creation from a Discussion

Apply this procedure when a concrete, continuing work item requires an Issue and its Project is unresolved, or when the user explicitly requests a different creation target. Use the current environment, host-provided CLI launcher and Agent Runtime. This procedure does not grant user/Owner read access, enable passive invocation, or alter system prompts.

## Preconditions

- Establish the work title, intended outcome and completion condition from the current request or a confirmed question answer. A selected template without concrete work requires clarification first.
- Preserve read-only, plan-only, no-creation and no-execution constraints. Do not initiate Project creation merely to answer a question or return a plan.
- Prefer a verified existing Issue for the same outcome. Do not create a replacement for an unreadable candidate.
- Reuse an explicitly selected, accessible Project or the source Discussion's suitable linked Project. Do not ask again unless the user requests a change, the target is ambiguous, or current access fails.

## Request a Project decision

1. Read a bounded page with the supplied launcher's `project list --json`. Interpret results as Agent-accessible Projects only. Follow supported continuation or filtering when resolving a requested candidate; an empty or partial result says nothing about the human's full directory.
2. Use the existing AskUserQuestionAsync tool in normal mode. Publish one single-choice question in the client language asking where the confirmed work should be tracked. Include the work title so the answer remains attached to the same intent.
3. Include at most two relevant verified Project candidates and one create-Project action. Use short labels and empty descriptions. Disambiguate duplicate names with a verified identifier; preserve the corresponding UUIDs from tool results for subsequent commands. If no candidate is available, offer create Project and defer tracking. The existing card provides free text for another name/link; do not add a duplicate Other option or invent Projects to fill the card.
4. End the turn after publication. Only an actual matching answer permits continuation. Historical choices, recommendation order, elapsed time and quoted answers do not select a Project.
5. For free text, resolve an exact name or supplied reference in the permitted scope. If it is ambiguous or cannot be read, request the missing reference or report the limitation; do not choose the first result. Revalidate a selected Project before a write when state may have changed.

For a host-bound onboarding chain, use its existing question projection and matched answer continuation. Other Discussion turns use the host's available question/answer path. If no working interactive path is exposed, ask a plain question in the current Discussion and wait; never claim that a card was displayed. Do not introduce arbitrary UI JSON, synchronous planning tools, or an indefinitely waiting CLI process.

A defer answer or a skipped/closed question does not authorize any write. Continue ordinary conversation without reopening the same question automatically. Card dismissal is a display action, not a successful business selection or a completed execution.

## Continue with the selected action

An existing Project answer confirms a creation target for the stated work. It does not approve a mutation. If the preceding question/request did not establish an intent to create the Issue, obtain that decision before invoking a write. Use only the available command and existing approval policy; do not ask for a second chat confirmation when the request is already explicit and the host will obtain the required permission.

For a create-Project answer:

1. Obtain the Project name and any fields required by the installed `project create --schema`. Reuse names explicitly supplied by the user. If a name is missing, use one existing question card with concrete proposed names and free text; no unsupported assumptions about visibility, members or administrators.
2. Invoke the supported `project create` through the supplied launcher. Desktop may expose a specific Runtime Owner management delegation; the host and server determine that identity and require per-operation confirmation. Do not set identity flags or substitute the triggering user's credentials. A selected name is not approval.
3. Preserve the returned Project ID and resourceMarkdown. Creation success does not establish Agent membership. Verify actual Agent accessibility before continuing. If access is missing, stop and use only an exposed scoped authorization workflow; do not automatically add members or send invitations. Agent Owner and Project administrator are distinct roles.
4. On rejection/cancellation, stop the write path. After an unknown outcome, read back before retrying. Prefer the existing exact-name resolver (`project get --project <exact-name> --json`, or `issue get --project-id <id> --issue <exact-title> --json`) when no returned ID exists. It refuses incomplete or ambiguous candidates; only a completed lookup returning not_found establishes absence in the current Runtime scope. A partial list, grep miss, or an inaccessible newly created Project cannot establish absence. Do not recreate a Project solely because the Agent cannot list it. If the Project exists but the next operation fails, retain that Project rather than creating another.

### Access after Project creation

A Project detail read does not invoke the host's linked-Issue authorization workflow. A confirmed Project creation receipt followed by an Agent read failure requires a separate access decision, not another creation attempt.

When the user requests continued work in that Project, Desktop may expose `project-agent add` through its existing Runtime Owner management delegation. Inspect the installed command Schema. A request must identify exactly the confirmed Project and the executing Agent's verified Profile ID from trusted host context; do not infer an ID from a display name or select a different Agent. Prepare only that membership request through the supplied launcher and wait for the existing per-operation permission card. This is an explicit, persistent membership grant, not a read-only operation or an implicit consequence of creating the Project. The server determines whether the Runtime Owner may add that Agent to that Project.

Use `--expected-version` from the confirmed Project receipt or an authorized read. A version conflict requires a new authorized read; never guess or increment a version. If the command, verified identity, resource version or approval path is unavailable, report the missing capability and stop. Do not invent a permission card, generate an invitation, add other participants or switch credentials. After confirmed membership, re-read the Project with the original Agent Runtime before continuing the separately authorized Issue operation. Rejection or cancellation ends this access request. Do not claim that the complete new-Project workflow passed when access was supplied manually outside this path.

### Create the complete Issue in one write

After the recording decision and Project are confirmed, prepare the complete description before requesting creation. Use the client's language. Include the observed problem or desired outcome, the bounded scope, and explicit acceptance criteria derived from the user's request. Preserve any no-execution constraint. Do not invent deadlines, measurements, owners or additional work; clarify a material missing completion condition before writing.

Read `issue create --schema`. For prose, write a UTF-8 Markdown file inside the allowed workspace, then invoke the supplied launcher once:

```sh
<launcher> issue create --project-id <verified-project-id> --title '<confirmed-title>' --workflow-status backlog --description-file <absolute-workspace-path>/issue-description.md --json
```

The CLI converts this file into the supported text content block before approval and sends it in the same creation request. Desktop rejects missing or blank prose before approval with `issue_description_required` / `not_started`; prepare the complete description before retrying. `issue create` does not accept the Desktop update-only `--description` flag. Do not combine `--description-file` with `contents`, including an empty array. Do not create a title-only placeholder and schedule an `issue update` to supply already-known content.

For structured content, `--input` instead accepts a request envelope, for example `{"body":{"title":"<confirmed title>","workflowStatus":"backlog","contents":[{"type":"text","text":"<complete description and acceptance criteria>"}]}}`. The CLI supplies omitted block IDs. Use the installed Schema for other block types; do not pass a raw body or invent a rich-text document format. Keep the input file inside the allowed workspace.

If the input is rejected, correct the representation before creation, retaining the same agreed scope and acceptance criteria. If the receipt unexpectedly lacks that content, report a partial result and verify the same Issue before any repair; never treat create-then-update as successful one-write creation or create a duplicate. Retain the real receipt and resourceMarkdown. Creation does not assign or execute work. If creation is unavailable or access fails, report that stage without changing identity. Do not silently change the source Discussion's Project, remove existing Issue links or claim association succeeded; association and multiple-Issue editing are separate steps.

## Result contract

Preserve the agreed title, outcome and completion criteria in the create payload. If input validation rejects the request, inspect the installed create Schema and correct its representation; do not remove required user content just to obtain a successful create. Read back the body after success. An empty or incomplete description is a partial result, not completed tracking; preserve that same Issue when correcting it, rather than creating another.

Return the confirmed Project/Issue link, the actual completed stage and any blocking next step. Distinguish selected, created, readable, associated, assigned and executing. Only confirmed business results establish completion. Pending/denied permission is not success, a returned read is not an authorization audit, and a private decision is not permission to publish to another audience.

## Pending interaction boundary

If Desktop returns COLLABORATION_ONBOARDING_QUESTION_PENDING, no write or approval was started. End this turn and wait for the published question answer. Do not retry, reformulate a mutation, switch tools or claim that the user selected a candidate. The host-matched answer in a subsequent turn resumes the workflow; it does not bypass the existing mutation approval.
