# zolotoy.dev — историческое продление TLS и disaster recovery Selectel

[English](SELECTEL_TLS_RECOVERY.md) · **Русский**

> Исторический документ Caddy/lego. Действующий VPS использует Nginx и Certbot; legacy timer отключён. Для текущих операций см. [инфраструктурный Certbot/systemd runbook](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/certbot-systemd-recovery.ru.md) и [индекс приёмки](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/operational-acceptance.ru.md). Не применять старую процедуру на текущем VPS.

Это **справочник оператора**, не инструкция deploy или доказательство совпадения repo/live files. Не запускать renewal, не менять Caddy/systemd и не копировать private key просто из-за существования документа.

## Статус и происхождение

- Исторический production: Caddy Selectel, zolotoy.dev.
- Let's Encrypt issuer YE1.
- Validity **2026-10-18 13:29:39 UTC** – **2027-01-16 13:29:38 UTC**.
- Server evidence **2026-10-24**: zolotoy-dev-certificate.timer enabled/active, last **2026-10-24 15:45:15 UTC**, exit0/SUCCESS, next **2026-10-25 03:51:51 UTC**; lego Skip renewal, Certificate already installed. Earlier checks October22/23.
- **Первая actual automatic rotation не наблюдалась** тогда. Eligibility ~**2026-12-17** (30 дней до expiry), зависит client/clock. Исторический план — inspect December logs и новый cert local listener; Skip renewal недостаточно. Этот срок не актуальный Certbot gate.

### Source snapshot (не byte-verified с VPS)

Шесть source/test files **без правок** из closed superseded PR #15, commit `69088f519e0a8d7188512df67687968d82d0cd2b`.

| Reference | Intended installed file |
| --- | --- |
| `scripts/selectel-production/renew-certificate.sh` | `/usr/local/libexec/zolotoy-dev/renew-certificate` |
| `scripts/selectel-production/install-certificate.sh` | `/usr/local/libexec/zolotoy-dev/install-certificate` |
| `deploy/systemd/zolotoy-dev-certificate.service` | `/etc/systemd/system/zolotoy-dev-certificate.service` |
| `deploy/systemd/zolotoy-dev-certificate.timer` | `/etc/systemd/system/zolotoy-dev-certificate.timer` |
| `scripts/selectel-production/test_certificates.py` | Test fixture, not installed |
| `scripts/selectel-production/test_renewal.py` | Test fixture, not installed |

ExecStart/unit/lego logs/schedule match design, **не file identity**. Installed scripts may differ; read-only SHA-256 compare before authority. No private key/account/DNS API token/secret here. Live Caddyfile **not archived**: historical deploy/caddy/zolotoy-dev-production.caddy #15 may stale, not reintroduced. Separate VPS audit for current nonsecret redacted backup.

## Исторический read-only server audit

Authorized administrator, original Selectel (не восстанавливать legacy пути, если отсутствуют):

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

Exact PR branch source hashes:

```bash
sha256sum \
  scripts/selectel-production/renew-certificate.sh \
  scripts/selectel-production/install-certificate.sh \
  deploy/systemd/zolotoy-dev-certificate.service \
  deploy/systemd/zolotoy-dev-certificate.timer
```

Mismatch manual diff/review, not overwrite. Units comments/flags matter; live executable no .sh. Confirm next run, service success, cert not near expiry. Original December audit changed leaf fingerprint/notBefore, no deploy-hook failure, Caddy serves new cert local TLS. Never paste private keys/ACME JSON.

## Почему тогда требовался dedicated timer

Historical Caddy explicit PEM /etc/caddy/zolotoy-dev-tls/current/{fullchain,privkey}.pem; manual cert no Caddy ACME. Flow:

1. root-owned oneshot via zolotoy-dev-certificate.timer ~03:00/15:00, randomized delay up to1h.
2. lego5.5.2 existing account HTTP-01 webroot.
3. Installer validates chain/hostname/key correspondence/expiry/perms, immutable cert dirs, atomic current.
4. Caddy validate/force-reload only if changed, failed install rollback attempt/verify.

Oneshot inactive (dead) **between runs** normal. status0/SUCCESS with Skip renewal proves check, **not renewal/reload**.

## Offline regressions

Temp files/test certs/fake Caddy/lego, no Let's Encrypt/production:

```bash
python3 -B -m unittest discover -s scripts/selectel-production -p 'test_*.py' -v
```

Dedicated verify.yml step. No actual renew-certificate.sh/install-certificate.sh in CI: root-only on provisioned host.

## Recovery policy (историческая, отдельное разрешение)

1. Capture current nonsecret Caddy/config/units/binaries/checksums/lego --version. Encrypted cert/account backup and /etc/caddy/zolotoy-dev-tls/ outside GitHub; keep release/other sites untouched.
2. Replacement restore reviewed routes/TLS behavior; not old PR#15 Caddyfile blindly.
3. ACME credentials/private material only authorized protected backup, restrictive perms. If unavailable, separately approved issuance/reprovision; scripts cannot bootstrap missing account.
4. /var/lib/zolotoy-dev-acme private account/cert root-only separated from publicly readable HTTP-01 output. umask022 only public challenge.
5. Exact unit/script review/perms, install reviewed binaries root-owned, validate timer. Restart/forced renewal/issuance/reload/DNS **separate authorization** and rollback.
6. Verify local HTTPS and trusted browser leaf, timer logs; app deploy independent TLS.

Reference app publishing: [Selectel production](SELECTEL_PRODUCTION.ru.md).

**Scope:** original repo change archives source/tests, not VPS install/DNS/Caddy/renewal/assets.
