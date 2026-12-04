/**
 * opencode-gpt-stats — ChatGPT limits in OpenCode Desktop.
 *
 * Reads the existing Codex login (~/.codex/auth.json, read-only), asks
 * chatgpt.com/backend-api/wham/usage from the Electron main process and shows
 * the result in one place: the composer pill or the titlebar (configurable).
 *
 * No polling: the snapshot refreshes on session.idle, when Codex rewrites
 * auth.json, when a window gains focus, and on demand.
 *
 * GUI part only: no server part, no network access from the window.
 */

const { Command, ComposerPill, Ipc, Plugin, SettingsPage, TitlebarItem } = require("@opencode/plugin/gui")
const { Schema } = require("effect")
const { createComponent, createSignal } = require("solid-js")

const API_BASE = "https://chatgpt.com/backend-api/wham"
const DEFAULT_CACHE_MS = 60_000
const FOCUS_MIN_AGE_MS = 30_000
const DEBOUNCE_MS = 1_500

const CODEX_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="currentColor" d="M32.8377 17.282C33.2127 16.25 33.3072 15.218 33.2127 14.1875C33.1197 13.1571 32.7447 12.1251 32.2752 11.1876C31.4322 9.78209 30.2127 8.6571 28.8072 8.0001C27.3072 7.34461 25.7127 7.15711 24.1197 7.53211C23.3698 6.78212 22.5253 6.12512 21.5878 5.65713C20.6503 5.18913 19.5253 5.00013 18.4948 5.00013C16.8851 4.99074 15.3125 5.48246 13.9948 6.40712C12.6824 7.34311 11.7449 8.6571 11.2754 10.1571C10.1504 10.4376 9.21289 10.9071 8.27539 11.4696C7.4324 12.1251 6.77541 12.9696 6.21291 13.8126C5.36992 15.2195 5.08792 16.8125 5.27542 18.407C5.46399 19.9968 6.11605 21.496 7.1504 22.718C6.79608 23.7086 6.66795 24.7659 6.77541 25.8124C6.86991 26.8444 7.2449 27.8749 7.7129 28.8124C8.55739 30.2194 9.77538 31.3444 11.1824 31.9999C12.6824 32.6569 14.2753 32.8444 15.8698 32.4694C16.6198 33.2194 17.4628 33.8749 18.4003 34.3444C19.3378 34.8139 20.4628 34.9999 21.4948 34.9999C23.1043 35.0097 24.6769 34.5185 25.9947 33.5944C27.3072 32.6569 28.2447 31.3444 28.7127 29.8444C29.7719 29.6432 30.7682 29.1934 31.6197 28.5319C32.4627 27.8749 33.2127 27.1249 33.6822 26.1874C34.5251 24.7819 34.8071 23.1875 34.6196 21.5945C34.4322 20 33.8697 18.5015 32.8377 17.282ZM21.5878 33.0304C20.0878 33.0304 18.9628 32.5609 17.9323 31.7179C17.9323 31.7179 18.0253 31.6234 18.1198 31.6234L24.1197 28.1554C24.2862 28.0803 24.4196 27.9469 24.4947 27.7804C24.5698 27.636 24.6021 27.4731 24.5877 27.3109V18.875L27.1197 20.375V27.3124C27.1455 28.0547 27.0215 28.7945 26.755 29.4878C26.4885 30.181 26.085 30.8134 25.5687 31.3473C25.0523 31.8811 24.4337 32.3054 23.7497 32.5949C23.0658 32.8843 22.3305 33.0314 21.5878 33.0304ZM9.49488 27.8749C8.83789 26.7499 8.55739 25.4374 8.83789 24.125C8.83789 24.125 8.93239 24.2195 9.02539 24.2195L15.0253 27.6874C15.1693 27.7638 15.3325 27.7966 15.4948 27.7819C15.6823 27.7819 15.8698 27.7819 15.9628 27.6874L23.2753 23.4695V26.3749L17.1823 29.9374C16.5506 30.3042 15.8527 30.5427 15.1287 30.6393C14.4046 30.7358 13.6686 30.6884 12.9629 30.4999C11.4629 30.1249 10.2449 29.1874 9.49488 27.8749ZM7.9004 14.8445C8.56239 13.7234 9.58826 12.8627 10.8074 12.4056V19.532C10.8074 19.718 10.8074 19.907 10.9004 20C10.9755 20.1665 11.1089 20.2998 11.2754 20.375L18.5878 24.5944L16.0573 26.0944L10.0574 22.625C9.41842 22.2639 8.85742 21.7797 8.40684 21.2004C7.95627 20.6211 7.62506 19.9582 7.4324 19.25C7.05741 17.8445 7.1504 16.157 7.9004 14.8445ZM28.6197 19.625L21.3073 15.407L23.8377 13.9071L29.8377 17.375C30.7752 17.9375 31.5252 18.6875 31.9947 19.625C32.4642 20.5625 32.7447 21.5945 32.6502 22.7195C32.5603 23.7755 32.1699 24.7837 31.5252 25.6249C30.8697 26.4694 30.0252 27.1249 28.9947 27.4999V20.375C28.9947 20.1875 28.9947 20 28.9002 19.907C28.9002 19.907 28.8072 19.718 28.6197 19.625ZM31.1502 15.875C31.1502 15.875 31.0572 15.782 30.9627 15.782L24.9627 12.3126C24.7752 12.2196 24.6822 12.2196 24.4947 12.2196C24.3072 12.2196 24.1197 12.2196 24.0252 12.3126L16.7128 16.532V13.6251L22.8073 10.0626C23.7448 9.50009 24.7752 9.31259 25.9002 9.31259C26.9322 9.31259 27.9627 9.68759 28.9002 10.3446C29.7447 11.0001 30.4947 11.8446 30.8697 12.7821C31.2447 13.7196 31.3377 14.8445 31.1502 15.875ZM15.4003 21.125L12.8699 19.625V12.5946C12.8699 11.5626 13.1503 10.4376 13.7128 9.59459C14.2753 8.6571 15.1198 8.0001 16.0573 7.53211C17.0127 7.05249 18.0956 6.88812 19.1503 7.06261C20.1823 7.15711 21.2128 7.62511 22.0573 8.2821C22.0573 8.2821 21.9628 8.3751 21.8698 8.3751L15.8698 11.8446C15.7033 11.9197 15.57 12.0531 15.4948 12.2196C15.4003 12.4071 15.4003 12.5001 15.4003 12.6876V21.125ZM16.7128 18.125L19.9948 16.25L23.2753 18.125V21.875L19.9948 23.75L16.7128 21.875V18.125Z"/></svg>'

