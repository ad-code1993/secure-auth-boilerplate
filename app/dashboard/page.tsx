import { requireSession } from "@/shared/lib/session";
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
