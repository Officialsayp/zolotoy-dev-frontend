# FRONTEND-IMPLEMENTATION-PROMPT-02-AUTH — русская версия

> [English original](FRONTEND-IMPLEMENTATION-PROMPT-02-AUTH.md) · Перевод исторического промпта; текущий код и актуальные контракты необходимо проверять перед использованием.

## Последовательная предпосылка

Foundation и Order уже реализованы. Переиспользуй общие слои. Не переписывай Order; после изменений общего auth/401 выполни его regression tests.

## Обязательное соблюдение специфики Auth

Registration, login, profile, sessions/devices, revoke-one, logout-all, admin-only, RBAC, bootstrap/guards, access token в памяти, cookie refresh, координация 401, 403, expiry/revocation/replay, rate limits; без хранения токенов в Storage.

## Контракт выполнения задачи Codex в репозитории

Это задача по **реальному изменению репозитория**. Не ограничивайся планированием и не возвращай набор исходных файлов для ручного копирования, если доступны инструменты редактирования репозитория или терминал.

### Приоритет источников

```text
backend MD
  -> MASTER_FRONTEND_PLAN.md
    -> current repository + applicable AGENTS.md instructions
      -> this execution prompt
        -> local Codex choice
```

Если обнаружено реальное противоречие, укажи его явно. Не меняй молча правила backend или глобальную архитектуру frontend.

### Перед любыми изменениями — обязательное изучение репозитория

Изучи все доступные применимые элементы:

1. Корень репозитория и текущий рабочий каталог.
2. Применимые файлы `AGENTS.md` / `AGENTS.override.md` и область их действия.
3. `git status` и текущие незакоммиченные изменения.
4. `package.json`, lockfile и фактически используемый менеджер пакетов.
5. Текущую структуру каталогов.
6. Конфигурацию Vue/Vite/TypeScript/lint/test/build.
7. Маршрутизатор, layouts и навигацию.
8. Общие UI-компоненты и design tokens.
9. Общий слой API/HTTP/ошибок/конфигурации.
10. Общую инфраструктуру mock/MSW/сценариев.
11. Существующие тесты и тестовые утилиты.
12. Применимые README, документацию, OpenAPI и сгенерированные клиенты.
13. Модули сервисов, уже реализованные по предыдущим промптам.

Не предполагай, что репозиторий чистый. Не перезаписывай пользовательские изменения.

### Перед редактированием — представь компактный перечень

```text
CREATE:
- exact files/directories expected to be added

MODIFY:
- exact existing files expected to change

PRESERVE:
- relevant existing architecture/user changes that must remain untouched

CONTRACT/TBD NOTES:
- unresolved backend/API points affecting this task
```

Затем непосредственно реализуй задачу в файлах репозитория.

### Правила Git и границ задачи

- Не создавай второе Vue-приложение или репозиторий.
- Переиспользуй существующие маршрутизатор, дизайн-систему, HTTP-клиент, модель ошибок, запуск MSW, тестовую инфраструктуру и конфигурацию.
- Не используй `git reset --hard`, `git clean -fd`, force push, деструктивный checkout/revert и не удаляй пользовательские изменения.
- Не выполняй commit/push без прямого указания пользователя.
- Не исправляй масштабные посторонние проблемы. Если сторонняя проблема блокирует задачу, внеси минимально необходимое исправление и сообщи об этом.
- Перед итоговым ответом изучи `git diff` / `git status`.

### Правила зависимостей

Прежде чем добавлять зависимость, проверь встроенные и уже установленные альтернативы, разрешение в мастер-плане, конкретную пользу и стоимость сопровождения. Не мигрируй framework, router, state management, HTTP, mock, test или UI-библиотеки в рамках задачи отдельного сервиса.

### Обязательный цикл проверок

После завершения логически цельных частей реализации и перед завершением задачи запускай реальные скрипты репозитория, когда они доступны:

```text
lint
-> typecheck / vue-tsc
-> relevant tests
-> relevant E2E subset when required
-> production build
```

При ошибке: изучи причину, исправь регрессии текущей задачи и повтори проверку. Не заявляй об успешном выполнении команды, которую не запускал. Если проверка ограничена средой, укажи точную команду, причину и непроверенную область.

## Обязательные источники

Прочитай полностью `02_auth_service.md`, мастер-план (1–13, 15, 18–28), текущие общие клиенты, router, store и mock. Более новые контракты обновляют adapter и tests. Не представляй предложенный контракт как фактический.

## Зафиксированные стек и архитектура

Vue 3 SPA, strict TypeScript, Vite, Router, `<script setup lang="ts">`, TanStack Query, Pinia для auth и клиентского состояния, общий native fetch / сгенерированный OpenAPI-клиент, MSW, точечный Zod, общая дизайн-система, kebab-case, Vitest/Vue Test Utils/Playwright. Без Nuxt/Axios/Redux, microfrontends или крупного UI framework.

