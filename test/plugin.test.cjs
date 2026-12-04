const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const http = require("node:http")
const Module = require("node:module")

const PLUGIN = path.join(__dirname, "..", "gui-experimental.cjs")

/* --- a temp Codex home with a valid-looking token ------------------------ */
const home = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-gpt-stats-test-"))
process.env.CODEX_HOME = home
const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")
const token = `header.${payload}.signature`
function writeAuth() {
  fs.writeFileSync(path.join(home, "auth.json"), JSON.stringify({ tokens: { access_token: token, account_id: "acc_test" } }))
}
writeAuth()

/* --- usage fetch stub ---------------------------------------------------- */
const usage = {
  plan_type: "prolite",
  rate_limit: {
    primary_window: { used_percent: 15, limit_window_seconds: 604800, reset_after_seconds: 514396, reset_at: Math.floor(Date.now() / 1000) + 514396 },
    limit_reached: false,
  },
  credits: { has_credits: false, unlimited: false, balance: "0" },
  rate_limit_reset_credits: { available_count: 2 },
}
let requests = 0
const realFetch = global.fetch
global.fetch = async (url, init) => {
  if (String(url).startsWith("https://chatgpt.com")) {
    requests += 1
    return new Response(JSON.stringify(usage), { status: 200, headers: { "content-type": "application/json" } })
  }
  return realFetch(url, init)
}

/* --- a fake sidecar that streams session.idle ---------------------------- */
let sseConnections = 0
const sseResponses = new Set()
const server = http.createServer((req, res) => {
  if (!req.url.startsWith("/api/event")) {
    res.writeHead(404).end()
    return
  }
  sseConnections += 1
  sseResponses.add(res)
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" })
  res.write(`data: ${JSON.stringify({ type: "server.connected" })}\n\n`)
  const tick = setInterval(() => res.write(": heartbeat\n\n"), 300)
  req.on("close", () => {
    clearInterval(tick)
    sseResponses.delete(res)
  })
})

