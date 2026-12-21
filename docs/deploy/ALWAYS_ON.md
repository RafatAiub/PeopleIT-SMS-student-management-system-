# Keeping production fast on Render's free plan

Owner decision (2026-12-21): production stays on Render's **free** plan. This page covers how to keep it awake, the free-hours trap, a speed problem found on 2026-12-21, and how to get data back.

## 1. What we measured (2026-12-21, from Bangladesh)

| Check | Result | Meaning |
|---|---|---|
| First request after a quiet spell (`/health`) | **42.5 s** | The server was asleep. The first visitor waited 42 seconds. |
| `/health` once awake | ~0.1 s | Normal. |
| `/ready` once awake (database `SELECT 1` + Redis ping, in parallel) | ~0.29 s | **~190 ms slower than `/health`.** In one region this should be 2–10 ms. |

The ~190 ms means the server is far from the database (Neon, `us-east-2`) or from Redis (Upstash). Every page runs several queries one after another, so a page can lose half a second or more to this alone. **Fixing the region is the biggest speed win left, bigger than the paid plan.**

## 2. Keep it awake (free uptime monitor), 5 minutes of setup

Render's free server sleeps after 15 minutes without requests. A monitor that calls `/health` every 5 minutes keeps it awake and emails you when the site is down.

1. Sign up at **uptimerobot.com** (free plan, 50 monitors, 5-minute checks).
2. **Add New Monitor** → type **HTTP(s)**.
   - Friendly name: `PeopleNIT production API`
   - URL: `https://peoplenit-sms-prod.onrender.com/health`
   - Interval: **5 minutes**
3. Alert contact: your email. Save.
4. Optional second monitor for the website: `https://school.takesolutiontoday.com/` (5 minutes).

`/health` does no database work, so these pings cost nothing in speed or database hours.

**Why not GitHub Actions?** Scheduled runs are often 10–30 minutes late (the server would still sleep), and on a private repo a 5-minute schedule uses ~8,600 of the 2,000 free minutes a month.

## 3. The 750-hour trap (check this now)

Render gives **750 free server-hours per workspace per month**. Production awake around the clock uses ~744 hours.

- If the **test server** (`peoplenit-sms`) is in the **same Render workspace**, the two together run past 750 near the end of the month, and Render **suspends every free service in that workspace, production included**, until the 1st.
- Fix (pick one): move the test server to a separate Render workspace, or **suspend it** when you are not testing (Render → `peoplenit-sms` → Settings → Suspend), or remove it.
- Check: Render → your workspace → **Billing → Free usage** shows hours used this month.

## 4. Fix the region (the ~190 ms)

Look up three regions:
- Render → `peoplenit-sms-prod` → **Settings → Region** (e.g. Oregon, Ohio, Virginia, Frankfurt, Singapore).
- Neon → project → **Settings** (production is `us-east-2`, Ohio).
- Upstash → database → **Details → Region**.

| If Render is… | Do this |
|---|---|
| **Ohio (us-east-2)** or Virginia | Check Upstash; it is the far one. Create a new Upstash Redis in `us-east-1`/`us-east-2`, update `REDIS_URL` on Render (Redis holds only queues and rate limits, so a fresh one loses nothing important). |
| Oregon, Frankfurt or Singapore | Render cannot move a service's region. Create a new free web service in **Ohio** from the same repo and branch `main`, copy every environment variable, test it, then point the frontend's `VITE_API_URL` (Vercel) and `ALLOWED_ORIGINS`/`APP_URL` at it. Keep the old one suspended for a week as a fallback. |

Moving the **database** instead (to Singapore, closer to Bangladesh) is a bigger job (dump, restore, downtime window). Do it only after the server and database are side by side and you still want more speed.

Re-measure after any change:
```
for i in 1 2 3 4 5; do curl -s -o /dev/null -w "health %{time_starttransfer}\n" https://peoplenit-sms-prod.onrender.com/health; curl -s -o /dev/null -w "ready  %{time_starttransfer}\n" https://peoplenit-sms-prod.onrender.com/ready; done
```
Goal: `ready` within ~30 ms of `health`.

## 5. Not losing data

- **Where data lives:** school records live in Neon, so a Render restart or suspension loses none of them.
- **Uploaded files: check this.** The file-upload module (T16: documents, attachments) defaults to `STORAGE_PROVIDER=local`, i.e. Render's own disk. On the free plan that disk is **wiped on every restart, deploy and sleep**, so every uploaded file would vanish. In Render → `peoplenit-sms-prod` → Environment, `STORAGE_PROVIDER` must be `s3`, pointing at a bucket. Cloudflare R2 is free up to 10 GB, with no egress fees. Set `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_PUBLIC_BASE_URL` to real values only; a placeholder `S3_PUBLIC_BASE_URL` crashed a boot before. Do this before schools start uploading.
- **Neon restore:** Neon keeps history for a restore window (free plan: short, check Neon → project → **Settings → Storage / History retention**). Within it you can make a branch of the database as it was at any moment.
- **Restore drill (do once a month, 10 minutes):**
  1. Neon → **Branches → Create branch** → "from a point in time" → pick 1 hour ago.
  2. Open the branch's SQL editor: `select count(*) from "Student"; select count(*) from "Payment";` and compare with production.
  3. Delete the branch.
- **Offline copy (recommended weekly):** each school can download its own data from **Data export**. For a full copy, run `pg_dump` with the Neon connection string from your own PC and keep the file encrypted (it contains every school's personal data). Never put it in GitHub.
- **Migrations:** every schema change is additive (new tables and columns only), and the server runs `prisma migrate deploy` on start.
