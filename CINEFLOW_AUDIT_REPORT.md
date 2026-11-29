# CineFlow — Complete Application Audit & Feature Inventory

**Author / Role:** Principal Software Architect, Full-Stack Lead & Systems Security Auditor  
**System Evaluated:** CineFlow Agency Management Platform (v2.0 / v3.2 Release)  
**Codebase Working Directory:** `e:\Coding\Project\Editing agency management v2`  
**Live Production URL:** https://editing-agency-v2.onrender.com/  
**Evaluation Scope:** Codebase inspection, API validation, database schema analysis, and security verification.

---

## 1. Executive Summary

CineFlow is an enterprise-grade agency management platform engineered primarily for high-velocity video editing agencies and creative production studios. The application bridges three primary user roles (**Admin / Agency Leadership**, **Video Editors / Freelancers**, and **Clients / Content Creators**) while strictly isolating the communication, financial margins, and identities between Clients and Editors.

The application is architected as an event-driven **Single Page Application (SPA)** backed by a **Node.js/Express REST API** with a **dual-engine relational database layer** (MySQL 8.0+ in production with automatic failover to embedded SQLite).

### System Maturity Verdict
- **Core Video Production Lifecycle:** **Production-Ready (90% Maturity)**. Project quoting, counter-proposals, assignment acceptance, cut submissions, client delivery reviews, revision loops, advance payments, and UTR verification are fully implemented with backend sanitization and verified via a 99-test automated test suite.
- **Showcase & Creative Portfolio:** **Production-Ready (85% Maturity)**. Editor portfolio submissions, Admin moderation queues, unified client video discovery, category/style filtering, in-app video playback, and "Request Similar Editing" inquiry routing are working end-to-end.
- **Financial Accounting & Margins:** **Advanced (80% Maturity)**. Multi-currency (USD & INR) ledger, client price vs. editor payout tracking, penalty deductions, and multi-period P&L (1D, 7D, 30D, 1Y, 3Y, All Time) are implemented.
- **Non-Video Digital Services:** **Not Present (0% Maturity)**. Web development, graphic design, thumbnail packages, social media management, and SEO have no dedicated data models, forms, or specialized pipelines.
- **Enterprise Operations & CRM:** **Partially Implemented (25% Maturity)**. Invoicing generation (PDFs), automatic client contracts/NDAs, recurring monthly retainers, and time-stamped video comments are absent.

---

## 2. Current Technology Stack & Communication Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        CLIENT / USER BROWSER                           │
│  - Vanilla ES6+ Modular SPA (State, API, Modal, Toast)                 │
│  - Dual-Theme CSS System (Light / Jet Black Studio Dark Mode v3.2)     │
│  - Lucide Icons (CDN) & HTML5 Video / Embed Player (YouTube/Vimeo)     │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ HTTPS / REST JSON + Bearer JWT
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                     EXPRESS BACKEND (Node.js)                          │
│  - Entrypoint: server.js -> src/app.js                                 │
│  - Middleware: Helmet, CORS, Cookie-Parser, Rate-Limiters              │
│  - Security: JWT Authentication + Role Authorization (requireRole)     │
│  - Data Sanitization: sanitizer.js (Strict role-based field filtering) │
└──────────────────┬───────────────────────────────┬─────────────────────┘
                   │ SQL Queries                   │ HTTP / Subprocess
                   ▼                               ▼
