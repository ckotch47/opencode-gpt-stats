// GPT Stats settings page composition, kept separate from quota display surfaces.
const { createComponent } = require("solid-js")

function renderStatsSettings(ctx, stores, placementHelpers) {
  const { normalizePlacement, placementFromFlags, placementFlags, setPlacement } = placementHelpers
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

module.exports = { renderStatsSettings }