const PLACEMENTS = ["composer", "titlebar", "both", "none"]

/**
 * The main <-> window bridge. The snapshot travels as JSON so the bridge needs
 * one schema. The id follows the plugin id the host assigns, so the folder can
 * have any name and still install cleanly on another machine.
 */
function usageToken(ctx) {
  return Ipc.define({
    id: `${ctx.id}.usage`,
    state: Schema.String,
    methods: {
      refresh: { output: Schema.String },
      resets: { input: Schema.Boolean, output: Schema.String },
      consume: { input: Schema.String, output: Schema.String },
    },
  })
}

/* ------------------------------------------------------------------ main */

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
  const rate = raw && raw.rate_limit && typeof raw.rate_limit === "object" ? raw.rate_limit : {}
  const primary = normalizeWindow("primary", rate.primary_window)
  const secondary = normalizeWindow("secondary", rate.secondary_window)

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
      signal: AbortSignal.timeout(20_000),
    })
  } catch (cause) {
    const error = new Error(cause && cause.message ? cause.message : "request failed")
    error.code = "network"
    throw error
  }

  if (!response.ok) {
    const expired = response.status === 401 && tokenExpiry(token) !== undefined && tokenExpiry(token) < Date.now()
    const error = new Error(`HTTP ${response.status}`)
    error.code = response.status === 401 ? (expired ? "expired" : "unauthorized") : "http"
    error.status = response.status
    throw error
  }

  try {
    return await response.json()
  } catch {
    const error = new Error("response is not JSON")
    error.code = "parse"
    throw error
  }
}

function normalizeResets(raw) {
  const credits = raw && Array.isArray(raw.credits) ? raw.credits : []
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

function parseEventStream(chunkPayload, onIdle) {
  for (const line of chunkPayload.split("\n")) {
    if (!line.startsWith("data:")) continue
    const data = line.slice(5).trim()
    if (!data) continue
    try {
      const event = JSON.parse(data)
      if (event && event.type === "session.idle") onIdle()
    } catch {
      // Keepalive or a partial line; the next chunk carries the rest.
    }
  }
}

async function readEventStream(body, signal, onIdle) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read()
      if (done) return
      buffer += decoder.decode(value, { stream: true })
      let index
      while ((index = buffer.indexOf("\n\n")) >= 0) {
        parseEventStream(buffer.slice(0, index), onIdle)
        buffer = buffer.slice(index + 2)
      }
    }
  } finally {
    try {
      await reader.cancel()
    } catch {
      // The stream already ended.
    }
  }
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    signal.addEventListener("abort", done, { once: true })
  })
}

/* ----------------------------------------------------------------- window */

function normalizePlacement(value) {
  return PLACEMENTS.indexOf(value) >= 0 ? value : "composer"
}

function placementFlags(value) {
  const placement = normalizePlacement(value)
  return {
    composer: placement === "composer" || placement === "both",
    titlebar: placement === "titlebar" || placement === "both",
  }
}

function placementFromFlags(composer, titlebar) {
  if (composer && titlebar) return "both"
  if (composer) return "composer"
  if (titlebar) return "titlebar"
  return "none"
}

function setPlacement(stores, value) {
  if (!stores) return
  const current = stores.value || {}
  stores.set({ ...current, placement: normalizePlacement(value) })
}

function compactBar(percent, width) {
  const size = width || 10
  const filled = Math.max(0, Math.min(size, Math.round((percent / 100) * size)))
  return "█".repeat(filled) + "░".repeat(size - filled)
}

function fmtDuration(ctx, seconds) {
  const total = Math.max(0, Math.round(seconds))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (days > 0) return ctx.t("time.daysHours", { d: days, h: hours })
  if (hours > 0) return ctx.t("time.hoursMinutes", { h: hours, m: minutes })
  return ctx.t("time.minutes", { m: minutes })
}

function fmtTime(ctx, at) {
  try {
    return new Intl.DateTimeFormat(ctx.locale.locale(), { hour: "2-digit", minute: "2-digit" }).format(new Date(at))
  } catch {
    return new Date(at).toISOString().slice(11, 16)
  }
}

function windowName(ctx, window) {
  const seconds = window.windowSeconds
  if (seconds === undefined) return ctx.t("window.custom", { hours: "?" })
  if (seconds <= 6 * 3600) return ctx.t("window.hours5")
  if (seconds <= 2 * 86400) return ctx.t("window.daily")
  if (seconds <= 8 * 86400) return ctx.t("window.weekly")
  if (seconds <= 32 * 86400) return ctx.t("window.monthly")
  return ctx.t("window.custom", { hours: Math.round(seconds / 3600) })
}

function windowResetSeconds(window) {
  if (typeof window.resetAt === "number") return Math.max(0, window.resetAt - Date.now() / 1000)
  if (typeof window.resetAfterSeconds === "number") return window.resetAfterSeconds
  return undefined
}

function toneFor(remaining, limitReached) {
  if (limitReached || remaining <= 10) return "danger"
  if (remaining <= 30) return "warning"
  return "success"
}

function errorText(ctx, snapshot) {
  const code = (snapshot && snapshot.error && snapshot.error.code) || "unknown"
  const key = `err.${code}`
  const text = ctx.t(key, { status: (snapshot && snapshot.error && snapshot.error.status) || "", message: (snapshot && snapshot.error && snapshot.error.message) || "" })
  if (text !== key) return text
  return (snapshot && snapshot.error && snapshot.error.message) || ctx.t("err.unknown")
}

