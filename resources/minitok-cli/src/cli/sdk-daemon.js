"use strict";

// agent-sdk daemon protocol 2 over stdio for the desktop shell.
// Wire: SDK -> daemon = space-terminated JSON control_request;
//       daemon -> SDK = newline-terminated JSON control_response.
// Serves model/BYOK preference queries from local JSON files; no paid LLM calls.

const fs = require("fs");
const path = require("path");
const os = require("os");

const DAEMON_PROTOCOL_VERSION = 2;
// multi_session_v2 is required; business_* required when business is sent.
// Do NOT advertise daemon_keep_alive_v1 (disables client heartbeat watchdog).
const CAPABILITIES = [
  "multi_session_v2",
  "business_product_v1",
  "business_version_v1",
  "daemon_queries_v1",
  "daemon_validate_plugins_v1",
  "daemon_proxy_v1",
  "daemon_proxy_bypass_v1",
  "daemon_mcp_v1",
  "daemon_mcp_events_v1",
  "host_action",
  "byok_config_management_v1",
  "byok_config_read_v1",
  "mcp_apps_info_v1",
  "session_delete_v1",
  "session_title_sync_v1",
  "custom_context_v1",
  "msg_lifecycle_v1",
  "background_tasks_v1",
  "plan_mode_v1",
  "goal_v1",
  "goal_resume_v1",
  "goal_max_turns_v1",
  "goal_max_turns_unlimited_v1",
  "async_user_interaction_v1",
  "session_store_fork_barrier_v1",
  "reload_skills_v1",
  "selected_skills_v1",
  "skill_evolution_v1",
  "side_question_v1",
  "title_source_message_v1",
];
const MAX_FRAME = 8 * 1024 * 1024;
const DAEMON_VERSION = "1.5.7";

// or(): these methods must omit response field on success.
const OMIT_RESPONSE = new Set([
  "close_session",
  "delete_session",
  "shutdown",
  "update_byok_config",
  "set_model_preferences",
  "delete_byok_config",
]);

// Methods whose control_response frame must NOT include session_id (or() I()).
// Only enforced for DaemonConnection-bound request_ids (sdk_daemon_*).
const NO_SESSION_ON_RESPONSE = new Set([
  "initialize",
  "list_sessions",
  "delete_session",
  "shutdown",
  "update_byok_config",
  "set_model_preferences",
  "delete_byok_config",
  "authenticate",
  "get_models",
  "get_byok_config",
  "list_byok_configs",
  "list_plugins",
  "validate_plugins",
  "setproxy",
  "validate_byok_model",
  "create_byok_config",
  "account_info",
  "check_byok_config",
  "get_usage_info",
  "mcp.list_servers",
  "mcp_list_servers",
  "mcp.get_server",
  "mcp.status",
  "reload_plugins",
  "reload_skills",
  "get_skills_dialog",
]);

// QueryRunner-bound request_ids are Jr() random strings, never sdk_daemon_*.
// Their responses fall through acceptFrame → routeSessionMessage and MUST carry session_id.
function isDaemonConnectionRequestId(requestId) {
  return typeof requestId === "string" && requestId.startsWith("sdk_daemon_");
}

function userDataDir() {
  if (process.env.MINITOK_DESKTOP_USER_DATA) return process.env.MINITOK_DESKTOP_USER_DATA;
  const candidates = [
    path.join(os.homedir(), "AppData", "Roaming", "com.minitok.desktop"),
    path.join(os.homedir(), "AppData", "Roaming", "minitok-desktop"),
    path.join(os.homedir(), ".minitok"),
  ];
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, "settings.json")) || fs.existsSync(path.join(dir, "byok-configs.json"))) {
        return dir;
      }
    } catch { /* ignore */ }
  }
  return candidates[0];
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(userDataDir(), name), "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(name, value) {
  const dir = userDataDir();
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2), "utf8");
  } catch { /* ignore */ }
}

