# Access Management

Covers provisioning, offboarding, 2FA enforcement, and quarterly review for all platforms in the SaaS register.

## Access levels

| Level | Meaning |
|-------|---------|
| `none` | No account — do not create one |
| `read` | View-only access |
| `write` | Can create/edit but not administer the platform |
| `admin` | Full platform administration including billing and user management |

See [`/templates/access-matrix.csv`](../templates/access-matrix.csv) for role-by-platform defaults.

---

## Provisioning and offboarding

For the full step-by-step playbook — Day 0/Day 1 checklists, platform-by-platform provisioning, offboarding revocation order, and involuntary termination handling — see [`docs/onboarding-offboarding.md`](./onboarding-offboarding.md).

Summary of key rules:
- Never provision above the access-matrix default without written approval from the line manager
- 2FA must be confirmed active before adding anyone to the NordPass shared vault
- Offboarding: suspend Google Workspace and remove from NordPass **first** (these revoke OAuth tokens for many other platforms); complete all others within 2 hours
- Update `seats_used` in `saas-register.csv` within 24 hours of any change

---

## 2FA policy

| Requirement | Platforms |
|-------------|-----------|
| **Mandatory — admin-enforced** | Google Workspace, Shopify, NordPass |
| **Mandatory — honour-system (no admin enforcement)** | Recharge, Klaviyo, Gorgias, Slack, Loom |
| **Recommended** | Hotjar, Shipstation, n8n, Retool |

Any `admin`-level user on any platform must use 2FA — no exceptions. Use NordPass (TOTP) or a hardware key.

---

## Quarterly access review

Run at the start of each quarter (Jan, Apr, Jul, Oct):

1. Export user lists from each platform.
2. Cross-reference with current employee list from HR.
3. For any account that no longer maps to an active employee: **revoke immediately**.
4. For any account where the access level exceeds the matrix default: obtain written justification or downgrade.
5. Check `seats_used` vs `seats` in the SaaS register — flag under-utilised licences (< 60%) for renewal renegotiation.
6. Update the access matrix if any role definitions have changed.
7. Record completion date and reviewer in `docs/script-inventory.md`.
