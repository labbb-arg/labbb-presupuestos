# F07 — Hosting decision and constraints (2026-12-10)

Owner intends to use a trusted friend's borrowed shared VPS in Germany for Labbb Presupuestos only. Other Labbb products and central administration are to use independently selected infrastructure in future. No access, installation, purchase or deployment authorized by this document.

Reported by server administrator, not independently verified:
- Ubuntu 24.04 LTS.
- Up to 50 GB allocated to this project; CPU/RAM shared, exact capacity not supplied.
- Docker not installed yet; administrator learning containers.
- Own domain allowed; owner will buy when appropriate.
- SSH access possible.
- Shared VPS.
- Administrator backs up own repositories/databases, not whole VPS; Labbb must arrange own backup.
- Migration allowed, including transfer to other VPS via console.

Direction: portable local development and CI; Node.js backend candidate, SQLite or PostgreSQL to be evaluated, avoid provider-specific dependencies. Support ordinary Linux deployment under isolated service user (systemd and existing reverse proxy, subject to admin consent) and optional container packaging; do not require Docker or change shared server configuration unilaterally. Dedicated least-privilege service account, separate data directory, credentials, TLS, firewall/reverse proxy coordination, rate limits and monitoring. Admin/root can access server metadata; customer quotation contents remain client-local by design, no claim of absolute isolation from malicious server operator. Domain, GitHub, credentials and encrypted off-server backups under Labbb control. Plan tested export/restore of licenses and migration, stable public origin for browser-local quotation storage, documented secrets recovery/rotation. No production customer data during development.

Open gates: actual CPU/RAM/load and available service limits; admin authorization for commercial workload and hosting provider terms; SSH privileges and deployment/reverse proxy ownership; data processing/privacy obligations and administrator access; independent backup destination and restore drills; availability and exit arrangement. No assumptions about free commercial SLA. No purchase or server changes now. Cloudflare remains alternative, not selected dependency.

F05/F06 residual gates remain. Owner functional review stays F09, visual design F10.
