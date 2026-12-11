# Проверка Selectel staging — 2026-10-18

[English](SELECTEL_VERIFICATION.md) · **Русский**

> Русский перевод исходного документа; технические идентификаторы, команды и ограничения сохранены.

> **2026-12-09:** вывод public Selectel staging одобрен. Документ описывает исторический routing contract и isolated fixtures, не инструкцию восстановления публичного staging. См. [retirement](SELECTEL_STAGING.ru.md).

Подготовлено от main `105a395c891f808bb515052986d84a33301a537b` в `codex/selectel-staging`. Локальная подготовка, не remote release.

## Результаты

| Проверка | Результат |
| --- | --- |
| Установка locked dependencies | Успех; lockfile без изменений |
| ESLint и TypeScript | Успех |
| Full mock build, 12 prerendered pages, built-site checks | Успех |
| Vitest | 297 тестов в 42 файлах |
| Worker/Caddy HTTP differential corpus | 713/713 |
| Playwright suite против Worker | 164/164, desktop/mobile |
| Та же suite против Caddy | 164/164, desktop/mobile |
| SSH client, release integrity, concurrency, signals и rollback | 18/18 |
| Empty-release Caddy state | Health 200; frontend/release routes 503 с no-store |
| Isolated TLS с явным CA и hostname verification | Успех; без установки в trust store |
| Реальный deploy smoke против local Caddy | Успех с release marker и TLS, весь traffic loopback |
| Actionlint 1.7.12, Bash syntax, Caddy adaptation/formatting, diff whitespace | Успех |

Local runtime: macOS ARM64, Node 26.8.2, npm 11.19.1, Caddy 2.11.4. Node 26 в поддерживаемом engine range; Actions выбирает Node 24 из .node-version. Chromium сначала не стартовал в macOS execution sandbox (MachPortRendezvousServer: Permission denied); обе полные suites затем прошли с нужным разрешением запуска процессов. Тесты не пропускались и не ослаблялись из-за сбоя среды.

Differential report создаётся в test-results/selectel-routing.json. [Routing contract](SELECTEL_ROUTING.md) фиксирует staging noindex, health/release, эквивалентные MIME, implementation-specific ETags и допустимое отсутствие Content-Type у 304 без body.

## Remote observations и оставшиеся действия (на дату исходной проверки)

Read-only SSH подтвердил Caddy 2.11.4 и установленные health/503. Public HTTPS: staging health 200, staging root 503, production zolotoy.dev 200 и прежний root redirect maxzolotoy.com. Certificate validation успешна для всех трёх hosts. GitHub environment names и main-only policy прочитаны без secrets.

Worker, Wrangler config, deployment scripts, verification workflow и lockfile не менялись. Во время подготовки не было push, merge, remote upload, установки/reload Caddy или DNS change. [Runbook](SELECTEL_STAGING.md) содержал точные шаги администратора и первого manual staging deploy, требовавшие отдельного подтверждения.

Два operational limits: deploy-user ownership распространялось на parent directory; старый открытый browser tab мог запросить удалённый hashed chunk после switch current. Неизменившийся lockfile также сообщал четыре high development dependency findings (@vue/eslint-config-typescript, braces, fast-glob, micromatch); эта миграция не меняла dependencies и не заявляла их устранение.