function isPending(snapshot) {
  return !snapshot || snapshot.pending === true
}

function primaryWindow(snapshot) {
  if (!snapshot || snapshot.ok !== true) return undefined
  return snapshot.data.windows.find((window) => window.kind === "primary") || snapshot.data.windows[0]
}

function describe(ctx, snapshot) {
  const primary = primaryWindow(snapshot)
  if (!primary) return { remaining: undefined, resetSeconds: undefined }
  const remaining = Math.max(0, Math.min(100, 100 - primary.usedPercent))
  return { remaining, resetSeconds: windowResetSeconds(primary) }
}

function placementLabel(ctx, placement) {
  return ctx.t(`place.${normalizePlacement(placement)}`)
}

function pillLabel(ctx, snapshot) {
  if (isPending(snapshot)) return ctx.t("pill.loading")
  if (snapshot.ok !== true) return ctx.t("pill.error")

  const { remaining, resetSeconds } = describe(ctx, snapshot)
  if (snapshot.data.limitReached) return ctx.t("pill.limit")
  if (remaining === undefined) return ctx.t("pill.error")

  if (resetSeconds === undefined) return ctx.t("pill.labelNoReset", { left: Math.round(remaining) })
  return ctx.t("pill.label", { left: Math.round(remaining), time: fmtDuration(ctx, resetSeconds) })
}

function pillTitle(ctx, snapshot) {
  if (isPending(snapshot)) return ctx.t("pill.loading")
  if (snapshot.ok !== true) return errorText(ctx, snapshot)

  const { remaining, resetSeconds } = describe(ctx, snapshot)
  if (remaining === undefined) return ctx.t("pill.error")
  if (resetSeconds === undefined) return ctx.t("pill.titleNoReset", { left: Math.round(remaining) })
  return ctx.t("pill.title", { left: Math.round(remaining), time: fmtDuration(ctx, resetSeconds) })
}

function titlebarLabel(ctx, snapshot) {
  if (isPending(snapshot)) return ctx.t("pill.loading")
  if (snapshot.ok !== true) return ctx.t("pill.error")

  const { remaining, resetSeconds } = describe(ctx, snapshot)
  if (snapshot.data.limitReached) return ctx.t("pill.limitShort")
  if (remaining === undefined) return ctx.t("pill.error")
  if (resetSeconds === undefined) return ctx.t("pill.labelNoResetShort", { left: Math.round(remaining) })
  return ctx.t("pill.labelShort", { left: Math.round(remaining), time: fmtDuration(ctx, resetSeconds) })
}

function windowRows(ctx, snapshot) {
  return snapshot.data.windows.map((window) => {
    const remaining = Math.max(0, Math.min(100, 100 - window.usedPercent))
    const reset = windowResetSeconds(window)
    return {
      id: `window.${window.kind}`,
      label: `${windowName(ctx, window)}  ${compactBar(remaining)}`,
      detail:
        reset === undefined
          ? ctx.t("row.windowDetailNoReset", { left: Math.round(remaining) })
          : ctx.t("row.windowDetail", { left: Math.round(remaining), time: fmtDuration(ctx, reset) }),
    }
  })
}

function detailRows(ctx, snapshot, actions) {
  const rows = []

  if (isPending(snapshot)) {
    rows.push({ id: "loading", label: ctx.t("pill.loading") })
    return rows
  }

  if (snapshot.ok !== true) {
    rows.push({ id: "error", label: errorText(ctx, snapshot), tone: "danger" })
    rows.push({ id: "refresh", label: ctx.t("row.refresh"), icon: "refresh", run: actions.refresh })
    return rows
  }

  rows.push(...windowRows(ctx, snapshot))

  if (snapshot.data.limitReached) rows.push({ id: "limit", label: ctx.t("row.limit"), tone: "danger" })

  const credits = snapshot.data.credits
  if (credits && credits.hasCredits) {
    rows.push({
      id: "credits",
      label: ctx.t("row.credits"),
      detail: credits.unlimited ? ctx.t("row.creditsUnlimited") : credits.balance || "0",
    })
  }

  if (snapshot.data.resetCredits && snapshot.data.resetCredits.available > 0) {
    rows.push({
      id: "resets",
      label: ctx.t("row.resets"),
      detail: ctx.t("row.resetsDetail", { count: snapshot.data.resetCredits.available }),
      icon: "refresh",
      run: actions.details,
    })
  }

  if (snapshot.data.planType) rows.push({ id: "plan", label: ctx.t("row.plan"), detail: snapshot.data.planType })

  rows.push({
    id: "details",
    label: ctx.t("row.details"),
    icon: "status",
    run: actions.details,
  })
  rows.push({
    id: "settings",
    label: ctx.t("row.settings"),
    icon: "settings-gear",
    run: actions.settings,
  })
  rows.push({ id: "refresh", label: ctx.t("row.refresh"), icon: "refresh", run: actions.refresh })
  return rows
}

function fmtDate(ctx, value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(ctx.locale.locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date)
}

function resetsMarkdown(ctx, snapshot, resets) {
  const usageCount = snapshot && snapshot.ok === true && snapshot.data.resetCredits ? snapshot.data.resetCredits.available : undefined

  if (!resets || resets.pending === true) {
    if (usageCount === undefined) return ""
    return [`**${ctx.t("row.resets")}** · ${ctx.t("dialog.resetsAvailable", { count: usageCount })}`, ctx.t("dialog.resetsLoading")].join("\n\n")
  }

  if (resets.ok !== true) {
    const title =
      usageCount === undefined ? `**${ctx.t("row.resets")}**` : `**${ctx.t("row.resets")}** · ${ctx.t("dialog.resetsAvailable", { count: usageCount })}`
    return [title, ctx.t("dialog.resetsUnavailable")].join("\n\n")
  }

  const count = resets.data.availableCount === undefined ? 0 : resets.data.availableCount
  const lines = [`**${ctx.t("row.resets")}** · ${ctx.t("dialog.resetsAvailable", { count })}`]
  const list = resets.data && Array.isArray(resets.data.credits) ? resets.data.credits : []
  const available = list.filter((credit) => credit.status === "available")
  if (!available.length) {
    lines.push(ctx.t("dialog.resetsNone"))
    return lines.join("\n\n")
  }

  const items = available.map((credit) => {
    const until = credit.expiresAt ? ` — ${ctx.t("dialog.resetsUntil", { date: fmtDate(ctx, credit.expiresAt) })}` : ""
    return `- ${credit.title || ctx.t("dialog.resetUntitled")}${until}`
  })
  return [lines[0], items.join("\n")].join("\n\n")
}

