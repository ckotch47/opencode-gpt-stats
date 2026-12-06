// Codex authentication and ChatGPT quota API boundary.
const API_BASE = "https://chatgpt.com/backend-api/wham"
const REQUEST_TIMEOUT_MS = 20_000
const MAX_RESPONSE_BYTES = 1_048_576
function authPath() {
  const path = require("node:path")
  const os = require("node:os")
  const home = process.env.CODEX_HOME || path.join(os.homedir(), ".codex")
  return path.join(home, "auth.json")
}

function readAuth() {
  const fs = require("node:fs")
  let raw
  try {
    raw = fs.readFileSync(authPath(), "utf8")
  } catch (cause) {
    const error = new Error("cannot read auth file")
    error.code = "no_auth"
    throw error
  }

  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    const error = new Error("auth file is not JSON")
    error.code = "no_auth"
    throw error
  }

  const token = parsed && parsed.tokens && parsed.tokens.access_token
  const accountId = parsed && parsed.tokens && parsed.tokens.account_id
  if (typeof token !== "string" || !token) {
    const error = new Error("no access token")
    error.code = "no_auth"
    throw error
  }

  return { token, accountId: typeof accountId === "string" ? accountId : undefined }
}

function tokenExpiry(token) {
  try {
    const part = token.split(".")[1]
    if (!part) return undefined
    const payload = JSON.parse(Buffer.from(part, "base64url").toString("utf8"))
    return typeof payload.exp === "number" ? payload.exp * 1000 : undefined
  } catch {
    return undefined
  }
}

function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function normalizeWindow(kind, window) {
  if (!window || typeof window !== "object") return undefined
  const used = num(window.used_percent)
  if (used === undefined) return undefined

  const resetAt = num(window.reset_at)
  const resetAfter = num(window.reset_after_seconds)

  return {
    kind,
    usedPercent: Math.max(0, Math.min(100, used)),
    windowSeconds: num(window.limit_window_seconds),
    resetAt: resetAt && resetAt > 0 ? resetAt : undefined,
    resetAfterSeconds: resetAfter !== undefined ? resetAfter : undefined,
  }
}

function normalizeUsage(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !raw.rate_limit || typeof raw.rate_limit !== "object") {
    const error = new Error("usage response schema changed")
    error.code = "schema"
    throw error
  }
  const rate = raw && raw.rate_limit && typeof raw.rate_limit === "object" ? raw.rate_limit : {}
  const primary = normalizeWindow("primary", rate.primary_window)
  const secondary = normalizeWindow("secondary", rate.secondary_window)
  if (!primary && !secondary) {
    const error = new Error("usage response has no recognized rate-limit window")
    error.code = "schema"
    throw error
  }

  const credits = raw && raw.credits && typeof raw.credits === "object" ? raw.credits : undefined
  const resets = raw && raw.rate_limit_reset_credits && typeof raw.rate_limit_reset_credits === "object" ? raw.rate_limit_reset_credits : undefined

  return {
    planType: typeof raw.plan_type === "string" ? raw.plan_type : undefined,
    limitReached: rate.limit_reached === true || (raw && raw.limit_reached === true),
    windows: [primary, secondary].filter(Boolean),
    credits: credits
      ? {
          hasCredits: credits.has_credits === true,
          unlimited: credits.unlimited === true,
          balance: typeof credits.balance === "string" ? credits.balance : credits.balance !== undefined ? String(credits.balance) : undefined,
        }
      : undefined,
    resetCredits: resets && num(resets.available_count) !== undefined ? { available: num(resets.available_count) } : undefined,
  }
}

function usageFetch() {
  try {
    const net = require("electron").net
    if (net && typeof net.fetch === "function") return (input, init) => net.fetch(input, init)
  } catch {
    // A plain Node process, such as a test, keeps the global fetch.
  }
  return typeof fetch === "function" ? fetch : undefined
}