┌──────────────────────────────────────┐  ┌──────────────────────────────┐
│       UNIVERSAL RELATIONAL DB        │  │     VIDEO INSPECTOR MICRO    │
│  Primary: MySQL 8.0+ Pool (mysql2)   │  │  FastAPI / Python (OpenCV,   │
│  Fallback: SQLite (native / wasm)    │  │  FFmpeg, keyframes, codecs)  │
└──────────────────────────────────────┘  └──────────────────────────────┘
```

### Stack Breakdown

| Component | Technology | File Origin / Path | Configuration Notes |
| :--- | :--- | :--- | :--- |
| **Frontend Runtime** | Vanilla ES6+ SPA | `public/js/app.js` | Zero external framework overhead; hash-based routing (`#overview`, `#projects`, `#showcase`, etc.) |
| **Frontend Styling** | Custom CSS3 System | `public/css/styles.css` | CSS Custom Properties, dual-theme (`[data-theme="dark"]` jet black `#000000` / `#111113`), zero CSS library dependencies |
| **Backend Framework** | Node.js (v20–26) / Express 5 | `src/app.js`, `server.js` | Express 5.3.0, modular controllers and Express Routers |
| **Authentication** | JWT (JSON Web Tokens) | `src/middleware/auth.js` | HS256 algorithm, 7-day expiration, checks user `ACTIVE` status in DB on every request |
| **Password Security** | BcryptJS | `src/controllers/authController.js` | 10 salt rounds |
| **Database (Primary)** | MySQL 8.0+ Relational | `schema.sql`, `src/db/index.js` | InnoDB, `utf8mb4_unicode_ci`, connection pooling, foreign keys with cascading deletes |
| **Database (Fallback)** | SQLite3 / sql.js (Wasm) | `schema_sqlite.sql`, `data/agency.sqlite` | Native C++ bindings with automatic WebAssembly fallback when native toolchain is absent |
| **Video Processing** | Python 3 + OpenCV / FFmpeg | `video_service.py`, `src/controllers/videoController.js` | Inspects duration, resolution, codecs, bitrates, generates 3-tier keyframe thumbnails |
| **Deployment Engine** | Render Cloud Web Service | `Dockerfile`, `docker-compose.yml` | Cloudflare CDN edge proxy, automated git push deployments from `main` |

---

## 3. Complete Feature Inventory & Implementation Matrix

*Classification Legend:*
1. **Fully implemented and working** (Verified via code inspection and automated test suite)
2. **Implemented but needs testing** (End-to-end code exists, needs manual corner-case validation)
3. **Partially implemented** (Underlying API exists, but missing UI or partial workflow)
4. **UI exists but backend is missing** (Mock buttons/inputs with no server route or DB field)
5. **Backend exists but UI is missing** (API endpoint active, but no front-end portal link)
6. **Planned but not implemented** (Referenced in comments or requirements only)
7. **Not present** (Completely absent from codebase)