function detailsMarkdown(ctx, snapshot, resets) {
  if (isPending(snapshot)) return ctx.t("dialog.loading")
  if (snapshot.ok !== true) return `**${ctx.t("dialog.error")}**\n\n${errorText(ctx, snapshot)}`

  const blocks = []
  for (const window of snapshot.data.windows) {
    const remaining = Math.max(0, Math.min(100, 100 - window.usedPercent))
    const reset = windowResetSeconds(window)
    const lines = [
      `**${windowName(ctx, window)}** · \`${compactBar(remaining)}\``,
      reset === undefined
        ? ctx.t("row.windowDetailNoReset", { left: Math.round(remaining) })
        : ctx.t("row.windowDetail", { left: Math.round(remaining), time: fmtDuration(ctx, reset) }),
    ]
    if (reset !== undefined) {
      lines.push(ctx.t("dialog.resetAt", { date: fmtDate(ctx, new Date(Date.now() + reset * 1000)) }))
    }
    blocks.push(lines.join("  \n"))
  }

  if (snapshot.data.limitReached) blocks.push(`**${ctx.t("row.limit")}**`)

  const extras = []
  const credits = snapshot.data.credits
  if (credits && credits.hasCredits) {
    extras.push(`${ctx.t("row.credits")}: **${credits.unlimited ? ctx.t("row.creditsUnlimited") : credits.balance || "0"}**`)
  }
  if (snapshot.data.planType) extras.push(`${ctx.t("row.plan")}: **${snapshot.data.planType}**`)
  if (extras.length) blocks.push(extras.join("  \n"))

  const resetBlock = resetsMarkdown(ctx, snapshot, resets)
  if (resetBlock) blocks.push(resetBlock)

  blocks.push(`*${ctx.t("dialog.updated", { time: fmtTime(ctx, snapshot.at) })}*`)
  return blocks.join("\n\n")
}

function resetLabel(ctx, credit) {
  const title = credit.title || ctx.t("dialog.resetUntitled")
  return credit.expiresAt ? ctx.t("dialog.resetOption", { title, date: fmtDate(ctx, credit.expiresAt) }) : title
}

function resetResultToast(ctx, result) {
  if (result && result.ok === true && result.outcome === "reset") {
    return {
      title: ctx.t("reset.title"),
      description: ctx.t("reset.done", { count: result.windowsReset === undefined ? 0 : result.windowsReset }),
      variant: "success",
      duration: 8000,
    }
  }
  if (result && result.ok === true) {
    const key = `reset.outcome.${result.outcome}`
    const text = ctx.t(key)
    return {
      title: ctx.t("reset.title"),
      description: text === key ? ctx.t("reset.outcome.unknown") : text,
      variant: "default",
      duration: 8000,
    }
  }
  return {
    title: ctx.t("reset.failed"),
    description: errorText(ctx, { error: (result && result.error) || { code: "unknown" } }),
    variant: "error",
    duration: 9000,
  }
}

