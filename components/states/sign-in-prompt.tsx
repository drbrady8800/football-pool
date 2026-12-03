import { HeaderSignInButton } from "@/components/auth/header-user-button";

// Shown in place of something only a signed-in player can do; "Sign in" comes back to this page.
export function SignInPrompt({ action }: { action: string }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-card border bg-card p-6">
      <p className="max-w-prose text-lg">Sign in to {action}.</p>
      <HeaderSignInButton />
    </div>
  );
}
