# FRONTEND-IMPLEMENTATION-PROMPT-02-AUTH

[English](FRONTEND-IMPLEMENTATION-PROMPT-02-AUTH.md) · **Русский**

> Перевод исторического промпта. Перед применением сверяйте текущие код, инструкции и контракты.

## Последовательная предпосылка

Считай, что Foundation и Order уже реализованы. Переиспользуй существующие router/shell/API/error/MSW/test/auth-capability boundaries. Реализуй Auth без переписывания Order; после изменений Auth повторно выполни релевантные regression tests Order, поскольку общее auth/401 behavior может повлиять на него.

## Обязательные напоминания о соответствии Auth

Сохраняй полный план Auth: registration, login, profile, sessions/devices, revoke-one, logout-all, admin-only route, **RBAC**, bootstrap и route guards, in-memory access-token lifecycle, cookie-compatible refresh flow, координация refresh при concurrent 401, обработка 403, последствия session expiration/revocation/replay и UX rate limit. Никогда не перепроектируй хранение refresh token вокруг `localStorage` или `sessionStorage`.

## Контракт выполнения задачи Codex в репозитории

Ты реализуешь **frontend-модуль Auth Service и общий жизненный цикл браузерной аутентификации для zolotoy.dev**.

Frontend Auth чувствителен к безопасности. Удобство браузера никогда не должно ослаблять backend-модель token/session.

Это задача по **реальному изменению репозитория**. Не останавливайся на планировании и не возвращай набор исходных файлов для ручного копирования, когда доступны инструменты редактирования репозитория/терминал.

### Приоритет источников

```text
backend MD
  -> MASTER_FRONTEND_PLAN.md
    -> current repository + applicable AGENTS.md instructions
      -> this execution prompt
        -> local Codex choice
```

Если появляется реальное противоречие, укажи его явно. Не меняй молча правила backend или глобальную frontend-архитектуру.

### Перед любыми изменениями — обязательное изучение репозитория

Изучи все релевантные доступные элементы:

1. корень репозитория/текущий рабочий каталог;
2. применимые файлы `AGENTS.md` / `AGENTS.override.md` и их область действия;
3. `git status` и текущие незакоммиченные изменения;
4. `package.json`, lockfile и фактический менеджер пакетов;
5. текущая структура каталогов;
6. Vue/Vite/TypeScript/lint/test/build configuration;
7. router и layouts/navigation;
8. общие UI/design tokens;
9. общий API/HTTP/error/config layer;
10. общая mock/MSW/scenario infrastructure;
11. существующие tests/test utilities;
12. релевантные README/docs/OpenAPI/generated clients;
13. модули сервисов, уже реализованные предыдущими prompts.

Не предполагай чистый репозиторий и не перезаписывай пользовательские изменения.

### Перед редактированием — выведи этот компактный inventory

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

### Правила Git/scope

- Не создавай второе Vue-приложение/репозиторий.
- Переиспользуй существующие router, design system, HTTP client, error model, MSW bootstrap, test infrastructure и configuration.
- Не используй `git reset --hard`, `git clean -fd`, force push, деструктивный checkout/revert и не удаляй пользовательские изменения.
- Не выполняй commit или push, если пользователь явно не попросил.
- Не исправляй широкие посторонние проблемы. Если посторонняя проблема блокирует задачу, внеси минимально необходимое исправление и сообщи о нём.
- Изучи `git diff`/`git status` до итогового ответа и убедись, что patch соответствует scope задачи.

### Правила зависимостей

До добавления dependency проверь установленные/нативные альтернативы, одобрение мастер-плана, конкретную пользу и стоимость сопровождения. Никаких framework/router/state-management/HTTP/mock/test/UI-library migrations внутри этой задачи сервиса.

### Обязательный цикл проверок

После связных фрагментов реализации и до завершения используй фактические scripts/tools репозитория. Минимум при наличии:

```text
lint
-> typecheck / vue-tsc
-> relevant tests
-> relevant E2E subset when required
-> production build
```