| # | Feature / Capability | User Role | Status | Frontend Implementation | Backend Endpoint | Database Entity | Verification Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Client Self-Registration | Public / Client | **1** | `app.js` (Auth Modal) | `POST /api/auth/register` | `users`, `client_profiles` | Captures name, email, password, phone, company |
| 2 | Editor Self-Registration | Public / Editor | **1** | `app.js` (Auth Modal) | `POST /api/auth/register` | `users`, `editor_profiles` | Captures name, email, password, phone, portfolio, tools |
| 3 | Multi-Identifier Login | All Roles | **1** | `app.js` (`renderLoginModal`) | `POST /api/auth/login` | `users` | Supports email or username alias (e.g. `admin`) |
| 4 | Session Check & Self-Profile | All Roles | **1** | `app.js` (`checkAuth`) | `GET /api/auth/me` | `users`, profiles | Returns authenticated user and role-specific profile |
| 5 | Role-Based Sidebar Navigation | All Roles | **1** | `app.js` (`renderSidebar`) | N/A (State driven) | N/A | Dynamically builds menu per `ADMIN`, `EDITOR`, `CLIENT` |
| 6 | Jet Black Dark / Light Theme Toggle| All Roles | **1** | `app.js` (`toggleTheme`) | LocalStorage | N/A | Fully decoupled dark mode using `#000000` / `#111113` |
| 7 | Multi-Period Financial P&L | Admin | **1** | `adminPortal.js` | `GET /api/finance/overview` | `projects`, `payments` | Computes 1D, 7D, 30D, 1Y, 3Y, All Time for USD & INR |
| 8 | Client UTR Payment Verification | Admin | **1** | `adminPortal.js` | `POST /api/finance/payments/:id/approve` | `payments` (`status = VERIFIED`) | Admin approves/rejects client UTR submissions |
| 9 | Editor Payout Deduction / Penalties | Admin | **1** | `adminPortal.js` | `POST /api/finance/record-payment` | `payments.deduction_amount` | Records deductions with audit reason for late work |
| 10 | Project Quoting & Counter-Negotiation | Admin | **1** | `adminPortal.js` | `POST /api/projects/:id/quote` | `projects` | Quotes `client_price`, `editor_payment`, `admin_quote_note` |
| 11 | Editor Allocation & Staging | Admin | **1** | `adminPortal.js` | `POST /api/projects/:id/quote` | `projects.editor_id` | Sets status to `Waiting for Editor to Accept` |
| 12 | Editor Cut Moderation & Feedback | Admin | **1** | `adminPortal.js` | `POST /api/projects/:id/review-cut` | `project_submissions`, `projects` | Approves cut or requests revision with feedback notes |
| 13 | Final Master Delivery Publishing | Admin | **1** | `adminPortal.js` | `POST /api/projects/:id/complete` | `projects.final_delivery_link` | Delivers 4K drive link; sets status to `Completed` |
| 14 | Project Cancellation | Admin | **1** | `adminPortal.js` | `POST /api/projects/:id/cancel` | `projects.status = Cancelled` | Halts production and closes billing balances |
| 15 | Clients Roster & Deactivation | Admin | **1** | `adminPortal.js` | `GET /api/users/clients`, `PATCH /:id/toggle-status` | `users`, `client_profiles` | Lists all clients, spending totals, active switch |
| 16 | Editors Roster & Payout Settings | Admin | **1** | `adminPortal.js` | `GET /api/users/editors`, `PUT /editors/:id` | `users`, `editor_profiles` | Manages base rates, skills, portfolio links |
| 17 | Security Audit Logs | Admin | **1** | `adminPortal.js` | `GET /api/audit` | `audit_logs` | Logs IP, action, actor, resource ID, timestamp |
| 18 | Editor Assignment Acceptance | Editor | **1** | `editorPortal.js` | `POST /api/projects/:id/accept-assignment` | `projects.status = In Progress` | Editor reviews specs, clicks "Accept & Start Working" |
| 19 | Editor Cut Submission (Drive Link) | Editor | **1** | `editorPortal.js` | `POST /api/projects/:id/submit` | `project_submissions` | Uploads Google Drive / Dropbox link with notes |
| 20 | Editor Revision Feedback Display | Editor | **1** | `editorPortal.js` | `GET /api/projects/:id` | `projects.client_revision_notes` | Directly displays client's revision message in red banner |
| 21 | Editor Payout & Penalty Tracking | Editor | **1** | `editorPortal.js` | `GET /api/projects` | `payments`, `projects` | Shows agreed payout, deduction penalty, net paid |
| 22 | Client Video Request Submission | Client | **1** | `clientPortal.js` | `POST /api/projects` | `projects` | Captures budget, currency, raw footage drive, spec doc |
| 23 | Client Advance Payment Selection | Client | **1** | `clientPortal.js` | `POST /api/projects` | `projects.advance_payment_status` | Configures 20% / 50% advance requirement |
| 24 | Client Request Editing (Pre-Approval)| Client | **1** | `clientPortal.js` | `PUT /api/projects/:id` | `projects` | Client can edit specs before Admin approves |
| 25 | Client Mistake Project Deletion | Client | **1** | `clientPortal.js` | `DELETE /api/projects/:id` | `projects` | Client can delete project while in `Pending Approval` |
| 26 | Client Delivery Approval Flow | Client | **1** | `clientPortal.js` | `POST /api/projects/:id/client-approve` | `projects.client_approved_at` | Marks master cut approved by client |
| 27 | Client Revision Request Flow | Client | **1** | `clientPortal.js` | `POST /api/projects/:id/client-revision`| `projects.client_revision_notes` | Submits feedback; flips status to `Revision Required` |
| 28 | Client UTR Payment Submission | Client | **1** | `clientPortal.js` | `POST /api/projects/:id/submit-payment` | `payments` | Enters UTR number, UPI/wire mode, receipt screenshot |
| 29 | Agency Chat & Direct Messaging | All Roles | **1** | `chatView.js` | `POST /api/chat/send`, `GET /messages` | `direct_messages` | Real-time messaging with unread counter badges |
| 30 | Client-Editor Messaging Blocking | System | **1** | `chatView.js` (Hidden) | `src/controllers/chatController.js` | N/A | Hardcoded 403 Forbidden if Client messages Editor |
| 31 | Technical Video Inspector Tool | All Roles | **1** | `videoInspectorView.js` | `POST /api/video/inspect` | Microservice / Python | Stream metadata, codecs, and keyframe thumbnail generator |
| 32 | Editor Portfolio Submission | Editor | **1** | `showcasePortal.js` | `POST /api/portfolio` | `portfolio_items` | Title, category, style, video URL, thumbnail, software |
| 33 | Editor Portfolio Self-Management | Editor | **1** | `showcasePortal.js` | `PUT /api/portfolio/:id`, `DELETE` | `portfolio_items` | Edit/delete own items; edits reset status to Pending |
| 34 | Admin Portfolio Moderation Queue | Admin | **1** | `showcasePortal.js` | `PUT /api/portfolio/:id` | `portfolio_items.approval_status`| Approve/reject submissions with feedback notes |
| 35 | Client Creative Showcase Discovery | Client | **1** | `showcasePortal.js` | `GET /api/portfolio` (Sanitized) | `portfolio_items` | Unified gallery, category pills, styles, search |
| 36 | Showcase In-App Video Player | Client / All | **1** | `showcasePortal.js` | N/A (Frontend modal) | N/A | 16:9 player for YouTube, Vimeo, Google Drive, MP4 |
| 37 | "Request Similar Editing" Workflow | Client | **1** | `showcasePortal.js` | `POST /api/portfolio/requests` | `showcase_requests` | Attaches sample ID, project brief, requested deadline |
| 38 | Showcase Inquiries Moderation | Admin | **1** | `showcasePortal.js` | `PUT /api/portfolio/requests/:id` | `showcase_requests.status` | View inquiry, see internal editor ID, convert to project |
| 39 | In-App Notification Bell System | All Roles | **3** | `app.js` (Bell icon) | `GET /api/notifications` | `notifications` | Backend tracks notifications; UI polling is basic |
| 40 | Direct Video File Binary Upload | All Roles | **7** | N/A (Drive links used) | N/A (Multipart storage absent) | N/A | Videos must be hosted via Google Drive/YouTube/S3 |
| 41 | PDF Invoice Generator | Admin / Client | **7** | N/A | N/A | N/A | No PDF generation engine (e.g. PDFKit) exists |
| 42 | Monthly Retainers / Recurring Billing | Client / Admin | **7** | N/A | N/A | N/A | Subscriptions/retainer contracts not modelled in DB |
| 43 | Non-Video Services (Web, Graphic, SEO)| All Roles | **7** | N/A | N/A | N/A | Only video types exist in schemas and forms |
| 44 | Video Timestamp Comments / Annotations| Client / Editor| **7** | N/A | N/A | N/A | Revisions are text paragraphs, not time-coded markers |
| 45 | Portfolio Likes & Bookmark Favorites | Client | **7** | N/A | N/A | N/A | No `portfolio_bookmarks` or `likes` table exists |

