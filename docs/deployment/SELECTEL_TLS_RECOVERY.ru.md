# zolotoy.dev — продление TLS и аварийное восстановление Selectel

[English](SELECTEL_TLS_RECOVERY.md) · **Русский**

> Исторический документ Caddy/lego. Действующий VPS использует Nginx и Certbot; legacy timer отключён. Для текущих операций см. [инфраструктурный Certbot/systemd runbook](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/certbot-systemd-recovery.ru.md) и [индекс приёмки](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/operational-acceptance.ru.md). Не применять старую процедуру на текущем VPS.

Это **справочник оператора**, а не инструкция развёртывания или доказательство совпадения файла репозитория с установленным на VPS. **Не** запускай продление сертификата, не меняй Caddy, не заменяй unit `systemd` и не копируй приватный ключ лишь потому, что этот документ существует.

## Статус и происхождение

- Production на момент наблюдения: `zolotoy.dev` обслуживается Caddy на VPS Selectel.
- Источник сертификата: Let's Encrypt, issuer `YE1`, для `zolotoy.dev`.
- Наблюдавшийся срок действия: **2026-10-18 13:29:39 UTC** — **2027-01-16 13:29:38 UTC**.
- Свидетельства реального сервера, **2026-10-24**:
  - `zolotoy-dev-certificate.timer` сообщал `enabled` и `active`.
  - Последний запуск: **2026-10-24 15:45:15 UTC**, exit `0/SUCCESS`.
  - Следующий запланированный запуск: **2026-10-25 03:51:51 UTC**.
  - `lego` записал **Skip renewal**, поскольку сертификат ещё действовал; установщик записал `Certificate already installed`.
  - Более ранние успешные проверки видны 2026-10-22 и 2026-10-23.
- **Первая реальная автоматическая ротация сертификата ещё не наблюдалась** на момент исходного документа. Следующее ожидаемое право на продление — примерно **2026-12-17** (за 30 дней до истечения), в зависимости от ACME-клиента и часов. Изучи декабрьские журналы и проверь, что новый сертификат действительно достигает локального HTTPS listener. Успешный "Skip renewal" — недостаточное доказательство завершённой ротации.

### Снимок исходных файлов (побайтно с VPS ещё не проверен)

Шесть указанных ниже исходных/тестовых файлов скопированы **без редактирования** из закрытого заменённого PR #15, исходный commit `69088f519e0a8d7188512df67687968d82d0cd2b`.

| Справочный файл репозитория | Предполагаемый установленный файл VPS |
| --- | --- |
| `scripts/selectel-production/renew-certificate.sh` | `/usr/local/libexec/zolotoy-dev/renew-certificate` |
| `scripts/selectel-production/install-certificate.sh` | `/usr/local/libexec/zolotoy-dev/install-certificate` |
| `deploy/systemd/zolotoy-dev-certificate.service` | `/etc/systemd/system/zolotoy-dev-certificate.service` |
| `deploy/systemd/zolotoy-dev-certificate.timer` | `/etc/systemd/system/zolotoy-dev-certificate.timer` |
| `scripts/selectel-production/test_certificates.py` | Только тестовый fixture (не установлен) |
| `scripts/selectel-production/test_renewal.py` | Только тестовый fixture (не установлен) |

`ExecStart` сервиса, имя unit, сообщения журнала `lego` и расписание соответствуют историческому дизайну; **это не устанавливает идентичность файлов**. Установленные unit и скрипты могли быть обновлены после PR #15. Прежде чем считать снимок авторитетной копией восстановления, необходимо read-only сравнение SHA-256 с действующими файлами. Приватные ключи, данные ACME-аккаунта, DNS API token и секреты сервера в репозитории не хранятся.

**Действующий на момент исходного документа production Caddyfile здесь не архивирован**: исторический `deploy/caddy/zolotoy-dev-production.caddy` из #15 может быть устаревшим относительно production-маршрутизации и намеренно **не** был возвращён. Получи актуальную несекретную конфигурацию Caddy во время отдельного аудита VPS и сохрани как проверенную резервную копию с надлежащим редактированием чувствительных данных.

## Read-only аудит сервера (безопасен для повторения в историческом окружении)

Выполняй на аутентифицированном VPS Selectel как уполномоченный администратор:

```bash
systemctl is-enabled zolotoy-dev-certificate.timer
systemctl is-active zolotoy-dev-certificate.timer
systemctl list-timers --all zolotoy-dev-certificate.timer
systemctl status zolotoy-dev-certificate.service --no-pager -l
journalctl -u zolotoy-dev-certificate.service --since '2026-12-16' --no-pager -l

openssl x509 -in /etc/caddy/zolotoy-dev-tls/current/fullchain.pem \
  -noout -dates -issuer -subject -fingerprint -sha256

# Only public configuration and checksums: never output certificate private keys.
systemctl cat zolotoy-dev-certificate.service
systemctl cat zolotoy-dev-certificate.timer
for p in \
  /usr/local/libexec/zolotoy-dev/renew-certificate \
  /usr/local/libexec/zolotoy-dev/install-certificate \
  /etc/systemd/system/zolotoy-dev-certificate.service \
  /etc/systemd/system/zolotoy-dev-certificate.timer
do
  if test -f "$p"; then sha256sum "$p"; else printf 'MISSING %s\n' "$p"; fi
done
```

