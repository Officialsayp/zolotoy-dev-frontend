# FRONTEND-IMPLEMENTATION-PROMPT-00-FOUNDATION

[English](FRONTEND-IMPLEMENTATION-PROMPT-00-FOUNDATION.md) · **Русский**

> Перевод исторического промпта. Перед применением сверяйте текущие код, инструкции и контракты.

Ты — Codex, работающий непосредственно внутри **единственного frontend Git-репозитория zolotoy.dev**.

Твоя задача — реализовать **только общую frontend foundation**, требуемую `MASTER_FRONTEND_PLAN.md`. Не реализуй бизнес-экраны Order/Auth/Notification/Shortener в этой задаче.

## Обязательные источники

Перед редактированием:

1. Прочитай `MASTER_FRONTEND_PLAN.md` полностью, особенно разделы 1–13 и 25–28.
2. Прочитай все четыре backend source-of-truth files в объёме, достаточном для понимания общих ограничений и предотвращения выдумывания поведения сервисов в Foundation:
   - `01_order_service.md`
   - `02_auth_service.md`
   - `03_notification_service.md`
   - `04_url_shortener.md`
3. Изучи существующий репозиторий и применимые инструкции репозитория до предположения о необходимости bootstrap.

## Контракт выполнения задачи Codex в репозитории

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

## Объём Foundation

Реализовать/согласовать только общие элементы, одобренные мастер-планом:

- Vue 3 + TypeScript + Vite baseline, если ещё отсутствует;
- Vue Router;
- одна оболочка приложения;
- техническая landing/dashboard shell zolotoy.dev, не личное портфолио;
- service navigation/switcher и route placeholders;
- design tokens/global styles и только небольшие shared UI primitives, нужные планируемым интерфейсам;
- TanStack Vue Query provider;
- Pinia только для действительно глобального client/auth bootstrap state boundary;
- общий runtime/environment/service registry;
- API mode configuration (`mock` / `real` или существующий эквивалент);
- общая типизированная native-fetch HTTP boundary;
- общая нормализованная frontend error model;
- общий MSW/mock bootstrap и deterministic scenario architecture;
- mock-mode indicator и безопасная mock reset infrastructure, если включена в мастер-план;
- lint/typecheck/unit-test/build configuration/scripts;
- Vitest + Vue Test Utils setup при отсутствии;
- Playwright wiring только в объёме, оправданном мастер-планом; пока без фальшивых service E2E flows;
- базовые responsive navigation/layout;
- accessibility baseline общих primitives;
- `.env.example`/эквивалент и README instructions, необходимые для install/run/mock/typecheck/test/build.

## Явно вне scope

Не реализуй:

- Order list/create/detail/state-machine actions;
- Auth registration/login/profile/sessions/admin flows;
- Notification job/event/attempt pages;
- Shortener create/list/detail/analytics;
- спекулятивные backend DTOs/endpoints;
- service-specific fixtures сверх минимальных infrastructure smoke examples;
- отдельные SPA сервисов;
- микрофронтенды;
- SSR/Nuxt;
- крупный UI framework;
- вторую HTTP/mock/error implementation.

## Архитектурные инварианты Foundation

- один репозиторий, одна SPA, одна оболочка;
- service modules будут route-level/lazy modules внутри этого репозитория;
- Vue-компоненты не вызывают `fetch` напрямую;
- компоненты никогда не импортируют fixture data;
- mock и real используют одни transport/application boundaries;
- server state предназначен для TanStack Query, а не Pinia;
- auth access-token state по дизайну только в памяти; refresh credential будет совместим с browser cookie и не должен проектироваться вокруг localStorage;
- нерешённые service contracts остаются нерешёнными, а не выдумываются в Foundation.

## Специфичная для Foundation проверка

В дополнение к проверкам репозитория убедись:

- app может установиться/запуститься;
- route shell работает для placeholders `/`, `/orders`, `/auth`, `/notifications`, `/shortener` или эквивалентных маршрутов, одобренных мастер-планом;
- неверная API-mode/runtime config завершается понятной ошибкой;
- mock bootstrap запускается без real backends;
- путь live configuration существует без изменений компонентов;
- base shell не переполняется на desktop/tablet/mobile;
- shared dialog/button/form primitives данного этапа имеют базовое keyboard/focus behavior.

## Definition of Done — Foundation

- репозиторий устанавливается/запускается;
- существует одна shell/router/shared infrastructure;
- foundation не содержит business implementation сервисов;
- mock и real transport architecture подключены на общей границе;
- lint/typecheck/base tests/production build проходят, когда запускаются;
- git diff содержит только Foundation;
- README/environment example объясняют общие workflows.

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