/* --- module shims -------------------------------------------------------- */
const ipcImpls = new Map()
const gui = {
  Plugin: { define: (d) => d },
  Ipc: { define: (spec) => ({ kind: "ipc", ...spec }) },
  Command: { kind: "registry", id: "command" },
  ComposerPill: { kind: "registry", id: "composer" },
  TitlebarItem: { kind: "registry", id: "titlebar" },
}
const effect = { Schema: { String: { kind: "string" }, Boolean: { kind: "boolean" }, Struct: (fields) => ({ kind: "struct", fields }) } }
const solid = {
  createSignal: (value) => {
    let current = value
    return [() => current, (next) => (current = typeof next === "function" ? next(current) : next)]
  },
  createComponent: (component, props) => ({ component, props }),
}
const loads = Module._load
Module._load = function (request, parent, isMain) {
  if (request === "@opencode/plugin/gui") return gui
  if (request === "effect") return effect
  if (request === "solid-js") return solid
  return loads.call(this, request, parent, isMain)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

;(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const port = server.address().port

  const definition = require(PLUGIN)

  /* --- main ------------------------------------------------------------- */
  const windowListeners = new Map()
  const fakeWindow = {
    on(event, handler) {
      windowListeners.set(event, handler)
    },
    removeListener(event) {
      windowListeners.delete(event)
    },
  }
  const serverEndpoints = { get: (id) => (id === "sidecar" ? { id, url: `http://127.0.0.1:${port}`, headers: {}, sameMachine: true } : undefined) }

  const mainCtx = {
    id: "opencode-gpt-stats",
    options: { cacheSeconds: 0 },
    log: { write: (...args) => console.log("[main]", args[0], args[1]) },
    onCleanup: () => {},
    provide: (token, impl) => {
      ipcImpls.set(token.id, impl)
      return { changed: () => console.log("[changed]"), emit: () => {}, dispose: () => {} }
    },
    windows: { list: () => [fakeWindow], on: (event, handler) => ((windowListeners.set(event, handler)), () => windowListeners.delete(event)) },
    serverEndpoints,
  }
  definition.main(mainCtx)
  const impl = ipcImpls.get("opencode-gpt-stats.usage")
  if (!impl) throw new Error("usage ipc missing")

  await sleep(400)
  if (requests !== 1) throw new Error(`expected 1 request after startup, got ${requests}`)
  const first = JSON.parse(impl.state())
  if (!first.ok || first.data.planType !== "prolite") throw new Error(`bad snapshot: ${JSON.stringify(first)}`)
  if (sseConnections !== 1) throw new Error(`expected an SSE connection, got ${sseConnections}`)

  // session.idle from the sidecar -> debounced refresh
  for (const res of sseResponses) res.write(`data: ${JSON.stringify({ type: "session.idle", data: { sessionID: "ses_x" } })}\n\n`)
  await sleep(2400)
  if (requests !== 2) throw new Error(`expected a refresh after session.idle, got ${requests}`)

  // auth.json rewrite -> watcher refresh
  writeAuth()
  await sleep(2400)
  if (requests !== 3) throw new Error(`expected a refresh after auth.json changed, got ${requests}`)

  // focus is throttled while the snapshot is fresh
  const onFocus = windowListeners.get("focus")
  if (!onFocus) throw new Error("no focus listener")
  onFocus()
  await sleep(2200)
  if (requests !== 3) throw new Error(`focus should be throttled, got ${requests}`)

  /* --- window ----------------------------------------------------------- */
  const prefs = { value: { placement: "composer" }, set(next) { this.value = next } }
  const contributions = []
  const openedDialogs = []
  const windowCtx = {
    id: "opencode-gpt-stats",
    t: (() => {
      const messages = definition.i18n.ru
      return (key, params) => {
        let text = messages[key]
        if (text === undefined) return key
        for (const [name, value] of Object.entries(params || {})) text = text.replaceAll(`{{${name}}}`, String(value))
        return text
      }
    })(),
    locale: { locale: () => "ru-RU" },
    options: {},
    signal: new AbortController().signal,
    stores: { prefs },
    icons: { codex: "opencode-gpt-stats:codex" },
    main: () => ({ state: () => impl.state(), refresh: () => impl.refresh() }),
    add: (registry, item) => (contributions.push({ registry, item }), () => {}),
    dialogs: { open: (render) => (openedDialogs.push(render), { close() {} }) },
    ui: { Dialog: "Dialog", Markdown: "Markdown", Select: "Select", Button: "Button" },
    onCleanup: () => {},
  }

  definition.setup(windowCtx)

  const pick = (registry) => {
    const entry = contributions.find((item) => item.registry === registry)
    return typeof entry.item === "function" ? entry.item() : entry.item
  }

  const pill = pick(gui.ComposerPill)
  const view = pill.show({ session: {}, screen: {} })
  console.log("[pill]", JSON.stringify({ label: view.label, icon: view.icon, tone: view.tone, rows: view.rows.map((row) => row.label + " | " + (row.detail || "")) }, null, 1))
  if (!view.icon) throw new Error("pill lost the icon")
  if (!view.rows.some((row) => row.id === "place")) throw new Error("pill lost the placement row")
  if (pick(gui.TitlebarItem)) throw new Error("titlebar should be hidden for composer placement")

  // switch to titlebar
  prefs.set({ placement: "titlebar" })
  if (pill.show({ session: {}, screen: {} }) !== undefined) throw new Error("pill should hide for titlebar placement")
  const bar = pick(gui.TitlebarItem)
  if (!bar || !bar.icon) throw new Error("titlebar item missing")
  console.log("[titlebar]", JSON.stringify({ label: bar.label, icon: bar.icon }))

  // both
  prefs.set({ placement: "both" })
  if (!pill.show({ session: {}, screen: {} })) throw new Error("pill should show for both")
  if (!pick(gui.TitlebarItem)) throw new Error("titlebar should show for both")

  // none
  prefs.set({ placement: "none" })
  if (pill.show({ session: {}, screen: {} }) !== undefined) throw new Error("pill should hide for none")
  if (pick(gui.TitlebarItem)) throw new Error("titlebar should hide for none")

  // back to composer for the dialog tests
  prefs.set({ placement: "composer" })

  // command opens the dialog with real line breaks
  const command = pick(gui.Command)
  await command.run()
  if (!openedDialogs.length) throw new Error("command did not open a dialog")
  const dialogController = { close() {} }
  const dialog = openedDialogs[0](dialogController)
  const markdown = dialog.props.children.find((child) => child.component === "Markdown")
  if (!markdown) throw new Error("dialog has no markdown")
  const text = markdown.props.text
  console.log("[markdown]\n" + text)
  if (!text.includes("\n")) throw new Error("dialog markdown has no line breaks")
  if (!text.includes("план") && !text.includes("План")) throw new Error("dialog lost the plan row")

  // error branch in the pill
  const failingCtx = {
    ...windowCtx,
    main: () => ({ state: () => JSON.stringify({ ok: false, at: Date.now(), error: { code: "expired" } }), refresh: async () => "" }),
  }
  contributions.length = 0
  definition.setup(failingCtx)
  const failingPill = contributions.find((entry) => entry.registry === gui.ComposerPill)
  const failingItem = typeof failingPill.item === "function" ? failingPill.item() : failingPill.item
  const failingView = failingItem.show({ session: {}, screen: {} })
  console.log("[pill error]", JSON.stringify({ label: failingView.label, tone: failingView.tone, rows: failingView.rows.map((row) => row.label) }))
  if (failingView.tone !== "danger") throw new Error("error tone missing")

  // a differently named install folder must still work: the Ipc id follows ctx.id
  const portableId = "some-other-folder"
  const portableIpc = new Map()
  definition.main({
    ...mainCtx,
    id: portableId,
    log: { write: () => {} },
    provide: (ipc, impl) => (portableIpc.set(ipc.id, impl), { changed: () => {}, emit: () => {}, dispose: () => {} }),
    onCleanup: () => {},
  })
  if (!portableIpc.get(`${portableId}.usage`)) throw new Error("portable Ipc id missing")

  const portableContributions = []
  definition.setup({
    ...windowCtx,
    id: portableId,
    icons: { codex: `${portableId}:codex` },
    main: () => ({ state: () => portableIpc.get(`${portableId}.usage`).state(), refresh: () => portableIpc.get(`${portableId}.usage`).refresh() }),
    add: (registry, item) => (portableContributions.push({ registry, item }), () => {}),
    dialogs: { open: () => ({ close() {} }) },
  })
  const portablePill = portableContributions.find((entry) => entry.registry === gui.ComposerPill)
  const portableView = (typeof portablePill.item === "function" ? portablePill.item() : portablePill.item).show({ session: {}, screen: {} })
  if (!portableView) throw new Error("portable setup produced no pill")
  console.log("[portable]", portableId, JSON.stringify(portableView.label))

  console.log(`\nOK requests=${requests} sseConnections=${sseConnections} portable=${portableId}`)
  server.close()
  global.fetch = realFetch
  fs.rmSync(home, { recursive: true, force: true })
  process.exit(0)
})().catch((error) => {
  console.error("[FAIL]", error)
  server.close()
  fs.rmSync(home, { recursive: true, force: true })
  process.exit(1)
})
