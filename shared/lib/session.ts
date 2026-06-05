import { auth } from "@/shared/lib/auth";
import { cache } from "react";
import { redirect } from "next/navigation";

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