---

## 4. Admin Dashboard Audit

- **Overview & Analytics (`adminPortal.js` L10-L150):** Features an interactive Profit & Loss hub allowing toggling across 6 time intervals (Day, Week, Month, Year, 3 Year, All Time) segregated by USD and INR. Displays operational counts for Active Edits, Revisions, Pending Quotes, and Completed Masters.
- **Client & Editor Rosters (`adminPortal.js` L800-L1400):** Admin can create clients or editors, edit their phone numbers, company names, and portfolios, and toggle account activation status (`ACTIVE` vs `INACTIVE`).
- **Project Triage & Negotiation (`adminPortal.js` L200-L450):** Admin can inspect client-proposed budgets, counter-quote with confirmed client price and editor payout, write admin notes, and assign a specific editor.
- **Cut Review & Approval (`adminPortal.js` L450-L650):** Admin receives cuts submitted by editors, tests the link, and either approves or sends back with revision feedback.
- **Payment & UTR Verification Queue (`adminPortal.js` L90-L140):** When clients submit payment with UTR/reference IDs, it surfaces in an amber-badged "Pending Client Payment Verifications" table. Admin verifies the transaction and approves or rejects with reason.
- **Showcase Moderation (`showcasePortal.js` L350-L550):** Displays all editor submissions with internal editor names and IDs. Admin can approve for the public gallery or reject with revision guidance.
- **Security Audit Logs (`adminPortal.js` L2300-L2403):** Displays security events (logins, deletions, status changes) with IP address stamps.