const i18n = {
  en: {
    "pill.loading": "ChatGPT: loading…",
    "pill.error": "ChatGPT: no data",
    "pill.limit": "ChatGPT: limit reached",
    "pill.label": "ChatGPT · {{left}}% · {{time}}",
    "pill.labelNoReset": "ChatGPT · {{left}}%",
    "pill.labelShort": "{{left}}% · {{time}}",
    "pill.labelNoResetShort": "{{left}}%",
    "pill.limitShort": "limit reached",
    "pill.title": "ChatGPT limits: {{left}}% left, resets in {{time}}",
    "pill.titleNoReset": "ChatGPT limits: {{left}}% left",
    "window.hours5": "5-hour window",
    "window.daily": "Daily window",
    "window.weekly": "Weekly window",
    "window.monthly": "Monthly window",
    "window.custom": "{{hours}}h window",
    "row.windowDetail": "{{left}}% left · {{time}}",
    "row.windowDetailNoReset": "{{left}}% left",
    "row.limit": "Limit reached",
    "row.credits": "Credits",
    "row.creditsUnlimited": "unlimited",
    "row.resets": "Limit resets",
    "row.resetsDetail": "{{count}} available",
    "row.plan": "Plan",
    "row.refresh": "Refresh",
    "row.details": "Limits and resets",
    "row.settings": "Settings",
    "place.composer": "above the input",
    "place.titlebar": "in the titlebar",
    "place.both": "in both places",
    "place.none": "nowhere",
    "dialog.title": "ChatGPT limits",
    "dialog.loading": "Reading the Codex usage…",
    "dialog.error": "Could not read the limits",
    "dialog.resetAt": "Reset at {{date}}",
    "dialog.updated": "Updated at {{time}}",
    "dialog.placement": "Where to show the limits",
    "dialog.close": "Close",
    "dialog.resetsAvailable": "{{count}} available",
    "dialog.resetsLoading": "Reading the available resets…",
    "dialog.resetsUnavailable": "Could not load the resets. Press Refresh.",
    "dialog.resetsNone": "No resets available",
    "dialog.resetsUntil": "until {{date}}",
    "dialog.resetUntitled": "Rate limit reset",
    "dialog.resetOption": "{{title}} · until {{date}}",
    "dialog.resetPick": "Reset to use",
    "dialog.resetAny": "Next available reset ({{count}})",
    "dialog.resetUse": "Use reset",
    "dialog.resetConfirmTitle": "Use a rate limit reset?",
    "dialog.resetConfirm": "“{{title}}” resets the current limit window. This cannot be undone.",
    "reset.title": "Rate limit reset",
    "reset.done": "The limit window was reset ({{count}})",
    "reset.failed": "Could not use the reset",
    "reset.outcome.nothing_to_reset": "Nothing to reset — the limit is not reached",
    "reset.outcome.no_credit": "No resets are available",
    "reset.outcome.already_redeemed": "This reset was already used",
    "reset.outcome.unknown": "The reset returned an unknown result",
    "command.description": "Show the remaining ChatGPT limits",
    "command.settings.title": "ChatGPT stats settings",
    "command.settings.description": "Choose where the limits are shown",
    "settings.page.title": "ChatGPT stats",
    "settings.page.description": "Where the remaining limits are shown.",
    "settings.section.display": "Display",
    "settings.composer.title": "Above the input",
    "settings.composer.description": "Show the quota pill above the composer.",
    "settings.titlebar.title": "In the titlebar",
    "settings.titlebar.description": "Show a compact quota item in the titlebar.",
    "settings.bothOff": "With both off the limits are hidden; /quota still opens them.",
    "err.no_auth": "Codex login not found (~/.codex/auth.json)",
    "err.expired": "Codex token expired — open Codex to refresh it",
    "err.unauthorized": "ChatGPT rejected the Codex token",
    "err.http": "ChatGPT returned HTTP {{status}}",
    "err.network": "Cannot reach chatgpt.com: {{message}}",
    "err.parse": "Unreadable usage response",
    "err.bridge": "Desktop bridge unavailable: {{message}}",
    "err.unknown": "Unknown error",
    "time.daysHours": "{{d}}d {{h}}h",
    "time.hoursMinutes": "{{h}}h {{m}}m",
    "time.minutes": "{{m}}m",
  },
  ru: {
    "pill.loading": "ChatGPT: загрузка…",
    "pill.error": "ChatGPT: нет данных",
    "pill.limit": "ChatGPT: лимит исчерпан",
    "pill.label": "ChatGPT · {{left}}% · {{time}}",
    "pill.labelNoReset": "ChatGPT · {{left}}%",
    "pill.labelShort": "{{left}}% · {{time}}",
    "pill.labelNoResetShort": "{{left}}%",
    "pill.limitShort": "лимит",
    "pill.title": "Лимиты ChatGPT: осталось {{left}}%, сброс через {{time}}",
    "pill.titleNoReset": "Лимиты ChatGPT: осталось {{left}}%",
    "window.hours5": "5-часовое окно",
    "window.daily": "Суточное окно",
    "window.weekly": "Недельное окно",
    "window.monthly": "Месячное окно",
    "window.custom": "Окно {{hours}} ч",
    "row.windowDetail": "{{left}}% осталось · {{time}}",
    "row.windowDetailNoReset": "{{left}}% осталось",
    "row.limit": "Лимит исчерпан",
    "row.credits": "Кредиты",
    "row.creditsUnlimited": "без лимита",
    "row.resets": "Сбросы лимита",
    "row.resetsDetail": "{{count}} доступно",
    "row.plan": "План",
    "row.refresh": "Обновить",
    "row.details": "Лимиты и сбросы",
    "row.settings": "Настройки",
    "place.composer": "над вводом",
    "place.titlebar": "в заголовке",
    "place.both": "в двух местах",
    "place.none": "нигде",
    "dialog.title": "Лимиты ChatGPT",
    "dialog.loading": "Читаю расход Codex…",
    "dialog.error": "Не удалось прочитать лимиты",
    "dialog.resetAt": "Сброс: {{date}}",
    "dialog.updated": "Обновлено в {{time}}",
    "dialog.placement": "Где показывать лимиты",
    "dialog.close": "Закрыть",
    "dialog.resetsAvailable": "{{count}} доступно",
    "dialog.resetsLoading": "Читаю доступные сбросы…",
    "dialog.resetsUnavailable": "Не удалось загрузить сбросы. Нажмите «Обновить».",
    "dialog.resetsNone": "Нет доступных сбросов",
    "dialog.resetsUntil": "до {{date}}",
    "dialog.resetUntitled": "Сброс лимита",
    "dialog.resetOption": "{{title}} · до {{date}}",
    "dialog.resetPick": "Какой сброс использовать",
    "dialog.resetAny": "Ближайший доступный сброс ({{count}})",
    "dialog.resetUse": "Использовать сброс",
    "dialog.resetConfirmTitle": "Использовать сброс лимита?",
    "dialog.resetConfirm": "«{{title}}» сбросит текущее окно лимита. Отменить это нельзя.",
    "reset.title": "Сброс лимита",
    "reset.done": "Окно лимита сброшено ({{count}})",
    "reset.failed": "Не удалось использовать сброс",
    "reset.outcome.nothing_to_reset": "Сбрасывать нечего — лимит не исчерпан",
    "reset.outcome.no_credit": "Нет доступных сбросов",
    "reset.outcome.already_redeemed": "Этот сброс уже использован",
    "reset.outcome.unknown": "Сброс вернул неизвестный результат",
    "command.description": "Показать остатки лимитов ChatGPT",
    "command.settings.title": "Настройки статистики ChatGPT",
    "command.settings.description": "Выбрать, где показывать лимиты",
    "settings.page.title": "ChatGPT лимиты",
    "settings.page.description": "Где показывать остатки лимитов.",
    "settings.section.display": "Отображение",
    "settings.composer.title": "Над полем ввода",
    "settings.composer.description": "Показывать пилюлю с лимитами над вводом.",
    "settings.titlebar.title": "В заголовке",
    "settings.titlebar.description": "Показывать компактный элемент с лимитами в titlebar.",
    "settings.bothOff": "Если выключить оба, лимиты скрыты; /quota всё равно открывает их.",
    "err.no_auth": "Не найден вход Codex (~/.codex/auth.json)",
    "err.expired": "Токен Codex истёк — откройте Codex, чтобы обновить",
    "err.unauthorized": "ChatGPT отклонил токен Codex",
    "err.http": "ChatGPT вернул HTTP {{status}}",
    "err.network": "Нет связи с chatgpt.com: {{message}}",
    "err.parse": "Не удалось прочитать ответ о лимитах",
    "err.bridge": "Мост Desktop недоступен: {{message}}",
    "err.unknown": "Неизвестная ошибка",
    "time.daysHours": "{{d}}д {{h}}ч",
    "time.hoursMinutes": "{{h}}ч {{m}}м",
    "time.minutes": "{{m}}м",
  },
}