В checked-out копии **именно этой PR-ветки** вычисли соответствующие хеши исходников для сравнения с четырьмя установленными файлами скриптов/unit:

```bash
sha256sum \
  scripts/selectel-production/renew-certificate.sh \
  scripts/selectel-production/install-certificate.sh \
  deploy/systemd/zolotoy-dev-certificate.service \
  deploy/systemd/zolotoy-dev-certificate.timer
```

Несовпадающий хеш требует **ручного diff/review**, а не автоматической перезаписи. Unit могут различаться безобидными комментариями или важными флагами команд; и те и другие нужно проверить. Обрати внимание, что действующий сервис ссылается на **установленный исполняемый файл** без расширения `.sh`.

Подтверди, что `systemctl` показывает следующий запуск, сервис завершился успешно, а локальный сертификат не близок к истечению. Для декабрьского аудита дополнительно проверь изменившийся fingerprint leaf/new `notBefore`, отсутствие сбоя deploy hook и то, что Caddy обслуживает новый сертификат в локальном TLS-запросе. Никогда не вставляй содержимое приватного ключа или JSON ACME-аккаунта в тикет или чат.

## Почему этому сертификату требовался отдельный timer

Историческая production-конфигурация Caddy явно выбирала PEM-файлы в `/etc/caddy/zolotoy-dev-tls/current/{fullchain,privkey}.pem`. При заданном вручную сертификате Caddy не управляет его ACME-продлением. Спроектированный процесс:

1. `zolotoy-dev-certificate.timer` вызывает принадлежащий root сервис `oneshot` примерно дважды в день (03:00 и 15:00 со случайной задержкой до 1 часа).
2. Закреплённая версия `lego 5.5.2` использует существующий ACME-аккаунт и webroot HTTP-01 challenge.
3. Установщик проверяет полную цепочку, hostname, соответствие приватного ключа, срок действия и права файлов, подготавливает неизменяемые каталоги сертификатов и атомарно переключает симлинк `current`.
4. Caddy проверяется и принудительно перезагружается только при изменении установленного сертификата. Неуспешная установка предусматривает попытку отката и проверки.

Состояние автоматического сервиса `oneshot` — `inactive (dead)` **между запусками** — нормально. Сервис с `status=0/SUCCESS` при `Skip renewal` подтверждает работу запланированной проверки, **но не** успешное реальное продление и reload Caddy.

## Офлайн-регрессионные тесты

Исходные тесты используют временные файлы, тестовые сертификаты и фиктивную команду Caddy/lego. Они не обращаются к Let's Encrypt или production-серверу:

```bash
python3 -B -m unittest discover -s scripts/selectel-production -p 'test_*.py' -v
```

Это также отдельный шаг в `.github/workflows/verify.yml`. Избегай запуска реальных `renew-certificate.sh` или `install-certificate.sh` в CI: оба — операционные программы только для root на уже подготовленном сервере.

## Политика восстановления (под контролем администратора, не автоматизирована этим PR)

1. Зафиксируй и проверь текущую **несекретную** конфигурацию Caddy, текущие unit `systemd`, точные бинарники, контрольные суммы и `lego --version`. Сохрани локальную зашифрованную резервную копию сертификата/аккаунта VPS и существующее дерево `/etc/caddy/zolotoy-dev-tls/` **вне GitHub**. Не затрагивай работающий релиз приложения и посторонние сайты.
2. На заменяющем хосте сначала восстанови проверенные маршруты приложения и TLS-поведение Caddy из отдельно проверенной копии. Не применяй вслепую старый production Caddyfile PR #15.
3. Восстанавливай ACME credentials/приватные материалы сертификата **только** из авторизованной защищённой копии с ограничительными правами. Если они недоступны, выполни отдельно одобренную процедуру выдачи/reprovisioning — два архивированных скрипта не могут bootstrap отсутствующий ACME-аккаунт.
4. Подтверди правильное разделение `/var/lib/zolotoy-dev-acme` и HTTP-01 webroot: приватное состояние аккаунта и сертификата должно быть доступно только root; challenge path должен быть публично читаем Caddy. Исходные скрипты намеренно ограничивают `umask 022` только публичным выводом challenge.
5. После проверки точных различий скриптов/unit и прав установи проверенные бинарники в принадлежащие root назначения, затем проверь настроенный timer. Любой restart, принудительное продление, ACME-выдача, TLS reload или DNS-операция требует **отдельной авторизации изменения** и плана отката.
6. Проверь актуальный локальный HTTPS и доверенный leaf-сертификат, видимый браузеру, затем изучи журналы timer. Развёртывание production-сборки не зависит от продления сертификата.

Справочник публикации релизов приложения (не TLS): [Selectel production deployment](SELECTEL_PRODUCTION.ru.md).

**Scope:** это изменение репозитория архивирует только исходные материалы и тесты. Оно не устанавливает файлы VPS, не затрагивает Cloudflare DNS, не меняет Caddy, не инициирует продление сертификата и не публикует production assets.
