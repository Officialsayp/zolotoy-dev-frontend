# FRONTEND-IMPLEMENTATION-PROMPT-01-ORDER — русская версия

> [English original](FRONTEND-IMPLEMENTATION-PROMPT-01-ORDER.md) · Перевод исторического промпта; текущий код и актуальные контракты необходимо проверять перед использованием.

## Последовательная предпосылка

Foundation уже реализован. Не выполняй повторный bootstrap. Используй имеющиеся mock principal и auth capability для Order. Не жди завершения Auth и не выдумывай новые роли.

## Обязательное соблюдение специфики Order

Сохраняй `OrderStatus`, `PaymentStatus`, политику действий OrderStatus × PaymentStatus × UserRole, жизненный цикл по способу оплаты, отмену, историю, идемпотентность, optimistic concurrency и отображение доменных ошибок. Frontend ограничивает действия для UX, но не является источником правил безопасности.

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

Полностью прочитай `01_order_service.md`; затем мастер-план, особенно 1–14 и 18–28, и текущие общие слои. Более свежие контракты источников имеют приоритет. Неизвестное маркируй `TBD / requires API contract decision`; frontend-предложение — `Frontend proposal — not fixed by backend specification` и размещай за adapter.

## Зафиксированная глобальная архитектура

Единая Vue 3 SPA, strict TypeScript, Vite, Router, `<script setup lang="ts">`, TanStack Query, Pinia только для общего клиентского состояния/auth. Общий native fetch до появления стабильного OpenAPI; затем openapi-typescript/openapi-fetch. MSW, Zod точечно, общая дизайн-система, kebab-case, Vitest/Vue Test Utils, Playwright. Не добавляй Nuxt, Axios, Redux, microfrontends, крупный UI framework или вторую дизайн-систему.

## Зафиксированные слои API

```text
Order page/component
 -> Order query/mutation/application function
 -> Order API facade
 -> shared HTTP/OpenAPI client
 -> network

MSW intercepts the same network request in mock mode.
```

## Режимы API

```text
VITE_API_MODE=mock
VITE_API_MODE=real
```

## Поведение Order из источников, которое необходимо сохранить

Способы оплаты:

```text
prepaid
pay_on_receipt_online
```

Статусы заказа:

```text
created
confirmed
processing
shipped
in_delivery
delivered
completed
cancellation_requested
cancelled
```

Статусы оплаты:

```text
awaiting
processing
paid
failed
refunded
```

- Заказ не может быть пустым, количество и цена должны соответствовать инвариантам; итог рассчитывает сервер.
- После confirmed позиции неизменяемы.
- cancelled и completed — терминальные состояния.
- Нельзя оплачивать при processing/paid или отменённом заказе; failed можно повторить только для ещё оплачиваемого заказа.
- prepaid не переходит к fulfillment до оплаты.
- pay-on-receipt допускает delivered без оплаты, но не completed.
- Отмена оплаченного заказа требует реального refund.
- Каждое изменение состояния увеличивает version.

## Зафиксированные маршруты Order

```text
POST   /api/v1/orders
GET    /api/v1/orders/{order_id}
GET    /api/v1/orders
POST   /api/v1/orders/{order_id}/pay
POST   /api/v1/orders/{order_id}/confirm
POST   /api/v1/orders/{order_id}/request-cancellation
POST   /api/v1/orders/{order_id}/cancel
POST   /api/v1/orders/{order_id}/complete
GET    /api/v1/orders/{order_id}/history
```

Маршруты fulfillment (ship/start-delivery/mark-delivered) остаются TBD; не выдумывай их.

## Обязательные frontend-маршруты

```text
/orders
/orders/new
/orders/:orderId
```

## Обязательный объём UI

Список с cursor pagination; создание с точными полями источника без total; detail, snapshots, badges и история при наличии DTO. Централизованная политика действий по роли и состоянию; idem для Create/Pay/Cancel, optimistic conflicts; loading/empty/error/auth/conflict, адаптивность. Управление mock только в mock mode.

## Требования к политике действий

Используй матрицу раздела 14 мастер-плана. Auth: user/admin, Order: buyer/operator/admin. Предложение: user → buyer, admin → service/admin, не создавать operator. Самое раннее состояние для оплаты при получении — TBD; консервативное UI-предложение delivered. Правила отмены/refund — TBD. Неизвестные сочетания не должны открывать действие.

## Идемпотентность

Один ключ на логическую попытку. При неизвестном результате повторяй тот же ключ с тем же payload; новая операция — новый ключ. Явно показывай conflict, не генерируй ключ незаметно. Exact replay разрешён только в одобренных mock/developer сценариях.

## Конкурентный доступ

При version conflict не повторяй запрос автоматически. Refetch, пояснение конфликта, пересчёт доступных действий и решение пользователя.

## Mock

Детерминированные сценарии: список с заказами, пустой список, создание, успешная предоплата, оплата при получении, failed и retry, cancellation/refund, idempotency replay/conflict, version conflict. Стабильные ID, реалистичные тела, статусы и задержки; сбрасываемый store.

## Тестирование

Проверяй политику действий, запрет fulfillment неоплаченного prepaid, запрет completed неоплаченного pay-on-receipt, терминальные состояния, отсутствие total в create payload, стабильный idem key, conflict/refetch и E2E Playwright. Не дублируй весь backend test suite.

## Ошибки и безопасность

Безопасные отображаемые ошибки и нормализованная модель; не раскрывай внутренности backend.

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
- не обновлены документация и примеры конфигурации при изменении поведения;
- выполнены commit/push без явного указания пользователя.

В итоговом ответе перечисли изменённые файлы, реализованное поведение, фактически выполненные проверки, нерешённые TBD контрактов источников и ограничения среды. Не вставляй полное содержимое файлов.