---

## 5. Editor Dashboard Audit

- **Production Hub (`editorPortal.js` L7-L96):** Real-time metrics tracking assigned projects, edits in progress, cuts awaiting admin review, and revisions required.
- **Project Acceptance Protocol (`editorPortal.js` L156-L175):** Projects do not immediately start in progress. When an editor is assigned, the project displays a high-visibility alert: *"New Project Assignment: Review Specs Before Starting"*. The editor must review instructions and explicitly click **"Accept & Start Working"** before the status transitions to `In Progress`.
- **Revision Alert Banner (`editorPortal.js` L176-L187):** When a client requests revisions, the editor's card renders a prominent red alert displaying the exact text message written by the client.
- **Earnings & Deductions Summary (`editorPortal.js` L131-L151):** Shows agreed payout and explicitly displays any admin-imposed deductions/penalties with the associated reason (e.g. *-$50.00: Late delivery*).
- **My Portfolio Management (`showcasePortal.js` L200-L340):** Dedicated editor view to upload work samples, edit descriptions, view review status (`Pending Review`, `Approved`, `Rejected`), and read Admin rejection feedback.

---

## 6. Client Dashboard Audit

- **Creator Dashboard (`clientPortal.js` L10-L100):** Overview showing active projects in production, pending quote proposals, and completed 4K masters.
- **Order Request Form (`clientPortal.js` L200-L380):** Multi-field intake: Project Title, Video Type, Target Deadline, Currency selection (USD / INR), Proposed Budget, Raw Assets Google Drive URL, Creative Brief / Spec URL, and Advance Payment preference (None, 20%, 50%).
- **Pre-Approval Self-Editing & Deletion (`clientPortal.js` L180-L210):** While in `Pending Approval`, clients can update their project details or delete requests submitted by mistake. Once approved by Admin, client editing is locked out.
- **Master Review & Approval (`clientPortal.js` L150-L190):** When deliverables are ready, clients can access the master link, submit specific revision instructions, or approve the cut.
- **UTR Payment Submission (`clientPortal.js` L170-L195):** When payment is pending, clients click **"Submit Payment Details"** to enter the UTR/Transaction Reference ID, payment method (UPI, Bank Wire, PayPal, Stripe), paid amount, and optional receipt URL.
- **Explore Showcase Gallery (`showcasePortal.js` L10-L190):** Browse agency video portfolio with category filters and submit style inquiries.

---

## 7. Portfolio & Showcase Audit

- **Strict Privacy Isolation:** Clients never see editor names, emails, phone numbers, internal IDs, or admin notes. The showcase is presented as a unified CineFlow studio portfolio.
- **Rich Media Player:** Modal viewer handles YouTube embeds (converted to `youtube-nocookie.com`), Vimeo embeds, Google Drive video previews, and direct HTML5 MP4/WebM streams.
- **Inquiry Linkage:** When a client clicks **"Request Similar Editing"**, the inquiry attaches the specific portfolio sample ID. When Admin reviews the inquiry, Admin sees which internal editor created the original sample, enabling direct assignment to the same editor.

---

## 8. Finance & Currency Audit

