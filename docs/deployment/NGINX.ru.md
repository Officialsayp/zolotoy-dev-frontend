# Контракт маршрутизации и развёртывания Nginx

[English](NGINX.md) · **Русский**

> Русский перевод исходного документа; технические идентификаторы, команды и ограничения сохранены.

Профиль Nginx находится в `deploy/nginx/zolotoy-routes.conf` и `deploy/nginx/zolotoy-routes.js`.
Production использует `zolotoy.dev`. Историческая обработка staging hostname остаётся в общем router для изолированных CI fixtures, а не для обязательного публичного deployment. Nginx отдаёт файлы; njs сохраняет raw demo/legacy matching, публичные canonical redirects и короткие ошибки. Headers-more удаляет условные заголовки demo-запросов, сохраняя поведение Worker. Router должен быть совместим с установленным njs: 0.9.4 не поддерживает optional catch bindings и `for...of`. Проверки Node syntax не заменяют загрузку модуля с Nginx.

Администратор устанавливает оба файла побайтно в `/etc/nginx/`, владельцем root, без записи для group/others. Каждый HTTPS server включает `/etc/nginx/zolotoy-routes.conf` и задаёт свои root, server_name, TLS и listen. Production root — `/var/www/zolotoy-dev-production/current`. Не восстанавливайте выведенные из эксплуатации staging root или публичный origin virtual host. Wrapper и сертификаты управляются администратором. Не открывайте приватные ключи сертификатов deploy users.

Необходимые пакеты Ubuntu: `nginx`, `libnginx-mod-http-js`, `libnginx-mod-http-headers-more-filter`. После изменения установленного профиля администратор выполняет nginx -t, изолированные routing tests и разрешённый reload. Копирование профиля не доказывает его активность. При изменении routing проверенный repo profile должен совпасть с live files. Legacy staging SSH transaction больше не путь публикации; production сохраняет независимую exact-artifact transaction.

Production deployment helper не зависит от веб-сервера; использует тот же site root и endpoint contracts. Исторические Caddy profiles и differential/browser checks — reference; сами по себе не проверяют Nginx. `verify-nginx.yml` добавляет distro Nginx/njs syntax и release transaction tests. Пока не заменяет Caddy browser fixture и не покрывает весь Worker-versus-Nginx HTTP corpus в CI.

Локальные проверки:

```bash
bash -n scripts/selectel/deploy-production.sh scripts/check-nginx.sh
python3 -B -m unittest discover -s scripts/selectel -p 'test_*.py' -v
bash scripts/check-nginx.sh  # Linux with the three packages installed
```

Исходное изменение репозитория не устанавливало файлы, не развёртывало релизы и не публиковало PR. Live migration evidence и rollback — в отдельном infrastructure migration report. До операций проверьте live state.

## Markdown и llms.txt (согласовано с Saypix PR #51)

Сборка добавляет `/llms.txt` и двенадцать локализованных `index.md` для публичных HTML routes. Точный whitelist направляет их в `@zd_markdown` с UTF-8 `text/markdown` и HTTP `Link: <canonical HTML URL>; rel="canonical"`. HTML, aliases, demo/noindex, TLS, caching и noindex локальной fixture без изменений. Worker и исторический Caddy reference имеют соответствующие Markdown-контракты.

**Release gate:** content deployment не устанавливает Nginx. Перед merge PR с изменёнными profiles подтвердите точный live config и backup; установите оба reviewed profile вместе по установленной процедуре администратора, проверьте nginx -t, reload только при успехе. Не копируйте saypix profile в zolotoy.dev, не меняйте TLS/listener/ACME. При недоступной live verification оставьте PR открытым.

После публикации контента проверьте production release identity и публичный хост:

```sh
curl -fsSI https://zolotoy.dev/llms.txt
curl -fsSI https://zolotoy.dev/index.md
curl -fsSI https://zolotoy.dev/ru/services/order/index.md
curl -fsSI -H 'Accept: text/markdown' https://zolotoy.dev/ru/
```

Ожидается 200 и text/plain для llms.txt; text/markdown с charset и canonical Link локали для Markdown; text/html для canonical HTML даже при предпочтении Markdown. Изолированная staging-host fixture должна сохранять noindex,nofollow; публичный DNS не нужен. Подтвердите 12 Markdown, точное содержимое, 404 отсутствующих ресурсов и неизменные /_health, /_release, demo и sitemap до закрытия аудита.

## Базовые security headers (C3)

Production HTTPS Nginx устанавливает ровно одно значение для `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` через существующий headers-more на server scope. Охватывает public documents, assets, demo/MSW, operational endpoints, redirects и native/njs errors в HTTPS server, включая 304/416. Прежняя установка nosniff только для 416 в njs удалена. На данном этапе C3 не менял CSP, HSTS, CORS или HTTP wrapper. Встраивание в frame намеренно запрещено; same-origin demo и MSW поддерживаются.

Worker и исторический Caddy остаются fixtures для routing/body/MIME/cache; четыре production-origin headers — дополнительная Nginx policy, не изменение reference contract и не повод восстанавливать staging. Изолированные Nginx tests проверяют количество и значения headers, GET/HEAD Markdown, redirect, error, conditional, range, health, release и demo worker. Worker/Caddy E2E и differential checks должны проходить.

Как выше, проверьте двухфайловый профиль в fixture и реальном wrapper, установите вместе с root-only backup и автоматическим rollback, проверьте bytes и live routes, только затем merge. Content deploy не устанавливает эти файлы.

> Примечание о границах исторического текста: после C3 были приняты E2 и F4. Актуальные сведения о CSP/HSTS, gzip и drift — в [инфраструктурном индексе](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/operational-acceptance.md).

**2026-12-12 МСК, этап HSTS 1:** production HTTPS теперь отправляет `max-age=604800` после успешного контролируемого продления сертификата. Без `includeSubDomains` и `preload`; HTTP/ACME без изменений. Наблюдать семь дней перед следующим согласованным увеличением. Полностью автономная выдача остаётся отдельным будущим наблюдением. См. [индекс эксплуатационной приёмки](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/operational-acceptance.ru.md).
