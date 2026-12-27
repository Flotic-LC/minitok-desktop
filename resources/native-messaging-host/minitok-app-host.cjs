#!/usr/bin/env node

const fs = require("fs")
const os = require("os")
const path = require("path")

const clientsDirectory = path.join(os.homedir(), ".minitok", "browser-connector", "clients")
const staleAfterMs = 30_000
const futureTimestampToleranceMs = 5_000
let input = Buffer.alloc(0)
let watching = false
let lastSnapshot = ""

function removeInvalidRecord(file) {
  try {
    fs.unlinkSync(file)
  } catch {
    // Record that the file may already have been refreshed or deleted by the owning process.
  }
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code === "EPERM"
  }
}

function readClients() {
  let entries
  try {
    entries = fs.readdirSync(clientsDirectory)
  } catch {
    return []
  }
  const now = Date.now()
  return entries
    .flatMap((name) => {
      if (!name.endsWith(".json")) return []
      const file = path.join(clientsDirectory, name)
      try {
        const client = JSON.parse(fs.readFileSync(file, "utf8"))
        const age = now - client.timestamp
        if (
          !client.id ||
          !Number.isInteger(client.port) ||
          client.port <= 0 ||
          !Number.isInteger(client.pid) ||
          client.pid <= 0 ||
          typeof client.timestamp !== "number" ||
          !Number.isFinite(client.timestamp) ||
          age > staleAfterMs ||
          age < -futureTimestampToleranceMs ||
          !isProcessAlive(client.pid)
        ) {
          removeInvalidRecord(file)
          return []
        }
        return [client]
      } catch {
        removeInvalidRecord(file)
        return []
      }
    })
    .sort((left, right) => right.timestamp - left.timestamp || String(left.id).localeCompare(String(right.id)))
}

function writeMessage(message) {
  const body = Buffer.from(JSON.stringify(message))
  const header = Buffer.alloc(4)
  header.writeUInt32LE(body.length)
  process.stdout.write(Buffer.concat([header, body]))
}

function publish(reason, force = false) {
  const clients = readClients()
  const snapshot = JSON.stringify(clients)
  if (!force && snapshot === lastSnapshot) return
  lastSnapshot = snapshot
  writeMessage({
    type: "relayClientsChanged",
    protocolVersion: 2,
    reason: clients.length ? reason : "removed",
    clients,
    ...(clients.length ? {} : { error: "not_running" }),
  })
}

function handleMessage(message) {
  if (message?.type === "watchRelayClients" && message.protocolVersion === 2) {
    watching = true
    publish("initial", true)
    return
  }
  const clients = readClients()
  const first = clients[0]
  writeMessage(
    first
      ? { clients, port: first.port, pid: first.pid, timestamp: first.timestamp }
      : { error: "not_running", clients: [] },
  )
}

process.stdin.on("data", (chunk) => {
  input = Buffer.concat([input, chunk])
  while (input.length >= 4) {
    const length = input.readUInt32LE(0)
    if (length === 0 || length > 1024 * 1024) process.exit(1)
    if (input.length < length + 4) return
    const body = input.subarray(4, length + 4)
    input = input.subarray(length + 4)
    try {
      handleMessage(JSON.parse(body.toString("utf8")))
    } catch {
      writeMessage({ error: "invalid_request", clients: [] })
    }
  }
})

const timer = setInterval(() => {
  if (watching) publish("changed")
}, 1_000)
process.stdin.on("end", () => {
  clearInterval(timer)
  // Wait for full stdout output so Chrome does not receive a truncated Native Messaging response.
  process.stdout.end()
})
process.stdin.resume()