async function boundedResponseText(response) {
  const reader = response.body && typeof response.body.getReader === "function" ? response.body.getReader() : undefined
  if (!reader) {
    const text = await response.text()
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      const error = new Error("response too large")
      error.code = "schema"
      throw error
    }
    return text
  }
  const chunks = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel()
        const error = new Error("response too large")
        error.code = "schema"
        throw error
      }
      chunks.push(Buffer.from(value))
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks).toString("utf8")
}

async function backendRequest(token, accountId, path, options) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "User-Agent": "codex_cli_rs/0.60.0",
    originator: "codex_cli_rs",
  }
  if (accountId) headers["ChatGPT-Account-Id"] = accountId

  const request = options || {}
  const body = request.body === undefined ? undefined : JSON.stringify(request.body)
  if (body !== undefined) headers["Content-Type"] = "application/json"

  const doFetch = usageFetch()
  if (!doFetch) {
    const error = new Error("no fetch in the main process")
    error.code = "network"
    throw error
  }

  let response
  try {
    response = await doFetch(`${API_BASE}${path}`, {
      method: request.method || "GET",
      headers,
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (cause) {
    const error = new Error("request failed")
    error.code = cause && (cause.name === "TimeoutError" || cause.name === "AbortError") ? "timeout" : "network"
    throw error
  }

  if (!response.ok) {
    const expired = response.status === 401 && tokenExpiry(token) !== undefined && tokenExpiry(token) < Date.now()
    const error = new Error(`HTTP ${response.status}`)
    error.code = response.status === 401 ? (expired ? "expired" : "unauthorized") : "http"
    error.status = response.status
    throw error
  }

  const contentLength = Number(response.headers && response.headers.get && response.headers.get("content-length"))
  if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
    const error = new Error("response too large")
    error.code = "schema"
    throw error
  }
  try {
    const text = await boundedResponseText(response)
    return JSON.parse(text)
  } catch (cause) {
    if (cause && cause.code === "schema") throw cause
    const error = new Error("response is not JSON")
    error.code = "parse"
    throw error
  }
}

function normalizeResets(raw) {
  const schemaError = () => {
    const error = new Error("reset response schema changed")
    error.code = "schema"
    throw error
  }
  if (
    !raw || typeof raw !== "object" || Array.isArray(raw) ||
    num(raw.available_count) === undefined || num(raw.total_earned_count) === undefined ||
    !Array.isArray(raw.credits)
  ) schemaError()
  for (const credit of raw.credits) {
    if (
      !credit || typeof credit !== "object" || Array.isArray(credit) ||
      typeof credit.id !== "string" || !credit.id ||
      typeof credit.status !== "string" ||
      typeof credit.is_supported_by_plan !== "boolean"
    ) schemaError()
  }
  const credits = raw.credits
  return {
    availableCount: num(raw && raw.available_count),
    totalEarnedCount: num(raw && raw.total_earned_count),
    credits: credits
      .filter((credit) => credit && typeof credit === "object")
      .map((credit) => ({
        id: typeof credit.id === "string" ? credit.id : undefined,
        title: typeof credit.title === "string" ? credit.title : undefined,
        description: typeof credit.description === "string" ? credit.description : undefined,
        status: typeof credit.status === "string" ? credit.status : undefined,
        resetType: typeof credit.reset_type === "string" ? credit.reset_type : undefined,
        supportedByPlan: credit.is_supported_by_plan !== false,
        grantedAt: typeof credit.granted_at === "string" ? credit.granted_at : undefined,
        expiresAt: typeof credit.expires_at === "string" ? credit.expires_at : undefined,
      })),
  }
}

function normalizeConsume(raw) {
  if (
    !raw || typeof raw !== "object" || Array.isArray(raw) ||
    typeof raw.code !== "string" || !raw.code ||
    num(raw.windows_reset) === undefined
  ) {
    const error = new Error("reset consume response schema changed")
    error.code = "schema"
    throw error
  }
  return { outcome: raw.code, windowsReset: num(raw.windows_reset) }
}


module.exports = { authPath, readAuth, tokenExpiry, num, normalizeWindow, normalizeUsage, usageFetch, backendRequest, normalizeResets, normalizeConsume, boundedResponseText, REQUEST_TIMEOUT_MS, MAX_RESPONSE_BYTES }
