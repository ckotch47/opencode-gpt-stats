const { createComponent, createSignal } = require("solid-js")
const { pillTitle, detailsMarkdown, resetLabel, resetResultToast } = require("../shared/quota-presentation.cjs")

function createQuotaDialog(ctx, { usage, snapshot, refresh }) {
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
    } catch {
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
    return choices.find((choice) => choice.value === selectedReset()) || choices[0]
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

  return openDetails
}

module.exports = { createQuotaDialog }
