# opencode-gpt-stats

Лимиты ChatGPT / Codex прямо в [OpenCode Desktop](https://opencode.ai) — из уже существующего входа Codex, без повторной авторизации.

Плагин читает `~/.codex/auth.json` (только чтение), запрашивает расход у `chatgpt.com` и показывает остаток в одном месте на выбор: над полем ввода или в заголовке окна.

## Что показывает

- остаток по окну лимита: `ChatGPT · 85% · 5д 22ч`;
- полосу заполнения и точное время сброса;
- доступные сбросы лимита, кредиты и план (`prolite`, `plus`, …);
- понятные ошибки: нет входа Codex, истёк токен, отказ ChatGPT, нет сети.

Данные берутся из того же аккаунта, что использует Codex CLI, поэтому работают и при входе «Sign in with ChatGPT», где сторонние плагины обычно получают `401`.

## Требования

- OpenCode Desktop с поддержкой GUI-плагинов (`./gui-experimental`, проверено на 2.4.4);
- выполненный вход в Codex CLI, то есть существует `~/.codex/auth.json`;
- `git` — только для установки из репозитория. Node.js нужен только для тестов.

## Установка

Плагин ставится в конфиг **текущего пользователя**, поэтому на общем ПК каждый ставит его себе отдельно.

### Linux / macOS

```bash
git clone https://github.com/ckotch47/opencode-gpt-stats.git \
  ~/.config/opencode/plugins/opencode-gpt-stats
```

Или скриптом, который сам выбирает каталог (`XDG_CONFIG_HOME`), обновляет существующую копию и умеет удалять:

```bash
cd ~/.config/opencode/plugins/opencode-gpt-stats   # или из любой копии репозитория
./install.sh              # установить / обновить
./install.sh --uninstall  # удалить
```

### Windows

```powershell
git clone https://github.com/ckotch47/opencode-gpt-stats.git "$env:USERPROFILE\.config\opencode\plugins\opencode-gpt-stats"
```

Или из PowerShell:

```powershell
.\install.ps1
.\install.ps1 -Uninstall
```

### После установки

Перезапустите OpenCode Desktop или нажмите **Settings → Extensions → Plugins → `opencode-gpt-stats` → Reload**. Правки в `opencode.jsonc` не нужны: локальные плагины из `plugins/` подхватываются автоматически.

**Имя папки не важно.** Id плагина берётся из `package.json` (`opencode-gpt-stats`), а IPC-контракт строится от фактического `ctx.id`. Можно клонировать в любое имя, скопировать один файл `gui-experimental.cjs` — плагин продолжит работать (тогда id станет именем папки).

## Пути

| Что | Linux / macOS | Windows |
| --- | --- | --- |
| Плагин | `${XDG_CONFIG_HOME:-~/.config}/opencode/plugins/opencode-gpt-stats` | `%USERPROFILE%\.config\opencode\plugins\opencode-gpt-stats` |
| Вход Codex | `~/.codex/auth.json` | `%USERPROFILE%\.codex\auth.json` |
| Другой Codex home | `CODEX_HOME=/path` | `set CODEX_HOME=D:\path` |

Других абсолютных путей у плагина нет.

## Использование

- **Пилюля над вводом** (по умолчанию): клик открывает поповер с деталями, кнопкой «Обновить» и переключателем места.
- **`/quota`**: карточка с многострочными деталями и селектором «Где показывать лимиты».
- **Настройка места**: `над вводом` / `в заголовке` / `в двух местах` / `нигде`. Применяется сразу.
- В режиме «в заголовке» показывается компактная плашка `85% · 5д 22ч` с иконкой Codex; клик открывает ту же карточку.

## Как обновляется

Без опроса по таймеру. Снапшот пересчитывается по событиям:

| Событие | Зачем |
| --- | --- |
| `session.idle` из OpenCode (SSE `/api/event`) | после каждого завершённого хода |
| изменение `~/.codex/auth.json` (`fs.watch`) | Codex обновил токен |
| фокус окна OpenCode | квоту могли потратить в другом приложении |
| кнопка «Обновить», `/quota`, клик по плашке | вручную |

Кэш — 60 секунд, чтобы несколько событий подряд не дублировали запрос. Снапшот живёт в main-процессе и пушится в окно через IPC, у окна своих таймеров нет.

## Перенос на другой ПК или пользователя

1. Поставьте плагин на новой машине: `git clone` в `plugins/opencode-gpt-stats` (или скопируйте папку любым способом — флешка, `scp`, `tar`, zip).
2. Убедитесь, что на этой машине выполнен вход в Codex CLI. **Не копируйте `auth.json` между пользователями** — каждый входит в свой аккаунт сам.
3. Перезагрузите плагин в Desktop.

Настройка «где показывать» хранится в OpenCode отдельно на каждом ПК; выставляется один раз через `/quota`.

Без git можно перенести так:

```bash
tar czf opencode-gpt-stats.tgz -C ~/.config/opencode/plugins opencode-gpt-stats
# на другой машине:
tar xzf opencode-gpt-stats.tgz -C ~/.config/opencode/plugins
```

## Приватность и безопасность

- Токен читается только на чтение; плагин ничего не пишет в `auth.json` и не делает refresh.
- Токен уходит только на `chatgpt.com` тем же запросом, что использует Codex CLI.
- Сторонние сервисы, телеметрия и хранение токена на диск отсутствуют.
- Обновление токена выполняет сам Codex; плагин подхватывает новый файл.

## Ограничения

- Используется внутренний эндпоинт `chatgpt.com/backend-api/wham/usage` — он может измениться без предупреждения.
- Если токен Codex истёк (Codex не запускали дольше срока его действия), плашка честно пишет «Токен Codex истёк — откройте Codex». После запуска Codex данные подхватятся сами.
- GUI-плагины в OpenCode пока экспериментальные (`./gui-experimental`), API может меняться между версиями Desktop.
- Проверено на Linux/Desktop 2.4.4; Windows и macOS не тестировались, но используются только кроссплатформенные Node/Electron API.

## Разработка

```bash
npm test
```

Тест не требует запущенного Desktop и реального аккаунта: он поднимает локальный SSE-сервер, подменяет `fetch` и `CODEX_HOME`, проверяет старт, `session.idle`, перезапись `auth.json`, троттлинг фокуса, все режимы показа, карточку `/quota`, ветки ошибок и работу под произвольным id (переносимые имена папок).

Структура:

```
gui-experimental.cjs   плагин: main (auth + HTTP + события) и window (UI)
package.json           имя пакета, exports, npm test
install.sh             установка/обновление для Linux и macOS
install.ps1            установка/обновление для Windows
test/plugin.test.cjs   автономный harness
```

## Лицензия

MIT. См. [LICENSE](LICENSE).