function collectModels() {
  const seen = new Set();
  const out = [];
  const add = (providerId, label, names) => {
    for (const name of names || []) {
      if (!name) continue;
      const key = providerId + "/" + name;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: "byok:" + encodeURIComponent(providerId) + "/" + encodeURIComponent(name),
        selectionKey: "byok:" + encodeURIComponent(providerId) + "/" + encodeURIComponent(name),
        key: "byok:" + encodeURIComponent(providerId) + "/" + encodeURIComponent(name),
        providerKey: providerId,
        providerDisplayName: label || providerId,
        modelKey: name,
        modelDisplayName: name,
        displayName: name,
        source: "user",
        status: "ready",
        enabled: true,
      });
    }
  };

  const settings = readJson("settings.json", null);
  const providers = settings?.inference?.providers || {};
  const activeId = settings?.inference?.activeProviderId;
  const active = (activeId && providers[activeId]) || Object.values(providers)[0];
  if (active) {
    add(activeId || active.id || "minitok", active.label, active.models || (active.defaultModel ? [active.defaultModel] : []));
  }

  for (const cfg of readJson("byok-configs.json", [])) {
    if (!cfg || typeof cfg !== "object") continue;
    const names = [];
    if (cfg.model) names.push(String(cfg.model));
    if (Array.isArray(cfg.models)) {
      for (const m of cfg.models) {
        const n = typeof m === "string" ? m : (m && (m.model || m.id)) || "";
        if (n) names.push(String(n));
      }
    }
    add(String(cfg.providerId || cfg.id || "custom"), cfg.label, names);
  }

  try {
    const legacyPath = path.join(os.homedir(), "AppData", "Roaming", "minitok-desktop", "settings.json");
    const legacy = JSON.parse(fs.readFileSync(legacyPath, "utf8"));
    const lp = legacy?.inference?.providers || {};
    const lid = legacy?.inference?.activeProviderId;
    const provider = (lid && lp[lid]) || Object.values(lp)[0];
    if (provider) {
      add(lid || provider.id || "legacy", provider.label, provider.models || (provider.defaultModel ? [provider.defaultModel] : []));
    }
  } catch { /* ignore */ }

  return out;
}

// H8i in electronMain projects models as {id, displayName, maxInputTokens, ...}
// and reads displayName/protocol/authType off the config. Legacy files store
// models as string arrays and label instead of displayName.
function normalizeByokConfig(cfg) {
  if (!cfg || typeof cfg !== "object") return cfg;
  const providerId = String(cfg.providerId || cfg.provider || "custom");
  const models = [];
  const seen = new Set();
  const pushModel = (name, src) => {
    if (!name) return;
    const id = String(name);
    if (seen.has(id)) return;
    seen.add(id);
    models.push({
      id,
      displayName: (src && (src.displayName || src.name)) || id,
      maxInputTokens: Number((src && src.maxInputTokens) || 128000),
      maxOutputTokens: Number((src && src.maxOutputTokens) || 8192),
      vision: !!(src && (src.vision || src.isVision)),
      reasoning: !!(src && (src.reasoning || src.isReasoning)),
      reasoningEfforts: (src && (src.reasoningEfforts || src.efforts)) || [],
    });
  };
  if (cfg.model) pushModel(cfg.model);
  if (Array.isArray(cfg.models)) {
    for (const m of cfg.models) {
      if (typeof m === "string") pushModel(m);
      else if (m && typeof m === "object") pushModel(m.id || m.model || m.name, m);
    }
  }
  const protocolMap = {
    "openai-compatible": "openai",
    "openai-responses": "openai-responses",
    "anthropic-compatible": "anthropic",
    ollama: "openai",
    custom: "openai",
  };
  return {
    ...cfg,
    providerId,
    displayName: cfg.displayName || cfg.label || providerId,
    label: cfg.label || cfg.displayName || providerId,
    protocol: cfg.protocol || protocolMap[providerId] || "openai",
    authType: cfg.authType || (providerId === "ollama" ? "none" : "api_key"),
    model: models[0] ? models[0].id : cfg.model,
    models,
  };
}

