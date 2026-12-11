# AGENTS.md — zolotoy-dev-frontend

[English](AGENTS.md) · **Русский**

> Перевод исходного документа; технические идентификаторы и границы контракта сохранены.

Инструкции репозитория `zolotoy.dev` — консоли разработчика и администратора, демонстрирующей четыре Go backend-сервиса. Сохраняйте её полезной для демонстраций backend и ручных API-сценариев, с небольшим целостным frontend.

## Область инструкций и источники

- Соблюдайте системные инструкции, инструкции разработчика и разрешения инструментов, затем явные указания пользователя. Последние приоритетнее стандартных процедур репозитория/skill. Обычный запрос функции не подразумевает изменение backend-контрактов или утверждённой архитектуры.
- Файл действует во всём репозитории. Перед изменениями подкаталогов читайте применимые вложенные `AGENTS.md` / `AGENTS.override.md`.
- Разделяйте продуктовые требования и процедуры агента: backend-спецификации/канонический OpenAPI определяют бизнес/API-контракты; master plan — frontend-архитектуру; этот файл — действующий рабочий процесс агента. Исторические инструкции по реализации не требуют полного аудита или всей тестовой suite при каждой правке.
- Для запрошенного этапа реализации прочитайте его prompt и выполните явные scope, deliverables и verification gates. Не переходите автоматически к другим этапам и не начинайте заново завершённый Foundation.
- При расхождении specs, canonical OpenAPI и кода укажите противоречие. Маркируйте неизвестные API shapes как `PROPOSED CONTRACT` или `TBD / requires API contract decision`, изолируйте их на границе API модуля и продолжайте независимую работу. Mock не доказывает согласованный live-контракт.

## Читайте только необходимый контекст

Начните с `git status --short`, релевантных diff, `package.json`, затронутой реализации и тестов. Перед расширением изучите существующую общую инфраструктуру. Используйте `rg` / `rg --files`; ищите заголовки большого master plan и читайте необходимые разделы вместо загрузки всех спецификаций и prompts для каждой задачи.

| Область | Источник |
| --- | --- |
| Настройка, runtime modes, implementation status | `README.md`, `package.json`, `env.example` |
| Архитектура, дизайн, contracts/TBD, DoD | `docs/frontend/MASTER_FRONTEND_PLAN.md` |
| Order | `docs/backend-specs/01_order_service.md` |
| Auth | `docs/backend-specs/02_auth_service.md` |
| Notification | `docs/backend-specs/03_notification_service.md` |
| Shortener | `docs/backend-specs/04_url_shortener.md` |
| Запрошенный этап 00–05 | Соответствующий `docs/codex/FRONTEND-IMPLEMENTATION-PROMPT-*.md` |
| История | `docs/frontend/CODEX_ADAPTATION_CHANGELOG.md` |

Этапы: Foundation → Order → Auth → Notification → Shortener → Final Integration. Перед использованием исторических предположений проверьте текущий код/README. Final Integration — регрессии и readiness без новых функций или редизайна.

## Рабочие правила

- Доводите задачу до реализации и проверки. Рутинные обратимые решения принимайте по существующим соглашениям; спрашивайте только при существенной неопределённости корректности, scope или отсутствии разрешения.
- Для значительного изменения заранее дайте краткий inventory: файлы create/modify, что сохранить, вопросы контрактов. Для малого исправления достаточно краткого намерения.
- Сохраняйте изменения пользователя. Минимальное связное исправление; переиспользуйте рабочий код, избегайте посторонних refactors, дублирования инфраструктуры и спекулятивных абстракций.
- При доступности и разрешении делегируйте ограниченную независимую работу с раздельной ответственностью и integration checks; небольшие правки выполняйте локально.
- Учитывайте корректировки пользователя, сохраняя исходную цель; сохраняйте решения, файлы и pending checks при сжатии контекста.
- Сообщайте прогресс/результаты на языке пользователя. Если инструкция блокирует действие, укажите точный файл/правило и конфликт, завершите независимые задачи. Не выдавайте предположения за явные правила.

## Архитектура и карта кода

