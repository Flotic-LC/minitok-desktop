# QAS/QCA execution context

This reference applies only when QAS/QCA supplies an authenticated CLI launcher and its capabilities. Installing this Skill alone does not connect qc-cli to QCA: the package's Runtime-context API is an integration seam, not a cloud credential broker. Without a supplied CLI entry, report the limitation; do not create a Desktop invocation ID, read MCP headers or obtain a token yourself.

- Use the fixed identity and exact Discussion/Issue/source-message references from the current host brief. A Discussion mention executes with RuntimeAgent permissions; the triggering user and Agent owner do not grant their User permissions to the command.
- Consume the provided background and its coverage. Fetch history only when needed, using the host-exposed command Schema and the supplied history boundary. If that command cannot preserve the required boundary, report the missing capability instead of claiming a consistent snapshot.
- Preserve the host's final-reply `clientMessageId`, `replyToMessageId` and any Team result fields (`textBlockId`, `discussionTeamId`, `leaderMemberId`). Do not replace them with generated IDs or use the final-reply ID for progress messages. Reconcile unknown results before retrying the same intended reply.
- Follow the current host's explicit versus automatic publication contract. QAS may reconcile a final receipt and publish a missing result after execution; coordinate with that contract rather than sending a second final answer. Only report delivery after a successful receipt.
- Cloud artifacts use the host's persistent artifact capability, such as DeliverArtifacts/CAS, and the exposed collaboration file-transfer interface. Desktop `file read` cache paths and `message send --file-paths` are not implicitly available. Do not treat a sandbox path or a CAS artifact ID as an already published collaboration file ID.
- Desktop `create_team_task`, local Session tools and CLI `team-task` coordinators are not automatically present. Only use explicitly supplied cloud task capabilities; a textual @ is not proof of dispatch. Preserve the host's Team source, target and recursion restrictions.
- Keep the cloud host's existing approval policy. A Runtime credential or permission to execute Shell is not approval for a business mutation. If a required approval cannot be obtained through the supplied host capability, stop; do not use standalone confirmation flags or User login to proceed.

This Skill does not enable cloud Owner delegation, external Agent registration, a worker/daemon or new server permissions.