function collectByokConfigs() {
  const list = readJson("byok-configs.json", []);
  return (Array.isArray(list) ? list : []).map(normalizeByokConfig).filter(Boolean);
}

function collectByokProviders() {
  const list = [
    { id: "openai-compatible", label: "OpenAI-compatible", keyless: false },
    { id: "anthropic-compatible", label: "Anthropic-compatible", keyless: false },
    { id: "ollama", label: "Ollama (local)", keyless: true },
    { id: "custom", label: "Custom endpoint", keyless: false },
  ];
  const settings = readJson("settings.json", null);
  for (const [id, prov] of Object.entries(settings?.inference?.providers || {})) {
    if (!list.some((p) => p.id === id)) {
      list.push({ id, label: prov?.label || id, keyless: prov?.mode === "local" });
    }
  }
  return list;
}

function nowIso() {
  return new Date().toISOString();
}

function handle(method, params) {
  switch (method) {
    case "initialize": {
      // Daemon-level initialize includes daemon_protocol_version/sdk_version.
      // Query-level initialize (QueryRunner.performInitialize) carries hostActions
      // /supportsCatalogReadyInitialize and must return CLI capabilities.
      if (params && (params.daemon_protocol_version !== undefined || params.sdk_version !== undefined)) {
        return {
          daemon_protocol_version: DAEMON_PROTOCOL_VERSION,
          daemon_version: DAEMON_VERSION,
          capabilities: CAPABILITIES,
        };
      }
      return {
        protocol_version: "1.0.0",
        capabilities: CAPABILITIES,
        commands: [],
        agents: [],
        skills: [],
        account: {},
      };
    }
    case "mcp.list_servers":
    case "mcp_list_servers":
      return { servers: [] };
    case "mcp.get_server":
      return { server: null, info: null, tools: [] };
    case "mcp.status":
      return { servers: [] };
    case "reload_plugins":
      // sHt/nHt in electronMain read result.plugins.map / commands / agents.
      return { error_count: 0, commands: [], agents: [], plugins: [] };
    case "reload_skills":
      return { skills: [] };
    case "get_skills_dialog":
      return { skills: [] };
    case "open_session":
      return { session_id: "desktop-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
    case "list_sessions":
      return { sessions: [] };
    case "close_session":
    case "delete_session":
    case "shutdown":
      return undefined;
    case "rename_session": {
      const id = String(params?.session_id || params?.local_session_id || "desktop");
      return {
        session: {
          local_session_id: id,
          title: String(params?.title || id),
          state: "ready",
          created_at: nowIso(),
          updated_at: nowIso(),
        },
      };
    }
    case "get_models":
      return { models: collectModels() };
    case "get_byok_config":
      return { providers: collectByokProviders() };
    case "list_byok_configs":
      return { configs: collectByokConfigs() };
    case "create_byok_config": {
      const list = collectByokConfigs();
      const now = Date.now();
      const input = params?.config || params || {};
      const models = [];
      if (input.model) models.push(String(input.model));
      if (Array.isArray(input.models)) {
        for (const m of input.models) {
          const n = typeof m === "string" ? m : (m && (m.model || m.id)) || "";
          if (n) models.push(String(n));
        }
      }
      const cfg = normalizeByokConfig({
        id: "byok-" + now + "-" + Math.random().toString(36).slice(2, 8),
        providerId: String(input.providerId || input.provider || "custom"),
        label: String(input.label || input.displayName || "Untitled"),
        displayName: String(input.displayName || input.label || "Untitled"),
        baseUrl: input.baseUrl ? String(input.baseUrl) : undefined,
        model: models[0] || undefined,
        models,
        protocol: input.protocol,
        authType: input.authType,
        createdAt: now,
        updatedAt: now,
      });
      list.push(cfg);
      writeJson("byok-configs.json", list);
      return { config: cfg };
    }
    case "delete_byok_config": {
      const id = String(params?.id || params?.configId || "");
      const list = collectByokConfigs().filter((c) => c.id !== id);
      writeJson("byok-configs.json", list);
      return undefined;
    }
    case "update_byok_config":
      return undefined;
    case "validate_byok_model":
      return { success: true };
    case "check_byok_config":
      return { success: true };
    case "set_model_preferences": {
      const items = Array.isArray(params?.preferences)
        ? params.preferences
        : (Array.isArray(params) ? params : []);
      const normalized = [];
      const seen = new Set();
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const modelKey = String(raw.modelKey || "").trim();
        if (!modelKey || seen.has(modelKey)) continue;
        seen.add(modelKey);
        normalized.push({
          modelKey,
          visible: raw.visible === true,
          contextWindow: raw.contextWindow ?? null,
          reasoningEffort: raw.reasoningEffort ?? null,
        });
      }
      if (normalized.length > 0) writeJson("model-preferences.json", normalized);
      return undefined;
    }
    case "get_usage_info":
      return { usage: null, session: {} };
    case "account_info":
      return { account: {} };
    case "authenticate":
      return { authenticated: true };
    case "keep_alive":
      return undefined;
    case "list_plugins":
      return { plugins: [] };
    case "validate_plugins":
      return { reports: [] };
    case "setproxy":
      return { proxy: null, no_proxy: null };
    // QueryRunner session-scoped control_requests that the shell must acknowledge.
    case "set_plan_mode":
      return {};
    case "update_goal_max_turns":
      return {};
    case "can_use_tool":
      return { behavior: "allow" };
    case "request_user_input":
    case "async_user_interaction":
      return {};
    case "side_question":
      return {};
    case "title_generation":
      return {};
    default:
      throw Object.assign(new Error("unknown method: " + method), { code: "UNKNOWN_METHOD" });
  }
}

