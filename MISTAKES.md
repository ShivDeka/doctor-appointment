# Mistakes & Fixes Log

Real issues encountered while building **CarePoint** and how each one was diagnosed and resolved:

1. **Confused Cognito Quick Setup (`react-oidc-context`) with Direct Custom Login (`aws-amplify`)**
   - **What happened:** AWS Cognito's React quick-start guide suggested `react-oidc-context` with a Hosted UI redirect, which would bypass our custom `Login.tsx` page and required CloudFront callback URLs.
   - **Fix:** Used `aws-amplify/auth` (`signIn`, `signUp`, `confirmSignUp`, `resetPassword`, `fetchAuthSession`) directly with our User Pool ID and App Client ID (`ALLOW_USER_SRP_AUTH`, no client secret) so our custom UI, email OTP verification, and Cognito Groups (`patient`, `doctor`, `admin`) all work natively.

2. **Vite Dev Server Did Not Pick Up `.env` Updates**
   - **What happened:** After adding `VITE_API_BASE_URL` to `.env`, the app still displayed *"Backend API is not connected yet. Add VITE_API_BASE_URL to .env first."*
   - **Fix:** Vite reads `.env` only on startup. Stopping `npm run dev` (`Ctrl+C`), restarting it, and hard-refreshing the browser loaded the API URL.

3. **API Gateway CORS Headers Entered as One Combined Chip**
   - **What happened:** Every browser request from `Dashboard` and `AddEdit` failed with `Failed to fetch`. Running `curl.exe -i -X OPTIONS ...` showed `204 No Content` with no `access-control-allow-origin` headers because `content-type, authorization` had been added as a single combined chip in API Gateway's CORS settings.
   - **Fix:** Removed the combined chip in **API Gateway → Develop → CORS**, added `content-type` and `authorization` as two separate header chips, saved, deployed the `$default` stage, and verified `access-control-allow-origin: *` with `curl.exe`.

4. **AWS Lambda Console "Event Functions" vs "Web Functions"**
   - **What happened:** The updated AWS Lambda console separates **Event Functions** and **Web Functions (New)**, making it unclear which to choose for an API Gateway handler.
   - **Fix:** Chose **Event Functions** (the standard `handler(event)` Lambda runtime) for `index.mjs`, since **Web Functions** targets standalone HTML servers rather than API Gateway proxy integrations.

5. **Windows OneDrive `EBUSY` Lock on `@vitejs/devtools`**
   - **What happened:** Running `npm run dev` inside a OneDrive-synced folder threw `EBUSY: resource busy or locked, unlink '...\.vite\devtools\inspect\payloads.bin'`.
   - **Fix:** Disabled the Vite DevTools inspect plugin (`devtools: { enabled: false }`) in `vite.config.ts` so `npm run dev` starts reliably without file-lock conflicts.

6. **Preventing Double-Booking Race Conditions in DynamoDB**
   - **What happened:** Checking if a slot exists with a read (`GetCommand`/`ScanCommand`) before writing (`PutCommand`) is unsafe if two patients book the same slot simultaneously.
   - **Fix:** Used a DynamoDB `TransactWriteCommand` that writes both the appointment record and a unique slot lock key (`SLOT#<doctor>#<date>#<slot>`) with `ConditionExpression: "attribute_not_exists(pk)"`, returning HTTP `409` `"Slot Not Available"` on conflict and releasing the lock transactionally on cancellation, deletion, or reschedule.
