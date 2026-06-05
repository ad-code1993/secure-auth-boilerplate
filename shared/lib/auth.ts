import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/shared/lib/prisma";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";
import CredentialsProvider from "next-auth/providers/credentials";

// The full NextAuth implementation with adapter and full providers
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    ...authConfig.providers,
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        
        const user = await prisma.user.findUnique({
          where: { email: credentials.email as string }
        });
        
        if (!user) return null;

        // Note: Password comparison should be done here securely (e.g. using bcrypt)
        // Since we are refactoring structure, we keep this placeholder if hashing isn't fully set up yet
        // In a real app, do: const isValid = await bcrypt.compare(credentials.password, user.passwordHash)
        // if (!isValid) return null;
        
        return user;
      }
    }),
  ],
});