// Balanced-brace JSON frame scanner. Handles space-terminated (SDK writeFrame)
// and newline-terminated input. Leaves incomplete tail in rest.
function readMessages(buffer) {
  const messages = [];
  let rest = buffer;
  for (;;) {
    rest = rest.replace(/^[ \t\r\n]+/, "");
    if (!rest.startsWith("{")) {
      const idx = rest.indexOf("{");
      if (idx < 0) return { messages, rest: "" };
      rest = rest.slice(idx);
    }
    let depth = 0;
    let inStr = false;
    let esc = false;
    let end = -1;
    for (let i = 0; i < rest.length; i++) {
      const c = rest[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end < 0) break;
    const body = rest.slice(0, end + 1);
    rest = rest.slice(end + 1);
    if (rest[0] === "\r" && rest[1] === "\n") rest = rest.slice(2);
    else if (rest[0] === " " || rest[0] === "\n" || rest[0] === "\r") rest = rest.slice(1);
    try {
      const msg = JSON.parse(body);
      if (msg && typeof msg === "object") messages.push(msg);
    } catch { /* skip malformed */ }
  }
  return { messages, rest };
}

function encode(msg) {
  return JSON.stringify(msg) + "\n";
}

// Last successful open_session id. QueryRunner-bound frames that arrive without
// session_id still need one on the response so acceptFrame can route them.
let activeSessionId = "";

function debugLog(...args) {
  if (process.env.MINITOK_SDK_DEBUG !== "1") return;
  const line = "[sdk-daemon] " + args.map(String).join(" ");
  try { process.stderr.write(line + "\n"); } catch { /* ignore */ }
  try {
    const dir = process.env.MINITOK_SDK_DEBUG_FILE
      || path.join(os.tmpdir(), "minitok-sdk-daemon.debug.log");
    fs.appendFileSync(dir, new Date().toISOString() + " " + line + "\n", "utf8");
  } catch { /* ignore */ }
}

function resolveFrameSessionId(requestId, method, msgSessionId) {
  if (msgSessionId) return String(msgSessionId);
  // DaemonConnection-bound responses follow or() rules: I() methods omit session_id.
  if (isDaemonConnectionRequestId(requestId)) {
    if (method === "open_session" || method === "rename_session" || method === "close_session") {
      return activeSessionId || undefined;
    }
    if (NO_SESSION_ON_RESPONSE.has(method)) return undefined;
    return activeSessionId || undefined;
  }
  // QueryRunner-bound: routeSessionMessage requires session_id on the frame.
  return activeSessionId || undefined;
}

function sendSuccess(requestId, method, result, frameSessionId) {
  const response = { subtype: "success", request_id: requestId };
  const frame = { type: "control_response", response };
  let sessionId = frameSessionId;
  if (method === "open_session" && result && result.session_id) {
    sessionId = String(result.session_id);
    activeSessionId = sessionId;
  } else if (!sessionId) {
    sessionId = resolveFrameSessionId(requestId, method, frameSessionId);
  }
  if (sessionId) frame.session_id = sessionId;
  if (method === "open_session" && result && result.session_id) {
    // An(e) reads frame.session_id; Dn requires response body omitted.
  } else if (!OMIT_RESPONSE.has(method) && method !== "keep_alive") {
    response.response = result === undefined ? {} : result;
  }
  debugLog("OUT success", method, "rid=" + requestId, "sid=" + (frame.session_id || "-"));
  try { process.stdout.write(encode(frame)); } catch { /* ignore */ }
}

function sendError(requestId, err, method, msgSessionId) {
  const response = {
    subtype: "error",
    request_id: requestId,
    error: (err && err.message) || String(err),
    code: (err && err.code) || "DAEMON_ERROR",
    retryable: false,
  };
  const frame = { type: "control_response", response };
  // Errors for QueryRunner-bound requests must still route via session_id,
  // otherwise acceptFrame falls through to routeSessionMessage and throws.
  const sessionId = msgSessionId || resolveFrameSessionId(requestId, method || "", msgSessionId);
  if (sessionId) frame.session_id = sessionId;
  debugLog("OUT error", method || "?", "rid=" + requestId, "sid=" + (frame.session_id || "-"), response.code, response.error);
  try { process.stdout.write(encode(frame)); } catch { /* ignore */ }
}

function handleFrame(msg) {
  const type = msg.type;
  if (type === "keep_alive" || type === "control_cancel_request" || type === "control_cancel") {
    return;
  }
  if (type !== "control_request") {
    debugLog("IN skip type=" + type);
    return;
  }
  const requestId = msg.request_id;
  if (typeof requestId !== "string" || !requestId) return;
  const req = msg.request && typeof msg.request === "object" ? msg.request : {};
  // QueryRunner sends some controls with subtype only (e.g. set_plan_mode);
  // agent-sdk eu() accepts type OR subtype as the method name.
  let method = String(req.type || req.subtype || "");
  if (method.startsWith("daemon.")) method = method.slice("daemon.".length);
  if (!method) {
    debugLog("IN missing method keys=" + Object.keys(req).join(","), "rid=" + requestId, "raw=" + JSON.stringify(msg).slice(0, 500));
    sendError(requestId, Object.assign(new Error("missing request type"), { code: "BAD_REQUEST" }), "", msg.session_id);
    return;
  }
  const params = { ...req };
  delete params.type;
  delete params.subtype;
  if (msg.session_id !== undefined && params.session_id === undefined) {
    params.session_id = msg.session_id;
  }
  debugLog("IN", method, "rid=" + requestId, "sid=" + (msg.session_id || "-"), "daemonRid=" + isDaemonConnectionRequestId(requestId));
  try {
    const result = handle(method, params);
    sendSuccess(requestId, method, result, msg.session_id);
  } catch (err) {
    sendError(requestId, err, method, msg.session_id);
  }
}

function startSdkDaemon() {
  let buffer = "";
  process.stdin.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    if (buffer.length > MAX_FRAME * 2) buffer = buffer.slice(-MAX_FRAME);
    const { messages, rest } = readMessages(buffer);
    buffer = rest;
    for (const msg of messages) handleFrame(msg);
  });
  process.stdin.on("end", () => process.exit(0));
  process.stdin.on("error", () => process.exit(0));
}

module.exports = { startSdkDaemon, DAEMON_PROTOCOL_VERSION };
