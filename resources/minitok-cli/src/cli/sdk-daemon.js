"use strict";

// Minimal agent-sdk daemon (protocol 2) over stdio for the desktop shell.
// Serves model/BYOK preference queries from the same local JSON files the
// desktop bridge uses; does not spawn paid LLM calls.

const fs = require("fs");
const path = require("path");
const os = require("os");

const DAEMON_PROTOCOL_VERSION = 2;
const CAPABILITIES = ["multi_session_v2"];
const MAX_FRAME = 8 * 1024 * 1024;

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

function collectByokConfigs() {
  return readJson("byok-configs.json", []);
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

function handle(method, params) {
  switch (method) {
    case "initialize":
      return {
        daemon_protocol_version: DAEMON_PROTOCOL_VERSION,
        daemon_version: "1.5.7",
        capabilities: CAPABILITIES,
      };
    case "open_session":
      return { session_id: "desktop-" + Date.now().toString(36) };
    case "list_sessions":
      return { sessions: [] };
    case "close_session":
    case "delete_session":
    case "rename_session":
    case "shutdown":
      return {};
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
      const cfg = {
        id: "byok-" + now + "-" + Math.random().toString(36).slice(2, 8),
        providerId: String(input.providerId || input.provider || "custom"),
        label: String(input.label || input.displayName || "Untitled"),
        baseUrl: input.baseUrl ? String(input.baseUrl) : undefined,
        model: models[0] || undefined,
        models,
        createdAt: now,
        updatedAt: now,
      };
      list.push(cfg);
      writeJson("byok-configs.json", list);
      return { config: cfg };
    }
    case "delete_byok_config": {
      const id = String(params?.id || params?.configId || "");
      const list = collectByokConfigs().filter((c) => c.id !== id);
      writeJson("byok-configs.json", list);
      return { deleted: true };
    }
    case "update_byok_config":
    case "validate_byok_model":
    case "check_byok_config":
      return { ok: true };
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
      return { preferences: normalized };
    }
    case "get_usage_info":
      return { usage: null };
    case "account_info":
      return { account: null };
    case "authenticate":
      return { ok: true };
    case "keep_alive":
      return {};
    case "list_plugins":
    case "validate_plugins":
      return { plugins: [] };
    case "setproxy":
      return { ok: true };
    default:
      throw Object.assign(new Error("unknown method: " + method), { code: -32601 });
  }
}

function readMessages(buffer) {
  const messages = [];
  let rest = buffer;
  for (;;) {
    if (rest.startsWith("Content-Length:")) {
      const headerEnd = rest.indexOf("\r\n\r\n");
      if (headerEnd < 0) break;
      const header = rest.slice(0, headerEnd);
      const match = /Content-Length:\s*(\d+)/i.exec(header);
      if (!match) break;
      const len = Number(match[1]);
      const bodyStart = headerEnd + 4;
      if (rest.length < bodyStart + len) break;
      const body = rest.slice(bodyStart, bodyStart + len);
      rest = rest.slice(bodyStart + len);
      try { messages.push(JSON.parse(body)); } catch { /* skip */ }
      continue;
    }
    const nl = rest.indexOf("\n");
    if (nl < 0) break;
    const line = rest.slice(0, nl).trim();
    rest = rest.slice(nl + 1);
    if (!line) continue;
    try { messages.push(JSON.parse(line)); } catch { /* skip */ }
  }
  return { messages, rest };
}

function encode(msg) {
  const body = JSON.stringify(msg);
  return "Content-Length: " + Buffer.byteLength(body, "utf8") + "\r\n\r\n" + body;
}

function startSdkDaemon() {
  let buffer = "";
  const send = (msg) => {
    try { process.stdout.write(encode(msg)); } catch { /* ignore */ }
  };

  process.stdin.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    if (buffer.length > MAX_FRAME * 2) buffer = buffer.slice(-MAX_FRAME);
    const { messages, rest } = readMessages(buffer);
    buffer = rest;
    for (const msg of messages) {
      if (!msg || typeof msg !== "object") continue;
      const id = msg.id;
      if (id === undefined || id === null) continue;
      try {
        const result = handle(String(msg.method || ""), msg.params || {});
        send({ jsonrpc: "2.0", id, result });
      } catch (err) {
        send({
          jsonrpc: "2.0",
          id,
          error: { code: err.code || -32000, message: err.message || "error" },
        });
      }
    }
  });

  process.stdin.on("end", () => process.exit(0));
  process.stdin.on("error", () => process.exit(0));
}

module.exports = { startSdkDaemon, DAEMON_PROTOCOL_VERSION };
