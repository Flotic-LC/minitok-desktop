# Desktop integration

For query variants, pagination, Issue fields and per-identity restrictions, read [Desktop command contracts](operations.md). For Team work, read [Team tasks](team-tasks.md). These rules apply to the Desktop-provided launcher, not bare qc-cli or QCA.

The host binds each business command, including command-specific help/schema, to a fresh call record. Top-level help/version is local. Append only business arguments; never copy a rewritten command or its endpoint/invocation ID from a transcript. Do not read Desktop credentials or fall back to an independent login.

## Invocation and recovery

Use the native Bash tool with the exact host-provided launcher, not a separately installed `qc-cli`. Execute known commands directly; when syntax is uncertain, inspect the exact command's `--help` or `--schema` and reuse that knowledge within the session. Do not invent commands or treat built-in tool names as CLI commands.

Desktop supports chains of at most 16 calls using the same fixed launcher for every call: `&&` continues on success, `||` continues on failure, and semicolons or newlines continue regardless. Prefer `&&` for dependent operations. Each call retains its own authorization; a chain is not atomic and earlier writes are not rolled back. Do not pipe to `head` or other programs, mix in `echo`/`cd`, run in the background, or use dynamic shell expressions. Literal quoted heredoc text and trailing `2>&1` on each call are supported. This shell-chain limit is distinct from a command's business batch size.

- If the Hook returns `COLLABORATION_CLI_SYNTAX_UNSUPPORTED`, nothing in that submission ran. Correct the identified syntax and submit a new tool call; never retry the unchanged command. Other failures do not imply that the whole chain was unstarted.
- Inspect each result. `outcome: not_started` means that command did not write; earlier commands may have succeeded. For a partial success, report `updatedFields` and `skippedFields` and preserve the original body when it was skipped. Do not replay successful fields or an entire chain containing successful writes.
- On an uncertain execution outcome, read the actual resource or receipt before any further write. Permission denial, cancellation or scope changes stop the operation; do not switch tools, identities or channels to bypass them. Old collaboration MCP tools are not fallbacks for CLI errors; separately authorized general built-in tools remain usable for their own purposes.
- If still blocked after correcting a supported syntax error, explain the blocker and next step instead of repeatedly guessing. Do not promise automatic retries or completion without evidence.

When asked what **you/the current Agent** can access, use host-exposed `agent inspect --json`. It reports registration, enablement, Runtime availability and project scope; it does not register or grant access. Do not substitute the user's `project list`.

## Approval and publication

Keep the existing host approval policy. Member removal/leave follows ordinary host approval; archive requires separate confirmation even in Full Access. Shell approval does not replace business approval. Do not automate confirmation or retry a denied operation through another entry.

For a Discussion host exposing Owner-delegated management, every delegated command requires explicit per-invocation approval, including removal/leave and Full Access. This is a narrow host capability, not a model-selected identity switch. See [identity boundaries](identities.md) for the supported scope; other workflows retain their existing approval policy.

Discussion-triggered turns keep the host's existing reply path. After an explicit `message send`, publish further public updates explicitly; the host does not post the final answer again (Team terminal replies retain their protocol). Local Session follow-ups do not automatically publish to the Discussion. Do not infer privacy or publication from a hidden Session title; follow the current turn's delivery context.

## Attachments and invitations

- To read a published attachment, use `file read --file-id <id> --json` when exposed. The host returns a turn-scoped `localPath` and cleans it up after the turn. Use a file/image tool to read it; retrieval alone is not comprehension. `file get` reads metadata. `file download --destination <path>` is persistent export with existing local-write approval.
- In a Discussion Agent turn, `message send --discussion-id <id> --text <text> --file-paths '["/absolute/workspace/report.txt"]' --json` sends approved local attachments with a message. Up to 10 files, 50 MB each. Generate files first; inspect the command Schema for structured content and existing file IDs. The host manages background upload and recovery. A published message does not mean attachments are available. Do not resend, silently drop rejected files or poll while delivery is pending.
- For a requested invitation, `project-invitation create --project-id <id> --json` uses the existing membership approval and returns `acceptUrl`. Give the link only to the intended recipient/requesting user; no invitation file is needed in Desktop. It is shareable access, not a login or Runtime credential.

Use absolute workspace paths for explicit input, uploads and exports. Do not read the Desktop data directory, credentials or other Sessions. Upload is not authorization to publish. Batches contain at most 100 items and preserve the host's approval and per-item results.
