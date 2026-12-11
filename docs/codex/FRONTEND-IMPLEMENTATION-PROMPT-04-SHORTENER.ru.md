# FRONTEND-IMPLEMENTATION-PROMPT-04-SHORTENER — русская версия

> [English original](FRONTEND-IMPLEMENTATION-PROMPT-04-SHORTENER.md) · Перевод исторического промпта; текущий код и актуальные контракты необходимо проверять перед использованием.

## Последовательная предпосылка

Предыдущие четыре этапа выполнены. Переиспользуй имеющиеся слои. Не добавляй отдельный analytics framework и второй общий слой.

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

Полностью прочитай `04_url_shortener.md`, мастер-план (1–12, 17–28), текущий репозиторий. Более свежий OpenAPI имеет приоритет.

## Зафиксированные глобальные архитектура и стек

Vue 3 SPA, strict TypeScript, Vite/Router, `<script setup lang="ts">`, TanStack Query, Pinia только для общего client/auth state, общий fetch/OpenAPI client, MSW, Zod точечно, Chart.js только для аналитики, общая дизайн-система, kebab-case, Vitest/VTU/Playwright. Без Nuxt/Axios/Redux/microfrontends, крупного UI framework или второй дизайн-системы.

## Зафиксированный backend scope

Создание короткой ссылки, alias, expiry, metadata, список собственных ссылок, enable/disable, logical delete, analytics: total/day/referrer/coarse device (mobile, desktop, bot, unknown).

```text
GET /{code}
```

Для активной ссылки рекомендуется 302. Preview/title fetch, QR как core feature, campaigns, folders/tags, branded domains — вне scope, если явно не включены как stretch.

## Зафиксированные management-маршруты

```text
POST   /api/v1/links
GET    /api/v1/links/{id}
GET    /api/v1/links
PUT    /api/v1/links/{id}
DELETE /api/v1/links/{id}
GET    /api/v1/links/{id}/analytics
```

Create request:

```text
url
custom_alias? 
expires_at?
```

Create response:

```text
id
code
short_url
url
expires_at
created_at
```

short_url из API является источником истины.

## Обязательные frontend-маршруты

```text
/shortener
/shortener/:linkId
```

## Обязательный UI

### `/shortener`

Create на dashboard, список с keyset pagination, loading/empty/error, copy и открытие ссылки. Не создавай N+1 запросов analytics по каждой строке.

### `/shortener/:linkId`

Детали, статус, expiry, управление/удаление только по согласованному контракту, analytics charts/table, ссылки Grafana, если настроены.

## TBD контрактов

Auth/ownership/nullable owner; точные статусы и derived expired; PUT fields; analytics DTO; имена keyset параметров; 404/410; hostname (proposal s.zolotoy.dev, API short_url authoritative). Не создавай generic edit.

## Валидация

Только http/https; alias 4–32 символа, alphanumeric, - и _; expiry. Backend authoritative. Сохраняй введённые значения при backend errors. Preview fetch не реализовывай из-за SSRF.

## Аналитика

Chart и table используют одинаковую view model; empty state, доступные текстовые данные.

## Граница Redis/cache/performance

Не создавай панели Redis, keys, TTL, cache hit state, singleflight и shards. Наблюдаемость только через настроенные документы/ссылки Grafana; не имитируй инфраструктуру.

## Redirect

Навигация по URL, возвращённому API, с реальным HTTP redirect. Это не JSON API. В mock явно маркируй simulation и ограничения service worker.

## Mock

Детерминированные active, populated/empty analytics, disabled, expired, logical delete при наличии контракта, alias conflict, invalid URL, rate limited, not found, unavailable. Стабильные ID, reset.

## Тестирование

Точные поля create, validation, backend error handling, доступный copy, delete confirm, capability-gated update, DTO mapping/empty, chart/table, rate limit, отсутствие N+1 и cache API, Playwright E2E.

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
