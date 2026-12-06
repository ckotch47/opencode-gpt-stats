// Quota display formatting and placement policy shared by composer/titlebar surfaces.
const PLACEMENTS = ["composer", "titlebar", "both", "none"]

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

  const blocks = [`*${ctx.t("dialog.updated", { time: fmtTime(ctx, snapshot.at) })}*`]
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
    blocks.push(lines.join(`${" ".repeat(2)}${String.fromCharCode(10)}`))
  }

  if (snapshot.data.limitReached) blocks.push(`**${ctx.t("row.limit")}**`)

  const extras = []
  const credits = snapshot.data.credits
  if (credits && credits.hasCredits) {
    extras.push(`${ctx.t("row.credits")}: **${credits.unlimited ? ctx.t("row.creditsUnlimited") : credits.balance || "0"}**`)
  }
  if (snapshot.data.planType) extras.push(`${ctx.t("row.plan")}: **${snapshot.data.planType}**`)
  if (extras.length) blocks.push(extras.join(`${" ".repeat(2)}\n`))

  const resetBlock = resetsMarkdown(ctx, snapshot, resets)
  if (resetBlock) blocks.push(resetBlock)

  return blocks.join(String.fromCharCode(10).repeat(2))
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


module.exports = { normalizePlacement, placementFlags, placementFromFlags, setPlacement, compactBar, fmtDuration, fmtTime, windowName, windowResetSeconds, toneFor, errorText, isPending, primaryWindow, describe, placementLabel, pillLabel, pillTitle, titlebarLabel, windowRows, detailRows, fmtDate, resetsMarkdown, detailsMarkdown, resetLabel, resetResultToast }