## Зафиксированная модель безопасности браузера

Access token только в памяти; refresh token — opaque cookie backend с HttpOnly, Secure, SameSite. Не храни токены в localStorage/sessionStorage/IndexedDB или persist Pinia. Используй credentials: include согласно контракту; Authorization: Bearer через общий транспорт. Не предоставляй raw refresh UI и не логируй токены.

Cookie/response/CSRF детали остаются TBD; изолируй их адаптером. Не выдумывай поля.

## Поведение Auth из источников

Роли:

```text
user
admin
```

Статусы:

```text
active
blocked
```

Короткоживущий JWT access; opaque refresh хранится хешированным и ротируется. Reuse означает возможную компрометацию, отзыв семейства и повторный вход. Logout текущей/всех сессий; blacklist access tokens вне MVP. UI не является authority.

## Зафиксированные маршруты

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
POST   /api/v1/auth/logout-all
GET    /api/v1/me
GET    /api/v1/me/sessions
DELETE /api/v1/me/sessions/{session_id}
GET    /api/v1/admin/example
```

JWKS, health, metrics и Swagger — операционные ссылки, не UI-функции.

## Обязательные frontend-маршруты

```text
/auth/login
/auth/register
/auth/profile
/auth/sessions
/auth/admin
```

## Автомат состояний Auth

```text
unknown
anonymous
authenticated
```

refreshing — временное состояние. Bootstrap: refresh → access в памяти → /me → authenticated. Нет действительной сессии — anonymous, а не фатальная ошибка. Инфраструктурные сбои нормализуй с возможностью retry. Не показывай защищённый UI до разрешения unknown.

## Обязательный координатор single-refresh

Одновременные защищённые 401 ожидают один refresh. Ротация выполняется один раз, токен обновляется; каждый запрос повторяется максимум один раз. Refresh не вызывает сам себя; 403 не вызывает refresh. При неуспехе очищай auth/query cache; при reuse показывай безопасное сообщение о повторном входе. Протестируй конкурентность и все ветви.

## Обязательный объём UI

Registration, login, profile, sessions/devices, отзыв одной сессии, logout-all, admin-only, guards, bootstrap, expiry, повторный вход и rate-limit handling. Не реализуй social/OAuth, MFA, password reset, WebAuthn, администрирование пользователей, пока это не входит в scope.

## Правила security UX

Generic invalid credentials, поддержка autocomplete, без JWT inspector и логирования credentials. Redirect только внутренний. 403 не означает logout. Безопасное отображение error codes. Logout очищает cache.

## Страница сессий

Только безопасные contract fields; current marker — если возвращён backend. Без хешей, lineage или raw IP, если не предусмотрено. Подтверждение revoke-one и logout-all; предупреди, что logout-all завершает и текущую сессию.

## Mock

Детерминированные сценарии: anonymous, обычный user, admin, invalid credentials, duplicate, blocked, expired access с успешным refresh, expired refresh, revoked session, reuse с отзывом семейства, login rate limited. Не отдавай raw refresh token в UI.

## Тестирование

Проверь bootstrap unknown, guards/roles, access memory-only, concurrent 401 с одним refresh, максимум один replay на запрос, refresh без рекурсии, 403 без refresh/logout, clearing auth/cache, revoke-one, logout-all, reuse с безопасной причиной повторного входа, ошибки и rate limit, Playwright E2E. 

## Сохраняемые TBD контрактов

Точные browser login response, refresh response/Set-Cookie/no-session status, logout clearing, CSRF, session list/current marker, семантика регистрации и безопасные коды ошибок. Не скрывай их.

## Критерии завершения задачи Codex

**Не** отмечай задачу завершённой, пока:

- требуемая функциональность не реализована в файлах репозитория;
- не сохранены правила backend MD и мастер-плана;
- общая инфраструктура не переиспользована вместо повторного создания;
- deterministic mock mode не работает без Go backend;
- компоненты напрямую импортируют fixtures;
- отсутствуют loading, empty и применимые error/auth/conflict состояния;
- не проверены responsive desktop/tablet/mobile, длинные идентификаторы, тексты и overflow;
- не сохранён accessibility baseline;
- не добавлены или не обновлены тесты;
- не пройдены lint/typecheck (если доступны), применимые тесты, production build и обязательные применимые E2E (если запускаются);
- не изучены `git diff` и `git status`;
- присутствуют посторонние изменения, кроме минимальных исправлений блокирующих проблем;
- не обновлены документация и примеры конфигурации при изменении поведения или конфигурации;
- выполнены commit/push без явного указания пользователя.

В итоговом ответе перечисли изменённые файлы, реализованное поведение, фактически выполненные проверки, нерешённые TBD контрактов источников и ограничения среды. Не вставляй полное содержимое файлов, если пользователь явно не попросил об этом.