- **Multi-Currency Support:** Complete dual-currency support for USD ($) and INR (₹). Ledger and overview calculations do not mix exchange rates but calculate parallel balances for each currency.
- **Ledger Verification:** Both client payments and editor payouts are tracked as discrete transactions in the `payments` table with audit fields (`verified_at`, `verified_by`, `status`).
- **Outstanding Balances:** Automatically computes `client_remaining_balance` and `editor_remaining_balance` across all projects.

---

## 9. Role, Security & Privacy Audit

### 1. Data Isolation & Privacy Verification
The backend enforces privacy boundaries via `src/middleware/sanitizer.js` before returning JSON:
- **Client Perspective:**
  - `editor_id`, `editor_name`, `editor_email`, `editor_phone`, `editor_portfolio`, `editor_payment`, `admin_review_notes`, and agency profit margins are deleted from the response object.
- **Editor Perspective:**
  - `client_id`, `client_name`, `client_email`, `client_phone`, `client_company`, `client_budget`, `client_price`, and agency profit margins are deleted from the response object.
- **Admin Perspective:**
  - Full visibility into all client and editor records, financial ledgers, and profit margins.

### 2. Communication Boundaries
In `src/controllers/chatController.js`:
- Client attempting to message an Editor: **Returns 403 Forbidden** (*"Clients can only message the agency administrator."*).
- Editor attempting to message a Client: **Returns 403 Forbidden** (*"Editors can only message the agency administrator."*).
- All users messaging Admin: **Permitted**.

---

## 10. End-to-End Workflow Audit

1. **Client Registration & Setup:** Self-service registration captures company name, phone, email, and password. JWT session initialized with 7-day token.
2. **Project Intake:** Client submits raw footage drive, editing instructions, target deadline, and currency budget. Status: `Pending Approval`.
3. **Admin Triage & Counter-Quoting:** Admin reviews proposed budget, inputs formal client price and editor payout, and allocates an editor. Status: `Waiting for Editor`.
4. **Editor Assignment & Acceptance:** Editor receives alert, inspects footage drive, instructions, and confirmed deadline. Editor clicks **"Accept & Start Working"**. Status: `In Progress`.
5. **Editor Cut Submission:** Editor submits cut Google Drive link and production notes. Status: `Submitted for Review`.
6. **Admin Cut Review:** Admin reviews cut quality. Admin either requests editor revision or approves.
7. **Client Delivery & Revisions:** If revisions needed, client submits notes. Status: `Revision Required`. The client's exact note is displayed in the editor's workspace. Editor submits revised cut.
8. **Client Master Approval:** Client approves final delivery. System records `client_approved_at`.
9. **Client Payment Submission:** Client inputs UTR/transaction reference ID, payment mode, and amount. Status: `PENDING_VERIFICATION`.
10. **Admin Payment Clearance:** Admin checks bank receipt, verifies UTR, and marks payment `VERIFIED`. Admin records editor payout (including any late penalties).
11. **Portfolio Publishing:** Editor uploads sample to "My Portfolio". Admin approves it in "Portfolio Management".
12. **Showcase Inquiries:** Client explores Showcase, watches video, clicks "Request Similar Editing". Admin receives inquiry with original internal editor ID.

---

## 11. UI / UX Audit

- **Visual Aesthetics & Theme:** The newly implemented **Jet Black Studio Theme** (`#000000` page bg, `#0c0c0e` sidebar/topbar, `#111113` cards, `#232326` borders) creates a distraction-free, professional creative environment.
- **Navigation & Mobile Responsiveness:** Sidebar collapses into a mobile slide-out drawer with backdrop blurring on screens smaller than 1024px. Data tables feature horizontal touch scrolling.
- **Loading & Empty States:** Clean empty state illustrations and call-to-action buttons exist on all major tabs.

---

## 12. Missing & Incomplete Features Summary

