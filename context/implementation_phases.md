# 🗺️ IMPLEMENTATION PHASES

This document breaks down the SaaS project into actionable implementation phases following an MVP → V1 → V2 progression. It adheres to the system architecture and requirements defined in `context/project.md` and `context/system_design.md`.

---

## 🚀 PHASE 1 (MVP): Core Authentication & Foundation

**Feature Name:** Identity & Access Management (IAM) MVP
**Why it exists:** To establish a secure, scalable foundation for user identity before building any business logic or multi-tenant features.

**Backend Tasks:**
- Setup PostgreSQL database and Prisma ORM.
- Implement base Prisma schema (`User`, `Account`, `Session`, `VerificationToken`).
- Configure Auth.js (NextAuth v5) with Google and GitHub OAuth providers.
- Implement JWT session strategy and callbacks.
- Create `middleware.ts` to enforce route protection.
- Setup global error handling and logging foundation.

**Frontend Tasks:**
- Scaffold Next.js App Router structure (`/app`).
- Setup ShadCN UI + Tailwind CSS base styling and theming system.
- Build public `/(auth)/login` and `/(auth)/register` pages.
- Create a basic protected `/dashboard` page to verify successful login.
- Implement reusable UI components (Buttons, Inputs, Forms).

**Dependencies:** Next.js, Auth.js, Prisma, PostgreSQL, Tailwind CSS, ShadCN UI, Radix UI.
**Estimated Complexity:** 🟡 Medium (High importance, moderate technical difficulty due to Auth.js v5 setup).

---

## 🏢 PHASE 2 (V1): Multi-Tenancy & Organizations

**Feature Name:** Tenant Workspaces
**Why it exists:** To allow users to create and manage isolated workspaces, a fundamental requirement for B2B SaaS applications.

**Backend Tasks:**
- Expand Prisma schema with `Organization` and `Membership` models.
- Implement database-level tenant isolation logic (injecting `organizationId` into queries).
- Create Server Actions to create organizations (`createOrganization`).
- Update Auth.js JWT callback to inject the user's active `orgId`.

**Frontend Tasks:**
- Implement dynamic routing for tenants (`/org/[slug]/dashboard`).
- Build "Create Organization" form and onboarding flow.
- Develop an organization switcher component in the navigation bar.
- Update global state/URL state to track the active organization slug.

**Dependencies:** Phase 1 completion, Zod (for form validation).
**Estimated Complexity:** 🔴 High (Requires careful state management and strict database-level isolation checks).

---

## 🔐 PHASE 3 (V1.5): Role-Based Access Control (RBAC) & Team Management

**Feature Name:** Team Collaboration & Permissions
**Why it exists:** Organizations need to invite team members and restrict destructive actions to administrators/owners.

**Backend Tasks:**
- Implement `Role` enum (`OWNER`, `ADMIN`, `MEMBER`) in Prisma schema.
- Build server-side authorization wrappers/helpers for Server Actions.
- Create API/Actions for sending email invitations (e.g., using Resend).
- Create Server Actions to update user roles or remove members (`inviteUserToOrganization`, `removeMember`).

**Frontend Tasks:**
- Build `/org/[slug]/settings/team` management page.
- Create UI for inviting members via email.
- Implement role-based UI rendering (hiding/disabling "Delete" buttons for non-admins).
- Build data tables for viewing organization members.

**Dependencies:** Phase 2 completion, Email provider (e.g., Resend).
**Estimated Complexity:** 🟡 Medium (Business logic heavy, but straightforward architecture).

---

## 💳 PHASE 4 (V2): Billing & Subscriptions

**Feature Name:** Stripe Monetization
**Why it exists:** To monetize the platform by charging organizations for premium features or usage.

**Backend Tasks:**
- Add `stripeId` and subscription status fields to `Organization` Prisma model.
- Integrate Stripe Node.js SDK.
- Create Server Actions to generate Stripe Checkout sessions.
- Implement `POST /api/webhooks/stripe` to handle asynchronous billing events securely.
- Create middleware/server checks to restrict premium features based on subscription status.

**Frontend Tasks:**
- Build `/org/[slug]/settings/billing` page.
- Create Pricing tier cards UI.
- Implement "Upgrade Plan" and "Manage Billing" (Customer Portal) buttons.
- Show usage metrics or plan limits on the UI.

**Dependencies:** Phase 2 & 3 completion, Stripe account & API keys.
**Estimated Complexity:** 🔴 High (Webhooks require careful testing and idempotency handling).

---

## 🛠️ PHASE 5 (V2+): Admin Dashboard & Platform Scalability

**Feature Name:** Superadmin & Operations
**Why it exists:** To allow platform operators to manage global users, monitor system health, and handle support requests without writing SQL.

**Backend Tasks:**
- Define a global `SUPERADMIN` flag or role.
- Build secure server actions to view cross-tenant metrics, impersonate users (if legally compliant), and ban malicious accounts.
- Evaluate and potentially implement a background job queue (e.g., BullMQ or Inngest) for heavy reporting tasks.

**Frontend Tasks:**
- Build a separate, highly restricted `/admin` route group.
- Create internal dashboards showing MRR, active users, and system logs.
- Build tools to manage and override specific tenant configurations.

**Dependencies:** Completion of all previous phases.
**Estimated Complexity:** 🟡 Medium (Mainly CRUD operations, but requires extremely strict security).