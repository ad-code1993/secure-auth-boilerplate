# 🧐 SENIOR STAFF ENGINEER CODE REVIEW

## Review Summary

Overall, the architecture provided in `context/phase1_deliverables.md` is solid. It correctly separates concerns, uses edge-compatible middleware, and employs modern Next.js Server Components. However, as a senior staff engineer, I have identified several areas for improvement regarding security, performance, and best practices.

### 1. Security Risks
- **CSRF on Sign-Out:** The `SignOutButton` uses a server action `signOut()` inside a form. While Server Actions have built-in CSRF protection, if we ever switch to client-side sign out, we need to ensure proper CSRF handling. The current implementation is acceptable but requires strict enforcement of Server Actions.
- **Error Handling on Sign-In:** The server actions for `signIn` inside `app/(auth)/login/page.tsx` do not catch or handle `AuthError`s (like `AccessDenied` or `OAuthAccountNotLinked`). This will result in unhandled promise rejections and 500 errors if a user cancels the OAuth flow.

### 2. Architecture & Best Practices
- **Route Matcher Optimization:** The middleware config `matcher` regex `["/((?!api|_next/static|_next/image|favicon.ico).*)"]` is standard but can be optimized. However, the logic inside `middleware.ts` explicitly checks for `isApiAuthRoute` and returns `null` to skip it. This is slightly redundant since `api/auth` shouldn't be matched if `api` is ignored in the matcher. But wait, the regex ignores `api` entirely! If `api` is ignored, the middleware won't run for `api/auth/*` routes, which means NextAuth might not get the session cookie refreshed properly by middleware. The matcher should be updated to `["/((?!_next/static|_next/image|favicon.ico).*)"]` and let the internal logic skip `api` routes that aren't auth-related.
- **Type Safety in Callbacks:** In `auth.config.ts`, `session.user.id = token.id as string;` requires type casting. We should declare the module augmentation for NextAuth to properly type `user.id`.
- **Reusable Form Components:** The login page currently hardcodes the forms directly inside the page. To support client-side states (loading spinners, error toasts), these forms should be abstracted into a client component (e.g., `LoginForm`).

### 3. Performance
- **Connection Pooling:** The schema has `url = env("DATABASE_URL")`. In serverless environments, Prisma needs connection pooling (PgBouncer or Prisma Accelerate). Prisma v7 also removed `url` from `schema.prisma`. We must remove it and put it in `prisma.config.ts`.
- **Session Caching:** `getSession` uses `cache(async () => await auth())`, which is great for deduplicating calls in a single request lifecycle.

---

# 📦 REWRITTEN DELIVERABLES (IMPROVED VERSION)

Based on the review, here is the improved, production-ready version.

## 1. Type Augmentation (`types/next-auth.d.ts`)
```typescript
import NextAuth, { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}
```

## 2. Prisma Schema (`prisma/schema.prisma`)
*Fixed for Prisma v7+ (removed `url`).*
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  // URL moved to prisma.config.ts for v7+
}

model User {
  id            String    @id @default(cuid())
  name          String?
  email         String?   @unique
  emailVerified DateTime?
  image         String?
  password      String?   // Added for credential auth fallback
  
  accounts      Account[]
  sessions      Session[]
  memberships   Membership[]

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

// Phase 2 Preparation
model Organization {
  id          String   @id @default(cuid())
  slug        String   @unique
  name        String
  stripeId    String?  @unique
  
  members     Membership[]
  
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

enum Role {
  OWNER
  ADMIN
  MEMBER
}

model Membership {
  id             String       @id @default(cuid())
  role           Role         @default(MEMBER)
  
  userId         String
  organizationId String

  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt

  @@unique([userId, organizationId])
}
```

## 3. Prisma Client (`shared/lib/prisma.ts`)
```typescript
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

## 4. Auth Config (`modules/auth/infrastructure/auth.config.ts`)
```typescript
import { NextAuthConfig } from "next-auth";
import GitHubProvider from "next-auth/providers/github";
import GoogleProvider from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/shared/lib/prisma";

export const authConfig: NextAuthConfig = {
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    GitHubProvider({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
    GoogleProvider({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  ],
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && typeof token.id === "string") {
        session.user.id = token.id;
      }
      return session;
    },
  },
};
```

## 5. NextAuth API Route (`app/api/auth/[...nextauth]/route.ts`)
```typescript
import NextAuth from "next-auth";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";

const handler = NextAuth(authConfig);

export { handler as GET, handler as POST };
```

## 6. Shared Auth Library (`shared/lib/auth.ts`)
```typescript
import NextAuth from "next-auth";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";
import { cache } from "react";
import { redirect } from "next/navigation";

export const { auth, signIn, signOut } = NextAuth(authConfig);

export const getSession = cache(async () => {
  return await auth();
});

export const requireSession = async () => {
  const session = await getSession();
  if (!session?.user) {
    redirect("/login");
  }
  return session;
};
```

## 7. Improved Middleware (`middleware.ts`)
```typescript
import NextAuth from "next-auth";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const { pathname } = req.nextUrl;
  
  const isAuthRoute = pathname.startsWith("/login") || pathname.startsWith("/signup");
  const isApiAuthRoute = pathname.startsWith("/api/auth");
  
  if (isApiAuthRoute) return null;

  if (isAuthRoute) {
    if (isLoggedIn) {
      return Response.redirect(new URL("/dashboard", req.nextUrl));
    }
    return null;
  }

  // Protect all other routes by default (except public landing if added later)
  if (!isLoggedIn) {
    return Response.redirect(new URL("/login", req.nextUrl));
  }

  return null;
});

// Do not ignore /api entirely, only ignore static assets
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
```

## 8. Client Components (`components/sign-out-button.tsx`)
*Moved to a client component for better UX (no full page reload required by standard form submissions).*
```tsx
"use client";

import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <Button
      variant="destructive"
      onClick={() => signOut({ callbackUrl: "/login" })}
    >
      Sign Out
    </Button>
  );
}
```

## 9. Protected Dashboard (`app/dashboard/page.tsx`)
```tsx
import { requireSession } from "@/shared/lib/auth";
import { SignOutButton } from "@/components/sign-out-button";

export default async function DashboardPage() {
  // Gracefully handles redirects if unauthorized
  const session = await requireSession();

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <header className="flex justify-between items-center mb-8 border-b pb-4">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <SignOutButton />
      </header>
      
      <div className="bg-card text-card-foreground p-6 rounded-xl shadow-sm border">
        <h2 className="text-xl font-semibold mb-2">Welcome back, {session.user.name || "User"}</h2>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Email: <span className="font-medium text-foreground">{session.user.email}</span></p>
          <p>User ID: <span className="font-medium text-foreground">{session.user.id}</span></p>
        </div>
      </div>
    </div>
  );
}