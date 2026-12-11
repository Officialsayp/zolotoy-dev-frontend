# zolotoy.dev: автоматическое production-развёртывание Selectel

[English](SELECTEL_PRODUCTION.md) · **Русский**

> Русский перевод исходного документа; технические идентификаторы, команды и ограничения сохранены.

> Детали установки Caddy/lego и восстановления TLS в историческом runbook предшествуют миграции на Nginx. Для hosting/TLS используйте [NGINX](NGINX.ru.md) и текущий infrastructure migration report. Release root, exact-artifact deployment и application rollback применимы.
> **Не выполняйте исторические команды Caddy/lego или прямой root SSH на текущем VPS.** Действующий хост использует Nginx и Certbot. Актуальная эксплуатация — в [инфраструктурном индексе](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/operational-acceptance.ru.md).

**Текущий статус TLS/HSTS (2026-12-12 МСК):** контролируемое production-продление всех четырёх HTTPS-сертификатов прошло; штатный таймер Certbot включён. Естественная автономная выдача остаётся будущим наблюдением. Действующий этап HSTS 1 — `max-age=604800`, без `includeSubDomains` и `preload`. Дальнейшее увеличение и итоговая приёмка зависят от условий в [инфраструктурных свидетельствах](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/e2-security-drift.ru.md). Этот документ не разрешает повтор исторических команд установки или продления.

Production release root: `/var/www/zolotoy-dev-production/current`.

Исторически renewal был отдельной **root-owned lego/systemd service**, не частью application workflow. [TLS renewal and recovery runbook](SELECTEL_TLS_RECOVERY.ru.md) описывает прежнюю систему; перед повторным использованием архивные unit/script сравнивали с установленными файлами. Baseline root-owned от 21 Oct 2026 указывал на `releases/prod-20261018T145910Z-8c7625cbd433/site` со старым текстом `résumé`; исправленный commit `ffaa95f`.

Pipeline независим от legacy staging user `zolotoydeploy` (retirement одобрен 2026-12-09) и сайта `/var/www/maxzolotoy`. Не меняет Cloudflare, Caddy, TLS или DNS.

## Deployment controls

- PR: полный verify suite, без production secrets: lint, unit, build/type-check, desktop/mobile browser scenarios против Worker/Caddy, 717 routing comparisons, TLS и transaction integration tests.
- Push main: verify первым; deployment пропускается, если `SELECTEL_PRODUCTION_DEPLOY_ENABLED=true` не установлен.
- Первый разрешённый rollout: Actions → verify → Run workflow на main, выбрать publish_production после enable variable.
- Reusable workflow: `.github/workflows/deploy-selectel-production.yml`. Caller передаёт только четыре named deployment secrets, не `secrets: inherit`. Deploy job использует environment secrets selectel-production с приоритетом над переданными значениями. Branch policy только main; отсутствующая или неверная конфигурация отклоняется.
- Verify собирает проверенный SHA с `VITE_API_MODE=mock`, `VITE_DEPLOY_ENV=production`, тестирует/упаковывает exact build через package-release.py. Deploy скачивает immutable archive того же run, не переустанавливает зависимости и не пересобирает с доступными secrets. Release ID, immutable artifact ID и SHA-256 архива получены из успешного verify job, включая retry. PR handoff и deploy ждут до 90 секунд появления точного ID и release name в REST artifact list текущего run; неожиданная metadata или timeout приводят к отказу. Downloader проверяет artifact digest, deploy — original archive SHA-256 перед отправкой на VPS.
- Непривилегированный `zolotoyprod`; SHA-256 проверяет архив и отдельные файлы.
- Атомарный switch production current, затем сравнение HTTPS через локальный Nginx для /, /ru/, /demo/, deep demo route, robots.txt, sitemap.xml, entry JS/CSS и MSW. Новый архив требует llms.txt и 12 public Markdown; in-lock smoke проверяет bytes, GET/HEAD, MIME, canonical Link, отсутствие public noindex, HTML/llms discovery для каждой страницы/локали. Сохраняет /_health и /_release, включая повторную проверку identity после smoke. Smoke failure или SIGHUP/SIGINT/SIGTERM возвращают предыдущий symlink и проверяют его по собственному manifest. Legacy releases без Markdown/llms сохраняют исходный smoke contract; частично заполненный machine content отклоняется. Старые releases сохраняются по отдельной retention policy хоста. Local HTTPS smoke — deadline 120s, без обращения к retired public staging.
- Remote lock отклоняет параллельные транзакции. Предки и вложенные release dirs читаемы веб-сервером даже при restrictive umask (в исходном историческом тексте Caddy).
- SSH отклоняет неизвестные host keys; без `StrictHostKeyChecking=no` и sudo в CI.
- Отключение SELECTEL_PRODUCTION_DEPLOY_ENABLED останавливает будущие auto deploys.

