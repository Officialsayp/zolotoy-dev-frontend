# FRONTEND-IMPLEMENTATION-PROMPT-03-NOTIFICATION — русская версия

> [English original](FRONTEND-IMPLEMENTATION-PROMPT-03-NOTIFICATION.md) · Перевод исторического промпта; текущий код и актуальные контракты необходимо проверять перед использованием.

## Последовательная предпосылка

Foundation, Order и Auth реализованы. Переиспользуй их. Не создавай вторые admin shell, таблицы, API или MSW bootstrap. Выполни regression tests при изменении общего auth.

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

Прочитай полностью `03_notification_service.md`, мастер-план (1–12, 16, 18–28), текущий репозиторий. Более свежий OpenAPI имеет приоритет. Не выдумывай endpoint.

## Зафиксированная глобальная frontend-архитектура

Vue 3 SPA, strict TypeScript, Vite/Router, `<script setup lang="ts">`, TanStack Query, Pinia только для общего client/auth state, общий fetch / OpenAPI client, MSW, точечный Zod, общая дизайн-система, kebab-case, Vitest/VTU/Playwright. Без Nuxt/Axios/Redux/microfrontends и тяжёлого UI framework.

## Модель Notification из источников

События:

```text
order.created.v1
order.paid.v1
order.cancelled.v1
order.completed.v1
```

Статусы job:

```text
pending
processing
retry_wait
sent
dead
cancelled
```

Поля попытки:

```text
attempt_no
started_at
finished_at
result
provider_status
error_code
latency_ms
```

Не вводи статус failed. Kafka at-least-once, durable deduplication; event → durable job → worker/provider. Retry только retryable ошибок, backoff + jitter, max attempts → dead, manual retry. Без idempotency провайдера side effect в crash window может редко дублироваться. Poison message DLQ Kafka не равен dead job.

## Зафиксированные Admin/read маршруты

```text
GET  /api/v1/notifications
GET  /api/v1/notifications/{id}
POST /api/v1/notifications/{id}/retry
GET  /api/v1/events/{event_id}
```

Health/metrics/Swagger — операционные ссылки. Не выдумывай DLQ API.

## Обязательные frontend-маршруты

```text
/notifications
/notifications/:notificationId
/notifications/events/:eventId
```

## Обязательный UI

### Список jobs

Фильтры status/channel/event, keyset pagination. Безопасный recipient, status, attempt count, next attempt, последняя ошибка и timestamps. Параметры запроса — frontend proposal, пока не закреплены.

### Детали job

```text
Event origin
 -> Notification job
    -> Attempt #1
    -> Attempt #2
    -> ...
    -> Sent / Dead
```

CSS timeline без graph framework. Event/correlation/order — только при наличии полей ответа. Job/channel/template/status/provider и attempts.

### Retry

Только dead до уточнения backend. Подтверждение: возможен редкий duplicate side effect. Не открывай для sent/cancelled/processing/retry_wait.

### Статистика

Нет подтверждённого endpoint — не выдумывай global stats и не агрегируй текущую страницу. Ссылка Grafana, если настроена.

### Kafka DLQ

Нет HTTP-контракта — нет встроенной страницы DLQ. Разрешены настроенные внешние ссылки. Объясняй отличие poison DLQ от dead job.

## Polling

Без SSE/WebSocket. Умеренный polling для pending/processing/retry_wait detail, остановка или снижение частоты в terminal status.

## Mock

Детерминированные сценарии: sent, duplicate event, 500 с retry, 429, timeout до dead, постоянная invalid recipient, dead → retry → sent, empty, forbidden, unavailable. Стабильные ID, часы и reset. Без вымышленных DLQ.

## Тестирование

Status mapping, filters, retry eligibility, порядок attempts, безопасная ошибка, остановка polling, отсутствие внутреннего DLQ, недоступная статистика, E2E.

## Вне scope

Campaigns, segmentation, CRM, template editor, массовые и scheduled рассылки, user preferences без stretch, Redis и дополнительная очередь.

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
