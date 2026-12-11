# Вывод Selectel staging из эксплуатации

[English](SELECTEL_STAGING.md) · **Русский**

> Русский перевод исходного документа; технические идентификаторы, команды и ограничения сохранены.

**Решение 2026-12-09:** вывести выделенный публичный mock staging на `origin.zolotoy.dev`.
Production независим: собственные deployment identity, release root, exact-artifact pipeline и rollback. Последняя успешная staging publication 2026-10-18 (run 39130464671).

Изменение удаляет manual remote staging workflow, его client/server activation scripts и tests. Production pipeline, локальные Caddy/Worker/Nginx fixtures, общий artifact packager и embedded smoke остаются поддерживаемыми. Некоторые fixture names всё ещё содержат staging: тесты привязаны к loopback, публичный staging не нужен. Не удаляйте их лишь из-за retirement.

## Историческая транзакция retirement (не повторять)

Фактическое завершение документировано в [infra retirement runbook](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/retire-selectel-staging.md). Ниже — перевод исходного плана, не новая задача.

1. Дождаться CI/merge изменения, убедиться в отсутствии staging publication. Сохранить последний release и operational metadata в root-only recovery archive. Сохранить normal production backups.
2. На VPS определить точные HTTP/HTTPS vhosts staging, отдельный zolotoydeploy key/account, staging directory и отдельный Certbot certificate. Проверить отсутствие dependencies от production/recovery/shared backup/pruning, изучить infra recovery rules.
3. Отключить только staging vhosts и SSH authorization, nginx -t, graceful reload, проверить два production-сайта и origin.maxzolotoy.com. Не допустить обслуживания другого сайта при unmatched SNI.
4. Удалить только staging DNS record, сохранить apex/mail/verification. Удалить staging certificate через Certbot после исключения live references. Quarantine staging tree/account вне web root до необратимого удаления.
5. Disable/remove unused GitHub Environment selectel-staging и отдельные credentials после отзыва host access. Не менять selectel-production и secrets.
6. Проверить public DNS, release identity, Markdown/SEO, TLS, backup/restore и отсутствие staging; записать evidence в infra runbook. Изменение repo само по себе не доказывает live retirement.

Исторические deployment instructions в [pre-retirement revision](https://github.com/Officialsayp/zolotoy-dev-frontend/blob/329c4635869c8c94cc7aa2a1503a4e18c36866cf/docs/deployment/SELECTEL_STAGING.md). Не исполнять на live VPS после retirement.
