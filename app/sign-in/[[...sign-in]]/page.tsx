import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

import { AuthScreen } from "@/components/auth/auth-screen";

export const metadata = {
  title: "Sign in to Big George's Football Pool"
};

export default function SignInPage() {
  return (
    <AuthScreen scoring>
      <Suspense>
        <SignIn withSignUp path="/sign-in" fallbackRedirectUrl="/continue" signUpFallbackRedirectUrl="/continue" />
      </Suspense>
    </AuthScreen>
  );
}