Один Git repo → один deployment: статически генерируемое публичное портфолио плюс Vue 3 demo SPA под `/demo/` (один shell → четыре lazy-loaded modules). Сохраняйте TypeScript strict, Vite, Vue Router, TanStack Vue Query, узкие Pinia stores, native Fetch, MSW, Vitest/Vue Test Utils, Playwright. Архитектура: [PORTFOLIO_ARCHITECTURE](docs/frontend/PORTFOLIO_ARCHITECTURE.ru.md).

| Путь | Ответственность |
| --- | --- |
| `src/portfolio/`, `src/content/` | Public shell/pages и typed content |
| `src/shared/routing/` | Route manifest: public/demo/legacy |
| `src/edge/`, `scripts/` | Cloudflare Worker и build/prerender/check |
| `src/app/router/`, `src/app/shell/` | Demo routes/guards, общий shell |
| `src/app/providers/`, `src/app/stores/` | Shared clients/providers, client-global state |
| `src/modules/` (orders, auth, notifications, shortener) | Service pages, API facades, queries, models, mocks/tests |
| `src/shared/api/` | Fetch transport, normalized errors, refresh coordination |
| `src/shared/config/` | Runtime mode, service hosts, configured links |
| `src/shared/ui/`, `src/shared/styles/` | UI primitives/design tokens |
| `src/mocks/`, `src/tests/`, `e2e/` | Network scenarios, setup, browser flows |

Путь запроса: `component → query/mutation composable → module API facade → shared HTTP client`. MSW перехватывает тот же network path в mock mode.

- Компоненты не импортируют fixtures, не выбирают mock/live и не вызывают raw Fetch. Transport владеет HTTP, modules — доменной интерпретацией/view mapping.
- TanStack Vue Query владеет server state и targeted invalidation. Pinia — настоящий глобальный клиентский state (session bootstrap, runtime, theme). Не дублируйте query results в другом кеше.
- Переиспользуйте один router, query client, HTTP/error boundary, refresh coordinator, mock runtime, design system. Без microfrontends, лишних SPA, Nuxt/SSR, Redux или миграции framework/library без архитектурного решения.
- Сначала установленные/нативные возможности. Сохраняйте npm/lockfile. Zod/charts только при конкретном сценарии; не добавляйте UI/form framework или Axios ради одного модуля.
- Соседние соглашения: kebab-case files, PascalCase component IDs, `use-*.ts`, `*.spec.ts`, service-prefixed query keys. Выносите общее после стабилизации семантики, не создавайте пустые архитектурные каталоги.
- При появлении canonical OpenAPI мигрируйте границу сервиса постепенно на openapi-typescript + openapi-fetch. Не правьте generated вручную, не выдумывайте schema и не дублируйте DTO без view-model need.

## Инварианты mock, контрактов и безопасности

- Demo без Go backends, deterministic MSW scenarios/stable IDs. Reset восстанавливает воспроизводимый baseline.
- `src/mocks/handlers/fail-closed.ts`: unhandled configured service requests возвращают local `501 MOCK_UNHANDLED_REQUEST`, не доходят до live backend. Mock handler graph вне real-mode startup.
- `VITE_API_MODE=mock|real`, shared config boundary. Template `env.example`, не .env.example. Browser VITE_* без secrets. GitHub/API docs/Grafana/health links только при реально configured location.
- Access tokens в памяти. Refresh credentials — intended HttpOnly; Secure cookie, никогда localStorage/sessionStorage/IndexedDB/persisted Pinia. Cookie/CSRF/DTO TBD явно.
- Один coordinated refresh при concurrent 401, максимум один replay protected request. Public auth endpoints не рекурсируют в refresh. Различать 401 session recovery/expiry и 403 authorization.
- Не retry вслепую business 4xx, idempotency/concurrency conflicts, unsafe mutations. Frontend guards не backend authorization.
- Normalized transport errors + safe service error codes. Inline validation, meaningful loading/empty/error/conflict/rate-limit/recovery. Не показывать raw stacks, SQL errors, credentials/private env.

## Границы сервисов

