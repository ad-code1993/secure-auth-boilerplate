# 📦 PHASE 1 (MVP) DELIVERABLES

This document contains the production-ready implementation code for the Phase 1 Core Authentication module, adhering to the architecture principles.

---

## 1. Environment Variables (`env.ts` / `.env`)

```typescript
// env.ts
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_SECRET: z.string().min(1),
  AUTH_GITHUB_ID: z.string().min(1),
  AUTH_GITHUB_SECRET: z.string().min(1),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
});

export const env = envSchema.parse(process.env);
```

---

## 2. Prisma Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id            String    @id @default(cuid())
  name          String?
  email         String?   @unique
  emailVerified DateTime?
  image         String?
  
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

---

## 3. Prisma Client Infrastructure (`shared/lib/prisma.ts`)

```typescript
// shared/lib/prisma.ts
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

---

## 4. Auth.js Infrastructure (`modules/auth/infrastructure/auth.config.ts`)

```typescript
// modules/auth/infrastructure/auth.config.ts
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
        // Future: token.orgId = user.defaultOrgId;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
};
```

---

## 5. Next.js Auth API Route (`app/api/auth/[...nextauth]/route.ts`)

```typescript
// app/api/auth/[...nextauth]/route.ts
import NextAuth from "next-auth";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";

const handler = NextAuth(authConfig);

export { handler as GET, handler as POST };
```

---

## 6. Shared Auth Library (`shared/lib/auth.ts`)

```typescript
// shared/lib/auth.ts
import NextAuth from "next-auth";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";
import { cache } from "react";

export const { auth, signIn, signOut } = NextAuth(authConfig);

// Memoized session fetcher for Server Components
export const getSession = cache(async () => {
  return await auth();
});

export const requireSession = async () => {
  const session = await getSession();
  if (!session?.user) {
    throw new Error("Unauthorized");
  }
  return session;
};
```

---

## 7. Middleware Route Protection (`middleware.ts`)

```typescript
// middleware.ts
import NextAuth from "next-auth";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const isAuthRoute = req.nextUrl.pathname.startsWith("/login") || req.nextUrl.pathname.startsWith("/register");
  const isApiAuthRoute = req.nextUrl.pathname.startsWith("/api/auth");
  
  if (isApiAuthRoute) return null;

  if (isAuthRoute) {
    if (isLoggedIn) {
      return Response.redirect(new URL("/dashboard", req.nextUrl));
    }
    return null;
  }

  if (!isLoggedIn && !isAuthRoute) {
    return Response.redirect(new URL("/login", req.nextUrl));
  }

  return null;
});

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
```

---

## 8. Login Page UI (`app/(auth)/login/page.tsx`)

```tsx
// app/(auth)/login/page.tsx
import { signIn } from "@/shared/lib/auth";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="w-full max-w-md p-8 space-y-6 bg-white rounded-lg shadow-md">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Sign in to your account</h1>
          <p className="mt-2 text-sm text-gray-600">Welcome back to the platform</p>
        </div>
        
        <div className="space-y-4">
          <form
            action={async () => {
              "use server";
              await signIn("github", { redirectTo: "/dashboard" });
            }}
          >
            <Button className="w-full" variant="outline" type="submit">
              Sign in with GitHub
            </Button>
          </form>

          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/dashboard" });
            }}
          >
            <Button className="w-full" variant="outline" type="submit">
              Sign in with Google
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
```

---

## 9. Protected Dashboard (`app/dashboard/page.tsx`)

```tsx
// app/dashboard/page.tsx
import { requireSession } from "@/shared/lib/auth";
import { SignOutButton } from "@/modules/auth/application/components/SignOutButton";

export default async function DashboardPage() {
  const session = await requireSession();

  return (
    <div className="p-8">
      <header className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <SignOutButton />
      </header>
      
      <div className="bg-white p-6 rounded-lg shadow border">
        <h2 className="text-xl font-semibold mb-4">Welcome, {session.user.name}</h2>
        <p className="text-gray-600">Email: {session.user.email}</p>
        <p className="text-gray-600">User ID: {session.user.id}</p>
        <p className="mt-4 text-sm text-green-600 font-medium">
          ✅ Authentication is working properly. Route protection is active.
        </p>
      </div>
    </div>
  );
}
```

---

## 10. Sign Out Action (`modules/auth/application/components/SignOutButton.tsx`)

```tsx
// modules/auth/application/components/SignOutButton.tsx
import { signOut } from "@/shared/lib/auth";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <Button variant="destructive" type="submit">
        Sign Out
      </Button>
    </form>
  );
}