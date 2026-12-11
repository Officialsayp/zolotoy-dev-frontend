# FRONTEND-IMPLEMENTATION-PROMPT-01-ORDER

[English](FRONTEND-IMPLEMENTATION-PROMPT-01-ORDER.md) · **Русский**

> Перевод исторического промпта. Перед применением сверяйте текущие код, инструкции и контракты.

## Последовательная предпосылка

Считай, что `FRONTEND-IMPLEMENTATION-PROMPT-00-FOUNDATION` уже применён. Не выполняй bootstrap проекта заново. Используй существующую mock principal/auth-capability boundary для зависящих от роли Order demos; не жди полного Auth UI и не выдумывай новые Auth roles.

## Обязательные напоминания о соответствии Order

Сохраняй полный план Order, включая явную обработку `OrderStatus` и `PaymentStatus`, action policy `OrderStatus × PaymentStatus × UserRole`, lifecycle по способу оплаты, cancellation/history, idempotent command retries, optimistic concurrency conflicts и отображение backend domain errors. Frontend action gating — только UX; инварианты backend остаются авторитетными.

## Контракт выполнения задачи Codex в репозитории

Ты реализуешь **frontend-модуль Order Service для zolotoy.dev**. Это публичный pet-project frontend production-качества, предназначенный для демонстрации backend, а не для превращения в отдельный frontend-проект портфолио.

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

До написания любого кода:

1. Прочитай `01_order_service.md` полностью. Это **источник истины поведения backend**.
2. Прочитай `MASTER_FRONTEND_PLAN.md`, особенно разделы 1–14, 18–28.
3. Изучи текущий frontend-репозиторий и существующую shared shell/design/API/mock infrastructure.
4. Не отменяй ни один из этих источников предположениями из этого prompt, если исходные файлы обновлялись позднее.

Если backend-контракт отсутствует или неоднозначен, помечай его `TBD / requires API contract decision`. Если frontend-side proposal необходим для mock-first work, помечай `Frontend proposal — not fixed by backend specification` и сохраняй за adapter/capability, чтобы можно было заменить без переписывания UI.

## Зафиксированная глобальная архитектура

**Не** меняй архитектуру frontend, если конкретное противоречие репозитория/источника не требует этого и причина не объяснена заранее.

Используй:

- одну Vue 3 SPA;
- TypeScript strict mode;
- Vite;
- Vue Router;
- Vue SFC с `<script setup lang="ts">`;
- TanStack Query / Vue Query для remote/server state;
- Pinia только для истинного global client state/auth, не серверных сущностей Order;
- нативный `fetch` через shared HTTP layer до принятия generated OpenAPI;
- `openapi-typescript` + `openapi-fetch`, когда Order OpenAPI стабилен;
- MSW для mock mode;
- Zod только там, где существенно помогает pre-OpenAPI form/mock/runtime validation;
- общую лёгкую дизайн-систему zolotoy.dev;
- kebab-case filenames;
- Vitest + Vue Test Utils для высокоценных тестов;
- Playwright для критичного browser flow.

Не добавляй Nuxt, Axios, Redux, микрофронтенды, крупный UI framework или вторую дизайн-систему.

## Зафиксированное разделение слоёв API

Компоненты/страницы не должны импортировать mocks или напрямую вызывать raw backend URLs.

Используй такое направление зависимостей:

```text
Order page/component
 -> Order query/mutation/application function
 -> Order API facade
 -> shared HTTP/OpenAPI client
 -> network

MSW intercepts the same network request in mock mode.
```

DTO принадлежат API boundary. UI/view models могут быть отдельными, когда форматирование/action policy требует этого. Не используй presentation model как backend contract.

## Режимы API

Поддерживай существующую глобальную конфигурацию:

```text
VITE_API_MODE=mock
VITE_API_MODE=real
```

Mock и real modes должны использовать один Order API facade. Никаких веток `if (mock)` внутри Order UI components.

## Поведение Order из источника, которое надо сохранять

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

Критичные инварианты включают:

- без пустых заказов/позиций с неверным quantity/price;
- сервер вычисляет total;
- items неизменяемы после confirmation;
- cancelled/completed терминальны;
- без новой оплаты при processing/paid;
- retry после failed только если заказ остаётся payable;
- без оплаты отменённого заказа;
- prepaid не может перейти к fulfillment до paid;
- pay-on-receipt может быть delivered неоплаченным, но не может быть completed неоплаченным;
- отмена оплаченного заказа требует реального refund workflow, не вымышленного мгновенного refunded state;
- каждое изменение состояния увеличивает aggregate version.

Frontend validation/action gating — только удобство; backend-инварианты остаются авторитетными.

## Существующие фиксированные маршруты Order

Используй точные маршруты из `01_order_service.md`, где определены:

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

Не выдумывай fulfillment command routes как существующие контракты. Ship/start-delivery/mark-delivered routes всё ещё backend contract decision, если текущий MD/OpenAPI не закрепил их.

## Обязательные frontend-маршруты

```text
/orders
/orders/new
/orders/:orderId
```

Сохраняй detail в одном маршруте с секциями/вкладками; не создавай ненужные CRUD pages.

## Обязательный объём UI

Реализуй:

- список заказов с keyset/cursor adapter;
- create-order form с точными source create fields;
- без отправляемого `total`; только необязательный client preview;
- order detail;
- item snapshots;
- order/payment method/status badges;
- history timeline после появления DTO;
- централизованную Order action policy;
- state/role-dependent actions;
- idempotency UX для Create/Pay/Cancel;
- optimistic concurrency conflict UX;
- loading/empty/not-found/forbidden/rate-limit/service-unavailable/domain-error states;
- responsive behavior;
- mock demo controls только там, где уместны, явно отмеченные.

## Требования action policy

Не рассеивай проверки состояний по шаблонам. Реализуй тестируемую централизованную presentation policy, возвращающую доступные/отключённые действия и причины.

Известные правила должны следовать матрице раздела 14 `MASTER_FRONTEND_PLAN.md`.

Важные нерешённые правила:

- Auth имеет `user/admin`, а Order source упоминает buyer/operator/admin;
- начальное integration proposal — `user -> buyer`, `admin -> service/admin`; не выдумывай Auth `operator`;
- самое раннее Pay state для `pay_on_receipt_online` — TBD; консервативная frontend baseline — Pay при `delivered`, если backend с тех пор не закрепил более ранние состояния;
- cancellation eligibility и paid-refund behavior — TBD;
- неизвестные сочетания не должны включаться догадками.

## Требования идемпотентности

Create, Pay и Cancel требуют `Idempotency-Key`.

Frontend должен:

- генерировать один ключ на логическую попытку;
- сохранять key + точный payload, пока outcome неизвестен;
- повторять timeout/unknown outcome с тем же ключом;
- использовать новый ключ для новой логической попытки;
- явно отображать idempotency conflict;
- никогда не скрывать конфликт молчаливой регенерацией ключа;
- предоставлять расширенный exact-replay demo только в mock/developer mode, если уже одобрен мастер-планом.

## Требования конкурентного доступа

При version conflict:

- не повторять mutation автоматически;
- refetch последнего заказа;
- показать ясный conflict callout;
- пересчитать доступность действий;
- позволить пользователю решить, повторять ли.

## Требования mock

Используй deterministic MSW fixtures и стабильные ID. Реализуй минимум:

- pay-on-receipt lifecycle;
- prepaid lifecycle;
- payment failure затем retry;
- version conflict;
- idempotency replay;
- idempotency conflict;
- empty list;
- forbidden;
- rate limited.

Mocks должны возвращать реалистичные bodies/statuses/delays и изменять сбрасываемый in-memory scenario store. Без случайных fixtures при refresh.

## Требования тестирования

Высокоценные тесты как минимум:

- action policy для известных сочетаний состояний;
- unpaid prepaid fulfillment заблокирован;
- unpaid pay-on-receipt completion заблокирован;
- terminal states;
- create request исключает total;
- стабильный idempotency key при unknown-outcome retry;
- отображение idempotency conflict;
- optimistic conflict refetch/callout;
- критичный Order Playwright mock demo.

Не дублируй весь backend domain test suite во frontend.

## Требования ошибок/безопасности

Используй глобальную нормализованную error model. Не показывай SQL/stack/provider internals. Учитывай текущую authenticated buyer/service role. Никогда не доверяй frontend gating как authorization.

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