| Модуль | Сохранять |
| --- | --- |
| Order | Technical console; независимые OrderStatus/PaymentStatus, действия по ролям/состоянию, prepaid/pay-on-receipt, history/idempotency/optimistic concurrency. Неизвестные cancel/refund/status/role combinations — TBD. |
| Auth | Registration/login/profile, sessions/revocation, logout current/all, RBAC, guards, bootstrap/expiry/refresh rotation. Social login/MFA/passkeys требуют backend scope change. |
| Notification | Event → job → attempts → provider result → retry/dead/sent. Retry/terminal states; не выдумывать campaigns, Kafka/DLQ controls или aggregate stats из одной страницы. |
| Shortener | Create/alias/expiry, copy, metadata, enable/disable/logical deletion, analytics, rate-limit errors. Public redirects — backend/browser; не expose Redis/cache internals без API. |

Для доменных изменений читайте соответствующий backend spec; таблица лишь напоминание.

## Качество UI

Один сдержанный технический интерфейс, существующие tokens/primitives. Desktop/tablet/mobile, keyboard, visible focus, labels, dialog focus, field errors. Status не только цветом. Tables/URLs/IDs без overflow страницы; значимые charts с text/table alternative. Не копировать proprietary UI, не расширять до storefront/marketing/другого portfolio.

## Команды и проверки

Из root. package.json Node ≥20.19 и npm, committed package-lock.json. При смене toolchain перепроверить.

| Команда | Назначение |
| --- | --- |
| `npm ci` | Locked dependencies |
| `npm run dev` | Vite dev, mock default |
| `npm run lint` | ESLint |
| `npm run type-check` | Vue/TS |
| `npm run test:unit:run -- <path-to-spec>` | Focused Vitest |
| `npm test` | Full non-watch Vitest |
| `npm run test:e2e -- e2e/auth.spec.ts` | Focused Playwright example |
| `npm run test:e2e` | Full browser suite, installed browsers |
| `npm run build` | Type check + client build + SSR prerender + site checks |
| `npm run preview` | Production-like wrangler dev |

- Public content через src/content/**, не hardcoded statuses; architecture в docs/frontend/PORTFOLIO_ARCHITECTURE.md.
- Docs-only: facts/paths/commands/git diff --check; не install deps/run app suite ради prose.
- App: lint, relevant unit/component, npm run build (включает types, не повторять ради checklist); browser checks для routes/forms/auth/interaction, visual responsive/a11y при UI.
- Shared auth/transport/mock/router: affected consumers/regression. Stage05 full unit/E2E/build/cross-service responsive/a11y. Соблюдать explicit gates.
- Behavior regression tests; не weaken assertions, disable, broad skips, any. После required PASS broaden/repeat только при changes/risk.
- Недоступные проверки: attempted command, actual blocker, unverified scope. Local mock pass не live API contract.

## Завершение и Git safety

Final diff/status, исключить unrelated/generated/temp artifacts. README/env.example при setup/config/behavior change. Итог actual checks/unresolved contracts/limits, без пустых секций и full dumps.

Commit/push только по разрешению; codex/ review branch. Не discard, rewrite history, force-push/delete branches без explicit approval. Deploy scripts external publication только authorized.

## Поддержка инструкций

Durable rules здесь, подробные requirements в specs. Обновлять commands/navigation, удалять superseded rules вместо contradictory append.

Сверено 2026-09-06 с [OpenAI AGENTS.md guidance](https://learn.chatgpt.com/docs/agent-configuration/agents-md) и [GPT-6 Astra guidance](https://developers.openai.com/api/docs/guides/latest-model). Model/reasoning effort — Codex settings.

## Машиночитаемые публичные документы

Согласовывать scripts/machine-content.mjs и public prerender. Markdown из rendered main#main-content, не вторая ручная копия claims. Author identity https://maxzolotoy.com/#maxim-zolotoy и public sameAs из saypix; не Organization и не дублировать primary ProfilePage. Canonical/hreflang/sitemap неизменны, demo/404 не в llms.txt. Routing profile changes требуют reviewed host installation до использования headers.

## Языки документации

English originals и Russian *.ru.md companions. Commands/paths/code/identifiers/history/contracts неизменны. Translation не второй canonical API и не меняет hierarchy. Обновлять оба языка; явно перечислять непереведённое в README. CLAUDE.md import directive сохранять.
