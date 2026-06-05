# 🚀 PHASE 1 (MVP): Core Authentication Design (Refactored for Clean Architecture)

## Architecture Overview

The goal of Phase 1 is to establish a secure, scalable authentication foundation using Next.js (App Router), Auth.js (NextAuth v5), and Prisma with PostgreSQL. 

To ensure long-term maintainability and scalability, this design strictly enforces **Clean Architecture** principles, decoupling business rules from UI and infrastructure.

---

## 🏗️ Layered Architecture Breakdown

### 1. Domain Layer (Entities & Rules)
*The core business objects and rules. This layer depends on nothing.*
- **Entities:** Identity (`User`), Access (`Account`, `Session`, `VerificationToken`), and Multi-tenancy structures (`Organization`, `Membership`, `Role`). 
- **Goal:** Defining these models in Prisma upfront prevents painful schema migrations when transitioning to Phase 2 (Organizations), even though the UI only utilizes identity for MVP.

### 2. Application Layer (Use Cases)
*Coordinates the business workflows. Depends only on the Domain.*
- **Auth Abstraction (`shared/lib/auth.ts`):** 
  - Exposes use cases like `getSession()` and `requireSession()`.
  - Ensures the Presentation layer does not call infrastructure code (like `getServerSession` or NextAuth internals) directly. 
  - Handles server-side unauthenticated redirects independently of the UI.

### 3. Infrastructure Layer (Implementation Details)
*External tools, databases, and frameworks. Depends on the Application/Domain.*
- **Persistence (`shared/lib/prisma.ts`):** Global singleton Prisma client to manage connection pooling in serverless environments.
- **Identity Provider (`modules/auth/infrastructure/auth.config.ts`):** 
  - Centralized Auth.js configuration.
  - Injects `userId` into stateless JWTs via callbacks.
- **Delivery Mechanism (`app/api/auth/[...nextauth]/route.ts`):**
  - NextAuth API catch-all route mapped to HTTP endpoints.
- **Edge Security (`middleware.ts`):**
  - Edge-compatible request interception.
  - Route protection (blocking `/dashboard`) without touching the Node.js runtime.

### 4. Presentation / UI Layer
*The interactive layer. Depends on Application abstractions.*
- **Server Pages (`app/(auth)/login/page.tsx` & `app/dashboard/page.tsx`):**
  - Pure Server Components responsible only for layout rendering and fetching the session via Application layer abstractions (`requireSession`).
- **Interactive Components (`components/login-form.tsx`, `components/sign-out-button.tsx`):**
  - Client components responsible purely for form state, UI events, and delegating submission to Auth.js client actions (`signIn`, `signOut`).

---

## ⚖️ Scalability & Maintainability Improvements

- **Separation of Concerns:** By isolating Auth.js config into the `infrastructure` layer, we can theoretically swap providers or update NextAuth major versions without changing the Application or UI layers.
- **Stateless Execution:** Utilizing JWT sessions avoids round-trips to PostgreSQL on every protected page load, ensuring the Edge middleware remains performant under high traffic.
- **Future-Proofing:** Pre-seeding the DB schema with tenant boundaries (`Organization`, `Membership`) means when Phase 2 starts, we are adding features rather than refactoring foundational database structures.