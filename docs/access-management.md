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

## Provisioning checklist (new hire / role change)

1. **Confirm role** with line manager before creating any accounts.
2. For each platform where the role has `read`/`write`/`admin`:
   - Create account using the company email (`@yourcompany.com`).
   - Set access level to the matrix default — never higher without written approval.
   - Add to the relevant team/group, not as an individual licence where possible (reduces waste).
3. **2FA**: enforce on first login for every platform that supports it. Platforms with admin-level enforcement: Shopify, Google Workspace, NordPass.
4. Add the new hire to the **NordPass shared vault** only after 2FA is active.
5. Update `seats_used` in the SaaS register sheet within 24 hours.
6. Send the new hire a welcome note with links to each tool and the IT contact for access issues.

---

## Offboarding checklist

Complete within **2 hours** of the employee's last working moment.

- [ ] Suspend (do not delete) Google Workspace account — preserves email history.
- [ ] Revoke Shopify staff access.
- [ ] Remove from Recharge, Klaviyo, Gorgias, Shipstation, n8n, Retool.
- [ ] Remove from NordPass shared vault and rotate any credentials the person had admin access to.
- [ ] Revoke Slack and Loom accounts.
- [ ] Reassign any owned automations/flows to their line manager.
- [ ] Update `seats_used` in the SaaS register.
- [ ] Confirm with line manager that handover is complete before closing the checklist.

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
