# Onboarding & Offboarding Playbook

Role-based access provisioning for new hires and a structured revocation process for departures. The goal: onboarding is never improvised and offboarding never leaves a stray credential.

Source of truth for role → platform mappings: `templates/access-matrix.csv`.

---

## New hire onboarding

### Before Day 1 (IT / Ops action)

- [ ] Confirm role with hiring manager — match to a row in `access-matrix.csv`
- [ ] Create Google Workspace account (`firstname.lastname@company.com`)
- [ ] Add to the correct Google Group(s) for that role (controls Shared Drive access)
- [ ] Set up NordPass Business account — assign to correct vault(s) for role
- [ ] Draft a welcome email with: first-day Slack link, NordPass invite, and IT contact

### Day 1 provisioning checklist

Work through each platform in the access matrix. For the new hire's role, provision at the level shown — no more.

| Platform | Where to provision | Notes |
|----------|--------------------|-------|
| Shopify Admin | Partners → Store → Users → Add staff | Set exact permissions per access matrix; no admin unless role requires it |
| Recharge | App → Team → Invite | Use role-appropriate level (owner/member/view-only) |
| Klaviyo | Settings → Users → Invite | Marketing roles get Manager; others get Viewer |
| NordPass | Admin Console → Users → Add | Assign to role vault; do not share personal vault |
| n8n | n8n instance → Settings → Users | Ops Engineer gets admin; others get viewer |
| Gorgias | Settings → Team → Add agent | CS Lead gets admin; others get agent |
| Hotjar | Organization → Members → Invite | Most roles: viewer |
| Shipstation | Account → Users → Add | Ops Manager gets admin; others get standard |
| Loom | Admin → Members → Add | All roles: creator (company licence covers it) |
| Google Workspace | Admin Console → Users (already created Day 0) | Confirm 2FA enrollment before granting access |
| Slack | Invite via link or Admin Console | Assign to correct channels for role |
| Retool | Settings → Members → Invite | Ops Engineer only; others get no access |

### Mandatory security steps (all roles)

- [ ] 2FA enrolled on Google Workspace before any other access is granted — block sign-in without it via Admin Console → Security → 2-Step Verification → Enforcement
- [ ] NordPass account activated and master password set — confirm via NordPass admin
- [ ] Company password policy reviewed with new hire: no reuse, NordPass for all shared credentials, no personal password managers for work accounts

### New Hire (first 30 days) restriction

For the first 30 days, apply the **New Hire** row from `access-matrix.csv` regardless of final role:
- Loom: read
- Google Workspace: read
- Slack: write
- Everything else: none

At the 30-day mark, upgrade to full role-level access after a brief check-in with the hiring manager.

### Handoff to new hire

Send a structured first-day message in Slack with:
```
Welcome! Here's your access summary:
- Google Workspace: firstname.lastname@company.com (check for 2FA prompt)
- NordPass: invite in your email — activate before anything else
- Slack: you're in — see pinned channels for team context
- [Platform list for their role with login URLs]

Anything missing or not working → DM me directly.
```

### Log the provisioning

Add a row to the access log (internal sheet or Linear ticket):

| Date | Name | Role | Platforms provisioned | Provisioned by | 2FA confirmed |
|------|------|------|----------------------|----------------|---------------|

---

## Offboarding

Speed matters here. The window between a resignation/termination and access revocation is the highest-risk period.

### Trigger

HR notifies IT/Ops of departure date as soon as it is known. Target: all access revoked within 2 hours of the person's last working moment (or immediately for involuntary terminations).

### Revocation order (priority — do these first)

1. **Google Workspace** — suspend account immediately (Admin Console → Users → Suspend). This invalidates Google OAuth tokens used by many other platforms.
2. **NordPass** — remove from team. Rotate any shared vault credentials the person had access to — treat all shared passwords they touched as compromised.
3. **Shopify Admin** — remove staff account
4. **Recharge** — remove team member
5. **n8n** — remove user (and rotate `N8N_WEBHOOK_SECRET` if they had admin access)

### Revocation checklist (all platforms)

Work through every platform in `access-matrix.csv`. Check the departed person's row — revoke anywhere they had `read`, `write`, or `admin`.

- [ ] Google Workspace — suspended; data transferred to manager
- [ ] NordPass — removed; shared vault credentials rotated
- [ ] Shopify Admin — staff account removed
- [ ] Recharge — user removed
- [ ] Klaviyo — user removed
- [ ] n8n — user removed
- [ ] Gorgias — agent removed
- [ ] Hotjar — member removed
- [ ] Shipstation — user removed
- [ ] Loom — member removed (seat freed)
- [ ] Slack — deactivated (Admin Console → Manage Members)
- [ ] Retool — member removed

### After revocation

- [ ] Update `saas-register.csv` — decrement `seats_used` for each platform
- [ ] Update `access-matrix.csv` if the role itself is being retired
- [ ] Transfer any owned automations, scripts, or n8n workflows to a new owner
- [ ] Add a row to the access log:

| Date | Name | Role | Platforms revoked | Revoked by | Credentials rotated |
|------|------|------|-------------------|------------|---------------------|

### Involuntary termination

Follow the same checklist but:
- Start with Google Workspace and NordPass **before** the person is notified
- Revoke all access simultaneously rather than sequentially — coordinate with HR on timing
- Do not transfer Slack messages or files until HR confirms it is appropriate
- Escalate to Owner/Director row in access matrix if you need emergency access to their accounts

---

## Quarterly access review

Every quarter, run an access audit across all platforms:

1. Export current user lists from each platform's admin panel
2. Compare against `access-matrix.csv` — flag anyone with access beyond their role level
3. Check `saas-register.csv` `seats_used` counts — reconcile against actual active users
4. Revoke any access for roles that no longer exist or contractors whose engagement ended
5. Confirm 2FA is enforced on all Google Workspace accounts (Admin Console → Reports → User activity → 2-Step Verification)

Document the review outcome in the access log with date, reviewer, and any changes made.