При сбоях: изучить → исправить регрессии текущей задачи → повторить. Никогда не заявляй, что команда прошла, если она не была успешно выполнена. Если ограничения среды препятствуют проверке, сообщи точную attempted command, причину сбоя и непроверенную область.

## Обязательные источники

До написания кода:

1. Прочитай `02_auth_service.md` полностью; это источник истины backend.
2. Прочитай `MASTER_FRONTEND_PLAN.md`, особенно разделы 1–13, 15, 18–28.
3. Изучи текущие shared HTTP client, router, Pinia setup, Query client и mock infrastructure.
4. Если MD/OpenAPI теперь разрешает TBD мастер-плана, используй источник и соответствующим образом обнови adapter/tests.

Никогда не представляй предложенный DTO/cookie behavior как существующий backend contract.

## Зафиксированный глобальный стек/архитектура

Используй существующую архитектуру zolotoy.dev:

- одну Vue 3 + TypeScript + Vite SPA;
- Vue Router;
- Vue SFC `<script setup lang="ts">`;
- TanStack Query для server data;
- Pinia только для auth lifecycle/in-memory token/principal client state;
- общий native-fetch HTTP layer, позднее generated OpenAPI client;
- MSW network-level mocks;
- Zod в узкой области;
- общую дизайн-систему;
- kebab-case files;
- Vitest + Vue Test Utils + узкий Playwright.

Не добавляй Nuxt/Axios/Redux/микрофронтенды/большой IAM UI/component framework.

## Зафиксированная модель безопасности браузера

Live browser baseline:

- access token: **только в памяти**;
- refresh token: cookie backend `HttpOnly; Secure; SameSite`;
- никогда не хранить refresh token в localStorage/sessionStorage/IndexedDB/Pinia;
- никогда не сохранять access token в localStorage/sessionStorage по умолчанию;
- refresh/logout requests используют `credentials: include` согласно окончательному контракту;
- resource APIs получают `Authorization: Bearer <access>` через shared HTTP layer;
- компоненты никогда не получают raw refresh token;
- не отображать/логировать bearer values.

Если текущий Auth OpenAPI не закрепил browser cookie/response/CSRF details, сохраняй их явно TBD и реализуй через заменяемый API adapter/MSW contract. Не переходи на refresh tokens в localStorage только ради упрощения demo.

## Поведение Auth из источника

Основные роли:

```text
user
admin
```

Статусы пользователя:

```text
active
blocked
```

Основная семантика сессий:

- access JWT короткоживущий;
- opaque random refresh token хешируется при хранении;
- каждый refresh ротирует токен;
- повторное использование старого refresh token указывает на возможную компрометацию;
- core strict replay policy отзывает token/session family и требует новый login;
- существуют logout current и logout all;
- access blacklist не MVP;
- route/frontend authorization никогда не является авторитетной.

## Фиксированные маршруты

Используй маршруты источника:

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

JWKS/health/metrics/swagger — операционные ссылки, а не обычные app-data calls.

## Обязательные frontend-маршруты

```text
/auth/login
/auth/register
/auth/profile
/auth/sessions
/auth/admin
```

## Автомат состояний Auth

Реализуй явные client states:

```text
unknown
anonymous
authenticated
```

`refreshing` может быть временным coordinator state.

При запуске приложения:

1. состояние `unknown`;
2. попытка cookie-based refresh/bootstrap;
3. успех -> memory access token -> `/me` -> authenticated;
4. нет валидной refresh session -> anonymous без fatal app error;
5. infrastructure failure -> нормализованное service error/retry behavior согласно дизайну.

Защищённые маршруты не должны кратковременно показывать authenticated content, пока состояние `unknown`.

## Обязательный single-refresh coordinator

Strict token rotation делает это критичным.

Когда несколько защищённых запросов получают 401:

- первый допустимый запрос запускает ровно один refresh promise;
- остальные ожидают его;
- refresh ротирует cookie один раз;
- успешный refresh обновляет memory token;
- каждый исходный запрос повторяется максимум один раз;
- сам refresh request не может рекурсивно запустить refresh;
- 403 никогда не запускает refresh;
- сбой refresh согласованно очищает auth/query state;
- безопасная reuse-detected error направляет на sign-in с сообщением о безопасности.

