# CHANGELOG — второй проход, оптимизированный для Codex

[English](CODEX_ADAPTATION_CHANGELOG.md) · **Русский**

> Русский перевод исходного документа; технические идентификаторы, команды и ограничения сохранены.

Относительно прежнего MASTER_FRONTEND_PLAN.md:

1. **Цель исполнения: от generic implementation к работе Codex с репозиторием.** Предполагается изменение реального Git-репозитория, а не выдача кода для копирования.
2. **Явный приоритет источников:** backend MD → master plan → repo state/instructions → service prompt → local Codex choice.
3. **Обязательная repo-first inspection:** package.json, lockfile/package manager, router, shared UI/API/mocks/tests/config/docs, git status, dirty worktree, применимые AGENTS.md.
4. **Инвентарь CREATE / MODIFY / PRESERVE / CONTRACT-TBD** до изменений.
5. **Git-aware safety:** сохранять работу пользователя, проверить diff, без destructive Git/commit/push без прямого запроса.
6. **Вместо монолитных фаз — шесть последовательных Codex tasks:** Foundation, Order, Auth, Notification, Shortener, Final Integration.
7. **Отдельный Foundation prompt** владеет только common shell/design/API/mock/test/tooling, исключая service business logic.
8. **Сохранён Order-before-Auth sequence**, Foundation даёт минимальную shared auth-capability boundary, cross-service auth проверяется позднее.
9. **OpenAPI постепенно по сервисам**, а не единственная поздняя глобальная миграция.
10. **Обязательный verification loop** реальными scripts: lint, typecheck, tests, build, relevant E2E; точно сообщать environment limits.
11. **Dependency discipline и Rule-of-Three** против module-specific library drift и преждевременных abstractions.
12. **Расширенный DoD:** repo integrity, deterministic mocks, responsive/a11y, реальные команды и git diff.
13. **Final Integration prompt** только cross-service consistency, regression, docs и deployment readiness — без новых features/redesign.
14. **Исходные service-specific frontend requirements и backend TBD сохранены.**
