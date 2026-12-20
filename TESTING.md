# Tests

See [the shared AgriSage testing guide](../Backend-Agrisage/TESTING.md).
This repository owns [its selection manifest](testing/plan.json). From `Capstone`:

```powershell
python Backend-Agrisage/scripts/testing/run.py --repo Farmer-Web
python Backend-Agrisage/scripts/testing/run.py --repo Farmer-Web --tier smoke
python Backend-Agrisage/scripts/testing/run.py --repo Farmer-Web --paths src/features/debt/DebtPage.tsx --plan
```

Default is Targeted Regression. Full has 15 Web scripts. CI owns its dependency
lock (Playwright 1.65.2), runs lint/build once, then Smoke followed by distinct
affected scripts. It reads the same area/dependency rules in `testing/plan.json`
as the workspace runner. Deleted/renamed paths and the PR merge base are included;
unknown/shared changes widen coverage. All browser URLs are forced to loopback.
It does not require a sibling Backend checkout or a Vercel deployment.

```powershell
# Standalone checkout: inspect selection without executing prior valid tests.
node testing/ci.mjs --paths src/features/debt/DebtPage.tsx
# CI obtains its base from CI_BASE_SHA, set from the event by the workflow.
node testing/ci.mjs --run
node --test testing/ci.test.mjs
```

Results go to ignored `test-results/ci.json`; failing output also appears in the
job log. Workflow timeout and cancellation avoid retaining obsolete runs. The
workflow remains Local until separately authorized for publication.
`npm run build` already runs TypeScript before Vite; do not run the same type-check
twice. Browser fixtures and simulated providers do not certify real payments,
Supabase or Dev.