Напиши отдельные concurrency tests этого поведения.

## Обязательный объём UI

Реализуй:

- register;
- login;
- profile;
- sessions/device list;
- revoke одной сессии;
- logout current;
- logout all;
- admin-only demo page;
- route guards;
- session-expiration UX;
- последствия refresh failure/revocation/replay;
- обработку 401/403/rate-limit;
- loading/empty/error states;
- responsive/a11y behavior.

Не реализуй social login, OAuth provider UI, MFA, password reset, WebAuthn, user-admin console, если source scope явно не изменён.

## Правила security UX

- invalid login остаётся общим; не раскрывать user-not-found и wrong-password;
- поддерживать password-manager autocomplete, а не отключать его;
- без raw JWT/token inspector по умолчанию;
- не логировать passwords/token responses;
- безопасный redirect после login принимает только внутренние маршруты;
- 403 отображает access denied без logout;
- blocked/revoked/reused error text следует безопасному backend code mapping;
- logout очищает authenticated Query cache.

## Страница сессий

Отображай только безопасные поля, реально возвращённые контрактом. Device label/current-session indicator допустимы только при предоставлении API. Не раскрывай token hash, refresh lineage/family secrets или ненужный raw IP.

Revoke одной сессии использует подтверждение. Logout-all явно предупреждает о завершении текущей browser session.

## Требования mock

Детерминированные MSW scenarios минимум:

- anonymous;
- active normal user;
- active admin;
- invalid credentials;
- duplicate email;
- blocked user;
- access expired + refresh success;
- refresh expired;
- session revoked;
- refresh reuse detected/family revoked;
- login rate limited.

Mock UI никогда не получает значение refresh token. Симулируй replay через mock server state/scenario controls, а не раскрытием real-style cookie secret компонентам.

## Требования тестирования

Как минимум:

- bootstrap unknown state;
- protected route redirect;
- отсутствие token persistence в Storage;
- concurrent 401 -> один refresh;
- request повторяется один раз;
- refresh 401 без рекурсии;
- 403 без refresh;
- refresh failure очищает auth/caches;
- reuse detection сохраняет безопасную причину sign-in;
- sessions revoke/logout-all behavior;
- normal user admin 403;
- критичный Playwright auth demo.

## TBD контрактов, которые надо оставить видимыми

Пока source/OpenAPI не закрепит их:

- точный login request/browser response;
- refresh request/response/Set-Cookie;
- no-session status/code;
- logout cookie-clearing semantics;
- CSRF mechanism;
- безопасный session list DTO/current marker;
- register success semantics;
- внешние безопасные error codes.

## Критерии завершения задачи Codex

**Не** отмечай эту задачу завершённой, пока не выполнены все условия:

- требуемая функциональность реализована в файлах репозитория;
- правила backend MD и мастер-плана сохранены;
- shared infrastructure переиспользуется, а не пересоздаётся;
- deterministic mock mode работает без Go backend для этого модуля;
- компоненты не импортируют fixtures напрямую;
- loading, empty и релевантные error/auth/conflict states реализованы;
- responsive desktop/tablet/mobile behavior изучено, включая длинные identifiers/text и overflow;
- релевантный accessibility baseline сохранён;
- релевантные тесты добавлены/обновлены;
- lint проходит, если доступен;
- typecheck проходит, если доступен;
- релевантные тесты проходят;
- production build проходит;
- обязательный релевантный E2E проходит, где запускается;
- `git diff`/`git status` изучены;
- посторонние изменения отсутствуют или явно обозначены как минимальные blocker fixes;
- документация/config examples обновлены при изменении behavior/config;
- commit/push не выполнялись без явной инструкции.

Итоговый ответ должен суммировать: изменённые файлы, реализованное поведение, фактически запущенные проверки/результаты, нерешённые source-contract TBD и любые ограничения среды. Не вставляй полное содержимое каждого файла, если пользователь явно не попросил.
