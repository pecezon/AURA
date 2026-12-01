# AURA — Live Defense, Local Multi-Role Testing & IaC Demo Runbook

Everything on `main` is deployed and verified live on Microsoft Azure:
- **Frontend (Azure Container Apps):** `https://aura-frontend.politesea-f627dee6.westus.azurecontainerapps.io`
- **Backend API (Azure Container Apps):** `https://aura-backend.politesea-f627dee6.westus.azurecontainerapps.io`
- **GitHub Actions CI/CD:** `https://github.com/pecezon/AURA/actions`

---

## 1. 20–25 Minute Live Code & Security Defense Schedule

Pair **VS Code CodeTour** (`.tours/security-walkthrough.tour`) with the local interactive architecture map (`aura-security-explorer.html`) or CodeCanvas:

| Time | Segment | Files / Tools to Show |
| --- | --- | --- |
| **0–4 min** | Architecture & Frontend Auth | Open `aura-security-explorer.html` for a 60s overview, then run CodeTour Steps 1–4 (`main.tsx` → `supabase.ts` → `authGuard.ts` → `api.ts`). Key takeaway: *UI route guards are UX only; security is enforced on the Express backend.* |
| **4–9 min** | HTTP Perimeter, CORS & Rate Limit | CodeTour Steps 5–6 (`app.ts`, `auth.middleware.ts`). Run live `curl` commands #1–#3 against Azure Prod (`/health` Helmet headers, `403` blocked CORS, `401` + `RateLimit-*` headers). |
| **9–15 min** | SuperAdmin, RBAC, IDOR, R1–R4 & Blob Storage | CodeTour Steps 7–14 (`requireSuperAdmin.ts`, `profile.routes.ts`, `enrollment.routes.ts`, `simuAttempt.service.ts`, `storage.service.ts`, `error.middleware.ts`, `security.integration.test.ts`). Run live `curl` #4–#8 (`200` ADMIN vs `403` EMPLOYEE) + run `npm test` live (**45/45 green**). |
| **15–20 min** | Docker No-Root, Terraform IaC (4 Services) & Seed | CodeTour Steps 15–16 (`backend/Dockerfile`, `terraform/*.tf`, `backend/prisma/seed.ts`). Highlight the 4 Azure services (`frontend`, `backend`, `postgres`, `storage`) + ACR + Log Analytics (30 d). |
| **20–25 min** | Passwordless OIDC CI/CD, Azure Portal & Roadmap | CodeTour Step 17 (`deploy.yml`). Show green GitHub Actions run (`46469509997`), rejected negative `test-oidc` run, live Dependabot PRs (C6 triage evidence), Azure Portal blades (Resource Group, Container Apps, Postgres SSL/backups, Key Vault RBAC), and honest P1/P2 future roadmap. |

---

## 2. Live Production Verification Commands (`curl`)

Run these directly against Azure production during your defense (replace tokens from browser DevTools → `Local Storage → sb-wreyeflwqcinjxsuhpuf-auth-token → access_token`):