function renderStatsSettings(ctx, stores) {
  const placement = () => normalizePlacement(stores && stores.value && stores.value.placement)
  const row = (id, title, description, getChecked, onChange) =>
    createComponent(ctx.ui.SettingsRow, {
      id,
      title,
      description,
      children: createComponent(ctx.ui.Switch, {
        label: title,
        hideLabel: true,
        get checked() {
          return getChecked()
        },
        onChange,
      }),
    })
  const setFlags = (composer, titlebar) => setPlacement(stores, placementFromFlags(composer, titlebar))

  return createComponent(ctx.ui.SettingsLayout, {
    title: ctx.t("settings.page.title"),
    description: ctx.t("settings.page.description"),
    children: [
      createComponent(ctx.ui.SettingsSection, {
        title: ctx.t("settings.section.display"),
        children: [
          row(
            "composer",
            ctx.t("settings.composer.title"),
            ctx.t("settings.composer.description"),
            () => placementFlags(placement()).composer,
            (checked) => setFlags(checked, placementFlags(placement()).titlebar),
          ),
          row(
            "titlebar",
            ctx.t("settings.titlebar.title"),
            ctx.t("settings.titlebar.description"),
            () => placementFlags(placement()).titlebar,
            (checked) => setFlags(placementFlags(placement()).composer, checked),
          ),
        ],
      }),
    ],
  })
}

