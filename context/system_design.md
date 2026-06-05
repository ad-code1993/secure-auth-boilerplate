# 🏗️ SYSTEM DESIGN ARCHITECTURE

This document outlines the detailed system architecture for the production-grade SaaS application, adhering to the requirements and constraints defined in `context/project.md`.

---

## 1. 🗄️ DATABASE SCHEMA (Prisma / PostgreSQL)

The database schema is designed for multi-tenancy from day one, ensuring easy transition from Phase 1 (Auth) to Phase 2 (Organizations/RBAC) and beyond.

```prisma
// schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// -----------------------------------------------------------------------------
// CORE: AUTHENTICATION & USERS (Auth.js Compatible)
// -----------------------------------------------------------------------------

model User {
  id            String    @id @default(cuid())
  name          String?
  email         String?   @unique
  emailVerified DateTime?
  image         String?
  password      String?   // For credential-based auth (if used)
  
  // Relations
  accounts      Account[]
  sessions      Session[]
  memberships   Membership[] // Multi-tenancy link

  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
}

model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String? @db.Text
  access_token      String? @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String? @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
}

// -----------------------------------------------------------------------------
// CORE: MULTI-TENANCY & RBAC (Phase 2 Preparation)
// -----------------------------------------------------------------------------

model Organization {
  id          String   @id @default(cuid())
  slug        String   @unique
  name        String
  stripeId    String?  @unique // Phase 3: Billing integration
  
  // Relations
  members     Membership[]
  
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

// Enums for standard SaaS RBAC
enum Role {
  OWNER
  ADMIN
  MEMBER
}

model Membership {
  id             String       @id @default(cuid())
  role           Role         @default(MEMBER)
  
  // Foreign Keys
  userId         String
  organizationId String

  // Relations
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt

  @@unique([userId, organizationId]) // A user can only have one membership per org
}
```

---

## 2. 🛣️ API & ROUTE STRUCTURE (Next.js App Router)

The application utilizes Next.js Server Actions for mutations and standard Server Components for data fetching. API Routes (`/api/*`) are strictly reserved for external webhooks or necessary client-side fetches.

### Page Routes
- `/(auth)/login` - Public login page.
- `/(auth)/register` - Public registration page.
- `/dashboard` - Protected. Global dashboard (if applicable, e.g., cross-tenant).
- `/org/[slug]/dashboard` - Protected. Tenant-specific dashboard.
- `/org/[slug]/settings` - Protected. Tenant settings (requires `ADMIN` or `OWNER` role).

### Next.js API Routes (REST-like endpoints)
- **Authentication:** `POST /api/auth/[...nextauth]` - Managed by Auth.js. Handles OAuth callbacks, session generation, and credential verification.
- **Webhooks (Phase 3):** `POST /api/webhooks/stripe` - Handles asynchronous Stripe billing events.

### Server Actions (Mutations)
Located within `modules/{domain}/application/actions.ts`:
- `signInAction(credentials)` - Initiates login flow.
- `updateUserProfile(data)` - Updates user details.
- `createOrganization(data)` - Provisions a new tenant.
- `inviteUserToOrganization(email, role)` - Invites a new member.

---

## 3. 🔐 AUTHENTICATION FLOW

The system employs JWT-based sessions stored in secure, HTTP-only cookies to allow stateless backend scaling.

1. **Initiation:** User attempts to access a protected route (e.g., `/org/acme/dashboard`).
2. **Middleware Interception:** `middleware.ts` detects the request. If no valid JWT cookie is found, the user is redirected to `/(auth)/login`.
3. **Login Execution:** User authenticates via Google/GitHub OAuth or Credentials.
4. **Auth.js Provider Layer:** Validates credentials or OAuth payload.
5. **Database Persistence:** Prisma Adapter updates or creates the `User` and `Account` records.
6. **JWT Construction:** The Auth.js `jwt()` callback fires. The payload is extended minimally:
   ```typescript
   // Extended JWT Payload
   {
     userId: string,
     email: string,
     // Future extensions:
     // currentOrgId?: string,
     // role?: string
   }
   ```
7. **Session Delivery:** JWT is encrypted and set as a secure HTTP-only cookie.
8. **Access Granted:** Middleware validates the cookie on subsequent requests and allows the user to access the protected route.

---

## 4. 🛡️ AUTHORIZATION MODEL (RBAC & Multi-Tenancy)

Authorization is strictly server-first and decoupled from UI logic.

**Tenant Isolation:**
All database queries operating on tenant data MUST include the `organizationId`.
```typescript
// Example of strict tenant isolation
const projects = await prisma.project.findMany({
  where: { 
    organizationId: currentSession.orgId // Enforced at the Prisma level
  }
});
```

**Role-Based Access Control (RBAC):**
Roles (`OWNER`, `ADMIN`, `MEMBER`) are assigned at the `Membership` level, allowing a user to have different permissions in different organizations.

**Enforcement Layer:**
Authorization checks occur at the Server Action or Route Handler level using custom abstractions.
```typescript
// Example authorization check inside a Server Action
export async function deleteProject(projectId: string) {
  const session = await getSession();
  const membership = await getUserMembership(session.userId, session.orgId);
  
  if (membership.role !== "ADMIN" && membership.role !== "OWNER") {
    throw new Error("Unauthorized: Insufficient permissions.");
  }
  
  // Proceed with deletion
}
```

---

## 5. 📦 STATE MANAGEMENT STRATEGY

State management is kept simple, relying heavily on Next.js paradigms rather than heavy client-side libraries (like Redux).

1. **Server State (Primary):**
   - Managed by React Server Components (RSC) and Next.js caching (`fetch` cache, Data Cache).
   - Server Actions invalidate caches using `revalidatePath` or `revalidateTag` after mutations.
2. **UI / Ephemeral Client State:**
   - Managed via standard React hooks (`useState`, `useReducer`).
   - Complex UI states (like multi-step forms) use React Hook Form + Zod for validation.
3. **URL State:**
   - Search parameters and URL paths are the single source of truth for global UI state (e.g., active tabs, pagination, search filters, current `organization_slug`).

---

## 6. ⚙️ BACKGROUND JOBS & QUEUES

For initial launch phases (~50-200 concurrent users), heavy asynchronous processing is minimized.

**Strategy:**
1. **Light Async Tasks:** 
   Handled synchronously within Server Actions if execution time is < 2 seconds.
2. **Webhooks (e.g., Stripe):** 
   Processed synchronously in API routes (`/api/webhooks/stripe`). If Stripe logic becomes complex, a resilient queue is required.
3. **Future Queuing Strategy (Phase 3/4):**
   As the app scales, long-running tasks (e.g., bulk data imports, complex report generation) will be offloaded to a queueing system.
   - *Recommendation:* Utilize a Redis-backed queue like BullMQ, or a serverless queueing service like Inngest/Upstash to maintain the serverless architecture of Next.js.