```bash
export API="https://aura-backend.politesea-f627dee6.westus.azurecontainerapps.io"
export FRONT="https://aura-frontend.politesea-f627dee6.westus.azurecontainerapps.io"
export EMP_TOKEN="<employee-jwt>"
export ADMIN_TOKEN="<admin-jwt>"
export OTHER_ID="<another-user-uuid>"

# 1. Public health + Helmet security headers (no X-Powered-By)
curl -sI "$API/health"

# 2. CORS allowed for real Azure frontend -> HTTP 200
curl -sI -H "Origin: $FRONT" "$API/health" | grep -iE "^HTTP/|access-control-allow-origin"

# 3. CORS blocked for attacker origin -> HTTP 403
curl -i -H "Origin: https://evil-attacker.example.com" "$API/health"

# 4. Unauthenticated API request -> HTTP 401 + RateLimit headers (300/15m)
curl -i "$API/api/profile/all"

# 5. RBAC block: EMPLOYEE cannot list all worker PII -> HTTP 403
curl -i -H "Authorization: Bearer $EMP_TOKEN" "$API/api/profile/all"

# 6. RBAC allow: ADMIN / SUPERVISOR can list profiles -> HTTP 200
curl -s -o /dev/null -w "ADMIN /api/profile/all -> HTTP %{http_code}\n" \
  -H "Authorization: Bearer $ADMIN_TOKEN" "$API/api/profile/all"

# 7. IDOR block: EMPLOYEE cannot read another worker's enrollments -> HTTP 403
curl -i -H "Authorization: Bearer $EMP_TOKEN" "$API/api/enrollments/$OTHER_ID"

# 8. RBAC block: EMPLOYEE cannot create courses -> HTTP 403
curl -i -X POST -H "Authorization: Bearer $EMP_TOKEN" \
  -H "Content-Type: application/json" -d '{"title":"Unauthorized Course"}' \
  "$API/api/courses/create-course"

# 9. SuperAdmin block: non-SuperAdmin -> HTTP 403 + [SECURITY ALERT] in Azure Log Analytics
curl -i -H "Authorization: Bearer $EMP_TOKEN" "$API/api/superadmin/users"

# 10. Automated security & unit test suite (45/45 tests: 401, 403, 409, R1-R4, MIME/Path Traversal)
# From the repository root:
cd backend && npm test \
  src/test/security.integration.test.ts \
  src/test/storage.service.test.ts \
  src/test/superadmin.unit.test.ts \
  src/test/profile.service.test.ts \
  src/test/scoring.service.test.ts \
  src/test/simulation-validation.test.ts
```

---

## 3. Local Full-Stack Multi-Role Testing

Use this anytime you want to test `EMPLOYEE`, `SUPERVISOR`, `ADMIN`, and `SuperAdmin` flows locally before presenting:

```bash
# 1. Start local PostgreSQL 16 (from the repository root)
docker compose up -d postgres

# 2. Configure local .env files from templates (never commit .env!)
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
# Fill SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY in backend/.env
# Fill VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY in frontend/.env
# Set SUPERADMIN_EMAIL=<your-email> (backend) and VITE_SUPERADMIN_EMAIL=<your-email> (frontend)

# 3. Apply migrations & run idempotent Sempra course seed
cd backend
npx prisma migrate deploy
npm run seed          # Safe to run repeatedly — skips existing courses
npm run dev           # Backend on http://localhost:4000
```

In a second terminal (from the repository root):
```bash
cd frontend
npm run dev           # Frontend on http://localhost:5173
```

**Multi-Role Verification:**
1. Sign in with your `SUPERADMIN_EMAIL` Google account → opens `/superadmin-dashboard`.
2. Sign in with a second Google account in Incognito → auto-provisioned as `EMPLOYEE`.
3. Promote/demote the second account (`EMPLOYEE` ↔ `SUPERVISOR` ↔ `ADMIN`) in SuperAdmin Dashboard and observe `[AUDIT - ROLE_CHANGE]` logs in real time.

---

## 4. Live Terraform IaC Rebuild & Seed Procedure (If Requested)

Because `.github/workflows/deploy.yml` dynamically resolves live Container App FQDNs (`az containerapp show`) and syncs `FRONTEND_URL` + `azure-storage-conn`, a full tear-down and rebuild works end-to-end:

```bash
# 1. Recreate all 4 Azure services + ACR + Log Analytics via Terraform (from the repository root)
cd terraform
terraform destroy -auto-approve
terraform apply -auto-approve

# 2. Trigger GitHub Actions CD to build/push fresh images with the new dynamic URLs
gh workflow run deploy.yml --repo pecezon/AURA --ref main

# 3. Migrations apply automatically: the backend runs `prisma migrate deploy` on startup
#    (RUN_MIGRATIONS=true) from inside Azure, so no firewall opening is needed for schema changes.

# 4. (Optional) Seed the fresh DB from your laptop: temporarily open the firewall, seed, then close it again
cd ../terraform && terraform apply -var allow_dev_firewall=true
cd ../backend
DATABASE_URL="$(az keyvault secret show --vault-name <kv-aura-xxxxx> --name database-url --query value -o tsv)" npm run seed
cd ../terraform && terraform apply   # allow_dev_firewall=false again
```

> New schema changes: create them locally with `npx prisma migrate dev --name <change>` and commit the
> generated folder under `backend/prisma/migrations/`. Never use `prisma db push` against Azure — it skips
> migration history, and the next startup migration would fail.