module.exports = Plugin.define({
  i18n,
  icons: { codex: CODEX_ICON },
  stores: {
    prefs: {
      scope: "global",
      schema: Schema.Struct({ placement: Schema.String }),
      initial: { placement: "composer" },
    },
  },
  main(ctx) {
    const options = ctx.options || {}
    const cacheMs = Number.isFinite(Number(options.cacheSeconds)) ? Math.max(0, Number(options.cacheSeconds) * 1000) : DEFAULT_CACHE_MS

    let cache
    let inflight
    let debounce
    let disposed = false
    let snapshot = JSON.stringify({ pending: true, at: Date.now() })
    let provider

    const publish = (payload) => {
      snapshot = payload
      if (provider) provider.changed()
    }

    const load = async (force) => {
      if (disposed) return snapshot

      if (inflight) {
        await inflight
        if (disposed) return snapshot
        if (!force) return snapshot
      }

      if (!force && cache && Date.now() - cache.at < cacheMs) return snapshot

      const task = (async () => {
        let payload
        const hadCache = cache !== undefined
        try {
          const auth = readAuth()
          const raw = await backendRequest(auth.token, auth.accountId, "/usage")
          payload = { ok: true, at: Date.now(), data: normalizeUsage(raw) }
          if (force || !hadCache) {
            ctx.log.write("info", "opencode-gpt-stats refreshed", {
              plan: payload.data.planType,
              limitReached: payload.data.limitReached,
              windows: payload.data.windows.map((window) => ({ kind: window.kind, used: window.usedPercent })),
            })
          }
        } catch (cause) {
          payload = {
            ok: false,
            at: Date.now(),
            error: {
              code: (cause && cause.code) || "unknown",
              status: cause && cause.status,
              message: cause && cause.message ? String(cause.message) : undefined,
            },
          }
          ctx.log.write("warn", "opencode-gpt-stats request failed", { code: payload.error.code, status: payload.error.status, message: payload.error.message })
        }

        if (disposed) return
        cache = { at: Date.now(), payload: JSON.stringify(payload) }
        publish(cache.payload)
      })()

      inflight = task
      try {
        await task
      } finally {
        if (inflight === task) inflight = undefined
      }
      return snapshot
    }

    let resetsCache
    let resetsInflight
    const pendingResets = JSON.stringify({ pending: true, at: Date.now() })
    let lastResetsPayload = pendingResets

    const loadResets = async (force) => {
      if (disposed) return resetsCache ? resetsCache.payload : lastResetsPayload

      if (resetsInflight) {
        await resetsInflight
        if (disposed || !force) return resetsCache ? resetsCache.payload : lastResetsPayload
      }

      if (!force && resetsCache && Date.now() - resetsCache.at < cacheMs) return resetsCache.payload

      const task = (async () => {
        let payload
        try {
          const auth = readAuth()
          const raw = await backendRequest(auth.token, auth.accountId, "/rate-limit-reset-credits")
          payload = { ok: true, at: Date.now(), data: normalizeResets(raw) }
        } catch (cause) {
          payload = {
            ok: false,
            at: Date.now(),
            error: {
              code: (cause && cause.code) || "unknown",
              status: cause && cause.status,
              message: cause && cause.message ? String(cause.message) : undefined,
            },
          }
          ctx.log.write("warn", "opencode-gpt-stats reset credits failed", { code: payload.error.code, status: payload.error.status, message: payload.error.message })
        }

        if (disposed) return
        lastResetsPayload = JSON.stringify(payload)
        // Do not cache failures: the next open or Refresh should try again.
        resetsCache = payload.ok === true ? { at: Date.now(), payload: lastResetsPayload } : undefined
      })()

      resetsInflight = task
      try {
        await task
      } finally {
        if (resetsInflight === task) resetsInflight = undefined
      }
      return lastResetsPayload
    }

    const consumeReset = async (input) => {
      let parsed = {}
      try {
        parsed = input ? JSON.parse(input) : {}
      } catch {
        parsed = {}
      }
      const creditId = parsed && typeof parsed.creditId === "string" && parsed.creditId ? parsed.creditId : undefined

      try {
        const auth = readAuth()
        const body = { redeem_request_id: require("node:crypto").randomUUID() }
        if (creditId) body.credit_id = creditId
        const raw = await backendRequest(auth.token, auth.accountId, "/rate-limit-reset-credits/consume", { method: "POST", body })
        const result = {
          ok: true,
          outcome: typeof raw.code === "string" ? raw.code : "unknown",
          windowsReset: num(raw.windows_reset),
        }
        ctx.log.write("info", "opencode-gpt-stats reset used", { outcome: result.outcome, windows: result.windowsReset })
        resetsCache = undefined
        void load(true)
        void loadResets(true)
        return JSON.stringify(result)
      } catch (cause) {
        const error = {
          code: (cause && cause.code) || "unknown",
          status: cause && cause.status,
          message: cause && cause.message ? String(cause.message) : undefined,
        }
        ctx.log.write("warn", "opencode-gpt-stats reset failed", { code: error.code, status: error.status, message: error.message })
        return JSON.stringify({ ok: false, error })
      }
    }

    const trigger = () => {
      if (disposed || debounce) return
      debounce = setTimeout(() => {
        debounce = undefined
        void load(false)
      }, DEBOUNCE_MS)
      if (debounce && typeof debounce.unref === "function") debounce.unref()
    }

    provider = ctx.provide(usageToken(ctx), {
      state: () => snapshot,
      refresh: () => load(true),
      resets: (force) => loadResets(force === true),
      consume: (input) => consumeReset(input),
    })

    // One refresh when the app starts the plugin.
    void load(true)

    // Codex rewrites auth.json when it refreshes the token; pick the new one up.
    const fs = require("node:fs")
    const path = require("node:path")
    let watcher
    try {
      watcher = fs.watch(path.dirname(authPath()), { persistent: false }, (_event, filename) => {
        if (!filename || String(filename).endsWith("auth.json")) trigger()
      })
      watcher.on("error", () => {})
    } catch {
      watcher = undefined
    }

    // Returning to the app is a good moment to notice usage spent elsewhere.
    const detach = []
    const attach = (window) => {
      const onFocus = () => {
        if (cache && Date.now() - cache.at < FOCUS_MIN_AGE_MS) return
        trigger()
      }
      window.on("focus", onFocus)
      detach.push(() => window.removeListener("focus", onFocus))
    }
    for (const window of ctx.windows.list()) attach(window)
    const offOpen = ctx.windows.on("open", attach)

    // A finished turn in any session can move the quota.
    const events = new AbortController()
    void (async () => {
      const backoff = [2000, 5000, 10_000, 30_000]
      let attempt = 0
      let listening = false
      while (!events.signal.aborted) {
        const endpoint = ctx.serverEndpoints.get("sidecar")
        if (!endpoint) {
          await sleep(5000, events.signal)
          continue
        }
        try {
          const url = new URL("/api/event", endpoint.url)
          url.searchParams.set("types", "session.idle")
          const response = await usageFetch()(url.toString(), {
            headers: { ...endpoint.headers, Accept: "text/event-stream" },
            signal: events.signal,
          })
          if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)
          attempt = 0
          if (!listening) {
            listening = true
            ctx.log.write("info", "opencode-gpt-stats listening for session.idle")
          }
          await readEventStream(response.body, events.signal, trigger)
        } catch (cause) {
          if (events.signal.aborted) return
          ctx.log.write("warn", "opencode-gpt-stats event stream stopped", { error: cause && cause.message ? String(cause.message) : String(cause) })
        }
        if (!events.signal.aborted) await sleep(backoff[Math.min(attempt++, backoff.length - 1)], events.signal)
      }
    })()

    ctx.onCleanup(() => {
      disposed = true
      if (debounce) clearTimeout(debounce)
      events.abort()
      offOpen()
      for (const off of detach) off()
      if (watcher) {
        try {
          watcher.close()
        } catch {
          // Already closed.
        }
      }
    })
  },
  setup(ctx) {
    const usage = ctx.main(usageToken(ctx))
    const stores = ctx.stores.prefs
    const placement = () => normalizePlacement(stores && stores.value && stores.value.placement)

    let lastRaw
    let lastSnapshot
    const snapshot = () => {
      const raw = usage.state()
      if (raw === lastRaw) return lastSnapshot
      lastRaw = raw
      lastSnapshot = raw ? JSON.parse(raw) : undefined
      return lastSnapshot
    }

    const refresh = async () => {
      try {
        const raw = await usage.refresh()
        if (raw) {
          lastRaw = raw
          lastSnapshot = JSON.parse(raw)
        }
      } catch {
        // The main process pushes a failed snapshot on its own.
      }
    }

    const [resetState, setResetState] = createSignal(undefined)
    const [selectedReset, setSelectedReset] = createSignal("")

    const ANY_RESET = "__any__"

    const loadResets = async (force) => {
      const read = async () => {
        const raw = await usage.resets(force === true)
        return raw ? JSON.parse(raw) : undefined
      }
      try {
        setResetState(await read())
      } catch (cause) {
        // The main instance restarts when the plugin reloads; one retry covers
        // the moment when its Ipc is not available yet.
        try {
          await new Promise((resolve) => setTimeout(resolve, 400))
          setResetState(await read())
        } catch (again) {
          setResetState({
            ok: false,
            at: Date.now(),
            error: { code: "bridge", message: again && again.message ? String(again.message) : String(again) },
          })
        }
      }
    }

    const resetChoices = () => {
      const payload = resetState()
      if (payload && payload.ok === true) {
        const list = payload.data && Array.isArray(payload.data.credits) ? payload.data.credits : []
        return list
          .filter((credit) => credit.id && credit.status === "available" && credit.supportedByPlan !== false)
          .map((credit) => ({ value: credit.id, label: resetLabel(ctx, credit) }))
      }
      const current = snapshot()
      const count = current && current.ok === true && current.data.resetCredits ? current.data.resetCredits.available : 0
      return count > 0 ? [{ value: ANY_RESET, label: ctx.t("dialog.resetAny", { count }) }] : []
    }

    const currentResetChoice = () => {
      const choices = resetChoices()
      const picked = selectedReset()
      return choices.find((choice) => choice.value === picked) || choices[0]
    }

    const openDetails = () => {
      void loadResets(false)
      ctx.dialogs.open((dialog) => {
        const [refreshing, setRefreshing] = createSignal(false)
        const [consuming, setConsuming] = createSignal(false)

        const showResetResult = (raw) => {
          let result
          try {
            result = raw ? JSON.parse(raw) : { ok: false, error: { code: "unknown" } }
          } catch {
            result = { ok: false, error: { code: "parse" } }
          }
          void ctx.toast.show(resetResultToast(ctx, result))
        }

        const runRefresh = () => {
          if (refreshing()) return
          setRefreshing(true)
          void Promise.all([refresh(), loadResets(true)]).finally(() => setRefreshing(false))
        }

        const useReset = async () => {
          const choice = currentResetChoice()
          if (!choice || consuming()) return

          const confirmed = await ctx.dialogs.confirm({
            title: ctx.t("dialog.resetConfirmTitle"),
            description: ctx.t("dialog.resetConfirm", { title: choice.label }),
            confirm: ctx.t("dialog.resetUse"),
            cancel: ctx.t("dialog.close"),
            danger: true,
          })
          if (!confirmed) return

          setConsuming(true)
          try {
            const raw = await usage.consume(JSON.stringify({ creditId: choice.value === ANY_RESET ? undefined : choice.value }))
            showResetResult(raw)
          } catch (cause) {
            showResetResult(JSON.stringify({ ok: false, error: { code: "bridge", message: cause && cause.message ? String(cause.message) : String(cause) } }))
          } finally {
            setConsuming(false)
            setSelectedReset("")
            void Promise.all([refresh(), loadResets(true)])
          }
        }

        return createComponent(ctx.ui.Dialog, {
          title: ctx.t("dialog.title"),
          size: "fit",
          get description() {
            return pillTitle(ctx, snapshot())
          },
          children: [
            createComponent(ctx.ui.Markdown, {
              get text() {
                return detailsMarkdown(ctx, snapshot(), resetState())
              },
            }),
            createComponent(ctx.ui.Select, {
              label: ctx.t("dialog.resetPick"),
              get options() {
                return resetChoices()
              },
              get value() {
                const choice = currentResetChoice()
                return choice ? choice.value : ""
              },
              onChange: (value) => setSelectedReset(value),
              get disabled() {
                return resetChoices().length === 0 || consuming()
              },
              class: "mt-3 max-w-[320px]",
            }),
            createComponent(ctx.ui.Button, {
              variant: "danger",
              icon: "refresh",
              get disabled() {
                return resetChoices().length === 0
              },
              get busy() {
                return consuming()
              },
              onClick: useReset,
              class: "mt-1",
              children: ctx.t("dialog.resetUse"),
            }),
          ],
          footer: [
            createComponent(ctx.ui.Button, {
              variant: "neutral",
              icon: "refresh",
              get busy() {
                return refreshing()
              },
              onClick: runRefresh,
              children: ctx.t("row.refresh"),
            }),
            createComponent(ctx.ui.Button, {
              variant: "contrast",
              autofocus: true,
              onClick: () => dialog.close(),
              children: ctx.t("dialog.close"),
            }),
          ],
        })
      })
    }

    ctx.add(SettingsPage, () => ({
      id: "opencode-gpt-stats",
      title: ctx.t("settings.page.title"),
      icon: "status",
      entries: [
        { id: "composer", title: ctx.t("settings.composer.title"), description: ctx.t("settings.composer.description") },
        { id: "titlebar", title: ctx.t("settings.titlebar.title"), description: ctx.t("settings.titlebar.description") },
      ],
      render: () => renderStatsSettings(ctx, stores),
    }))

    ctx.add(ComposerPill, () => ({
      id: "limits",
      order: 10,
      show: () => {
        if (placement() === "titlebar" || placement() === "none") return undefined
        const current = snapshot()
        const { remaining } = describe(ctx, current)
        const tone = isPending(current) ? undefined : current.ok === true ? toneFor(remaining === undefined ? 0 : remaining, current.data.limitReached) : "danger"
        return {
          label: pillLabel(ctx, current),
          title: pillTitle(ctx, current),
          icon: ctx.icons.codex,
          tone,
          rows: detailRows(ctx, current, { refresh, details: openDetails, settings: () => ctx.layout.settings("opencode-gpt-stats") }),
        }
      },
    }))

    ctx.add(TitlebarItem, () => {
      if (placement() === "composer" || placement() === "none") return undefined
      const current = snapshot()
      return {
        id: "limits",
        label: titlebarLabel(ctx, current),
        title: pillTitle(ctx, current),
        icon: ctx.icons.codex,
        run: openDetails,
      }
    })

    ctx.add(Command, () => ({
      id: "quota-settings",
      title: ctx.t("command.settings.title"),
      description: ctx.t("command.settings.description"),
      keywords: "chatgpt quota settings настройки отображение",
      slash: { name: "quota-settings" },
      run: () => ctx.layout.settings("opencode-gpt-stats"),
    }))

    ctx.add(Command, () => ({
      id: "quota",
      title: ctx.t("dialog.title"),
      description: ctx.t("command.description"),
      keywords: "chatgpt quota limits лимиты остатки codex",
      slash: { name: "quota" },
      featured: false,
      run: async () => {
        openDetails()
        await refresh()
      },
    }))
  },
})

module.exports.default = module.exports
module.exports.__esModule = true