## Историческая одноразовая настройка существующего VPS (администратор)

Не применять к текущему Nginx без проверки. Исходные команды сохранены как история.

```bash
readlink -f /var/www/zolotoy-dev-production/current
ls -ld /var/www/zolotoy-dev-production /var/www/zolotoy-dev-production/releases
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

Перед изменением владельцев проверяли paths и current symlink, сохраняли backup production release, Caddy config и authorized_keys. Подтверждали отсутствие других сайтов в root.

Создание отдельного login только если его нет:

```bash
useradd -m -s /bin/bash zolotoyprod
passwd -l zolotoyprod
install -d -m 0700 -o zolotoyprod -g zolotoyprod /home/zolotoyprod/.ssh
```

Локально на Mac создаётся отдельный Ed25519 SSH key для одной задачи. Только public key с OpenSSH `restrict` в /home/zolotoyprod/.ssh/authorized_keys (0600, owner zolotoyprod). Не передавайте private key через чат или Git. Проверить SSH без sudo и групп записи в staging/maxzolotoy.com. restrict запрещает forwarding, PTY и SSH user rc; учётка без sudo. Записываемы только два production parent directories. Private key загрузить прямо в Environment secret через stdin, не CLI argument. Временный локальный private key удалить после проверки SSH и успешного secret storage.

Host key сверить с доверенным pin или authenticated provider console. Неаутентифицированного ssh-keyscan недостаточно.

После подтверждения, non-recursive ownership:

```bash
chown zolotoyprod:zolotoyprod /var/www/zolotoy-dev-production
chown zolotoyprod:zolotoyprod /var/www/zolotoy-dev-production/releases
```

Не chown рекурсивно старые релизы и sibling trees. Caddy config и старый root-owned release в исторической процедуре не менялись. Новый пользователь атомарно заменяет symlink, владея родительским каталогом.

## Одноразовая настройка GitHub

Environment selectel-production, branch main, Environment secrets:

- `VPS_PRODUCTION_HOST`: `135.106.186.27`
- `VPS_PRODUCTION_USER`: `zolotoyprod`
- `VPS_PRODUCTION_SSH_KEY`: выделенный приватный deploy key
- `VPS_PRODUCTION_KNOWN_HOSTS`: независимо проверенный VPS SSH ED25519 host key

Repository variable SELECTEL_PRODUCTION_DEPLOY_ENABLED первоначально false. True только после проверки пользователя, доверенных ключей, ownership и явного smoke.

## Контролируемый первый rollout (история)

1. PR checks и review diff.
2. Merge main при enable false.
3. Создать dedicated account и Environment, если ещё нет.
4. Enable true. Actions → verify вручную на main, publish_production выбран.
5. Проверить Selectel production (after verify) и current symlink. Новый HTML должен содержать resume.
6. Последующие main pushes автоматически публикуют; PR только verify.

После remote failure начать **new manual verify run** с publish_production=true или Re-run all jobs: новый проверенный release ID. Re-run failed jobs может переиспользовать проверенный архив, если remote prepare не происходил, но отклоняет overwrite старого upload directory/immutable release. Не удалять релизы для retry.

Для обычных frontend updates не править /etc/caddy/*, Cloudflare Routes, DNS или server content. Исторически root-owned staging и первый backup оставались нетронутыми; staging позднее выведен из эксплуатации.

## Rollback

Автоматический rollback при сбое VPS-local HTTPS. Сохранённый immutable release можно выбрать проверенной командой `scripts/selectel/production-remote.py rollback RELEASE_ID` через SSH как zolotoyprod. Перед switch проверяется весь stored manifest, затем HTTPS. Если target не проходит smoke, восстанавливается предыдущий. Legacy prod-... поддерживается только с matching production/mock manifest и полными file hashes. Private deploy key из GitHub скачивать не требуется: аутентифицированный администратор запускает проверенный script от dedicated account.

Исторический пример (root SSH отключён в текущей конфигурации; не пытаться его включать ради команды):

```bash
ssh -o StrictHostKeyChecking=yes root@135.106.186.27 \
  "runuser -u zolotoyprod -- python3 - rollback RELEASE_ID" \
  < scripts/selectel/production-remote.py
```

До ручного rollback SELECTEL_PRODUCTION_DEPLOY_ENABLED=false, дождаться текущего deploy. Включать после выбора следующего source commit. После ручной операции проверять https://zolotoy.dev/_health, https://zolotoy.dev/_release и public content. Первый root-owned backup вне writable tree пользователя в /var/backups/zolotoy-dev-production/.

SIGKILL или потерю питания нельзя перехватить. Перед retry проверить current и web content. Deploy не удаляет releases; отдельная retention policy хоста применяется. Отключение variable не отменяет начатый deployment.
