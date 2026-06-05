# 🚀 PHASE 1 (MVP): Core Authentication & Foundation Design

## Design Brief

The goal of Phase 1 is to establish a secure, scalable authentication foundation using Next.js (App Router), Auth.js (NextAuth v5), and Prisma with PostgreSQL. This aligns with our modular architecture principles.

### Architecture Components:

1. **Database Layer (Prisma):**
   - We will define the `User`, `Account`, `Session`, and `VerificationToken` models required by Auth.js to persist identity data.
   - We will also include the Phase 2 multi-tenancy models (`Organization`, `Membership`, `Role`) to avoid future painful migrations, even if they aren't fully utilized in the UI yet.

2. **Auth.js Infrastructure (`modules/auth/infrastructure/auth.config.ts`):**
   - Centralized Auth.js configuration.
   - Providers: GitHub and Google OAuth.
   - Callbacks: `jwt` callback to inject `userId` into the token, and `session` callback to expose it to the client/server securely.

3. **API Routes (`app/api/auth/[...nextauth]/route.ts`):**
   - The standard Auth.js catch-all route handler for managing OAuth handshakes and session creation.

4. **Middleware (`middleware.ts`):**
   - Edge-compatible middleware using `next-auth/middleware`.
   - Protects `/dashboard` and `/org/*` routes.
   - Redirects unauthenticated users to `/login`.

5. **UI Layer (`app/(auth)/login/page.tsx` & `/dashboard`):**
   - Server-rendered login page.
   - Simple server-rendered protected dashboard to verify the session.

This design ensures strict separation of concerns, keeps the session stateless (JWT-based), and enforces security at the edge.

---
*Note: The actual implementation files are being generated in the codebase following this design.*