1. **Non-Video Digital Services:** Zero data structures for Web Dev, Graphic Design, Thumbnails, Social Media, or SEO.
2. **Automated PDF Invoices:** System tracks payments in a ledger but cannot generate downloadable PDF tax invoices.
3. **Monthly Retainer Subscriptions:** No support for recurring monthly video allocations or auto-renewing retainers.
4. **Time-Coded Video Annotations:** Feedback is submitted as block paragraphs rather than frame-accurate timestamp markers.
5. **Direct Binary Video Asset Hosting:** The application relies 100% on external Google Drive / Dropbox URLs; there is no S3/Cloudflare R2 multipart file upload integration.
6. **Client Onboarding & Contract Signing:** No digital signature, contract terms, or NDA onboarding step.
7. **Quality Control (QC) Checklist:** No formal technical QC checklist for editors before submitting cuts (e.g. audio levels, color space, safe zones).

---

## 13. Recommended New Features & Priority Matrix

| Feature Recommendation | Benefit to Agency | Implementation Complexity | Business Priority | Target User |
| :--- | :--- | :--- | :--- | :--- |
| **1. Multi-Service Architecture Expansion** | Expand agency beyond video editing into Web Dev, Graphic Design, Thumbnails, and SEO | **Medium** | **High (P0)** | All Roles |
| **2. PDF Invoice & Statement Generator** | Auto-generate professional tax-compliant PDF invoices and payment receipts | **Low** | **High (P0)** | Admin & Client |
| **3. Time-Coded Video Review Player** | Allow clients to pause video and leave time-stamped revision pins (e.g. at 01:24) | **Medium** | **High (P1)** | Client & Editor |
| **4. Recurring Retainer / Subscription Contracts** | Support monthly recurring video retainers (e.g. 8 Reels/month on auto-billing) | **Medium** | **High (P1)** | Admin & Client |
| **5. Native S3/R2 Direct File Uploads** | Upload project brief attachments and deliverable files directly with signed URLs | **Medium** | **Medium (P2)**| All Roles |
| **6. Editor Performance & Workload Analytics** | Track on-time delivery rates, revision frequencies, and editor capacity metrics | **Low** | **Medium (P2)**| Admin |
| **7. Quality Control (QC) Checklist Gate** | Mandatory technical pre-flight checklist before editor can submit a cut | **Low** | **Medium (P2)**| Editor |
| **8. Portfolio Bookmarks & Likes** | Allow clients to save favorite portfolio styles to a private moodboard | **Low** | **Low (P3)** | Client |

---

## 14. Technical Issues & Risks

1. **Plain Link Delivery (Lack of Signed URLs):** Footage links and final deliveries are plain text URLs. Integrating Cloudflare Stream, Mux, or AWS S3 presigned URLs will protect agency assets.
2. **Inline Script Handlers (`onclick`):** Modern production deployments should migrate away from `onclick="..."` to standard DOM `addEventListener` to enable strict Content Security Policies (`CSP`).
3. **WebSocket Real-Time Messaging:** Chat currently relies on client-side interval polling. Upgrading to Socket.io or Server-Sent Events (SSE) will reduce HTTP server requests.

---

## 15. Suggested Development Roadmap & Top 5 Immediate Next Steps

1. **Multi-Service Catalog Engine:** Introduce a `service_category` schema abstraction (`VIDEO_EDITING`, `WEB_DEVELOPMENT`, `GRAPHIC_DESIGN`, `SOCIAL_MEDIA`, `SEO`) with dynamic intake forms specific to each service type.
2. **Automated PDF Invoice Generation:** Integrate a lightweight server-side PDF generator (such as `pdfkit`) to generate downloadable client invoices and payment clearance receipts on demand.
3. **Time-Coded Video Revision System:** Enhance the video review modal with interactive playback time-scrubbing so clients can attach revisions to exact timestamps (e.g., `00:42 - Trim dead air`, `01:15 - Fix audio level`).
4. **Client Retainers & Recurring Subscriptions:** Add a `subscriptions` table to manage monthly retainer clients with automated project allocation at the start of each billing cycle.
5. **Signed Asset Storage Integration:** Integrate AWS S3 or Cloudflare R2 presigned upload URLs so footage and final masters can be uploaded and downloaded directly within the application.
