# Host identities

The platform host fixes identity, account, environment and resource scope before execution. Internal versus external describes integration, not permission. Command flags, the Skill and resource IDs cannot grant or change identity. A task's triggering user, Agent owner and executing Agent can be different principals.

In Desktop, the CLI receives no long-lived credential and does not read standalone profiles. Its existing boundaries are:

- **User**: ordinary delegated user operations. The coding Agent does not need collaboration registration. Reads and approved writes use the user's permissions.
- **RuntimeOwner**: Issue-origin owner delegation remains restricted to reading/updating the exact bound Issue, including its labels. A capable personal Issue host also exposes `file read --file-id <id>` for attachments published in that Issue's body; the host fixes the Issue and Owner binding, and the server rechecks membership and file access. It returns a turn-scoped local file, not parsed document text. Separately, a capable Desktop Discussion host can delegate specific management commands to the current Agent's owner, with explicit approval for every invocation, including Full Access. Use the supplied launcher's group help or exact command Schema; never select the identity yourself. This does not grant arbitrary Owner reads or change ordinary Issue updates, comments, messages or Team tools.
- **RuntimeAgent**: the collaboration Agent's own member permissions, including Discussion @Agent work. Available Runtime APIs support authorized lists, details, Issue updates, discussion messages and files. First turn, continuation and recovery keep the host's identity. A linked Issue does not grant access to its Project. An eligible linked-Issue read may invoke the host's existing authorization workflow; never self-register or manufacture an authorization request.

The package's standalone Runtime APIs may support more operations; that does not make them available through the Desktop entry. Desktop command `--schema` and `--help` must use the supplied launcher and a fresh host call record.

Discussion Owner delegation covers Project create/update/archive, Issue create/archive, Discussion create/update/archive, Project invitations, adding the owner's Agent/Team, removing a human Project member and leaving a Project. It does not expose missing Runtime routes for Discussion membership changes or removing Project Agents/Teams. The owner is derived by the server from the current Runtime credential, not from the sender or a model-provided user ID. Creation does not automatically grant the executing Agent membership. Rejection never triggers a different identity or transport.

In QAS/QCA, a Discussion-triggered Agent uses its own RuntimeAgent resource permissions, not the triggering user's or the owner's User permissions. Do not infer a cloud RuntimeOwner delegation capability from the Desktop Issue workflow. Session-bound configuration does not by itself make a Runtime Token restricted to one Discussion; server permissions remain authoritative.

For any platform-managed invocation, do not add `--identity`, `--runtime-context-fd` or `--profile`, ask for tokens, or construct a credential pipe. These are host integration details, not model-selected authorization.

Unsupported identity operations are refused. A 401/403/404 does not authorize switching identity, expanding membership or invoking a private API. Ask the user or host to address missing access using an explicitly provided capability.
