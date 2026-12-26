import type { Metadata } from "next";

import Link from "next/link";
import { cookies } from "next/headers";

import { RETURN_COOKIE, safeReturnPath, SIGNED_IN_HOME } from "@/lib/auth-return";
import { Brandmark } from "@/components/brand/logo";
import { resetPasswordAction } from "@/app/actions";
import { FormMessage, Message } from "@/components/form-message";
import { AuthField, AuthShell } from "@/app/(auth-pages)/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = { title: "Set a new password" };

/**
 * Set a new password.
 *
 * Lives outside `(auth-pages)` because it is reached with a session in hand —
 * the recovery link has already signed the user in — but it is the same form
 * surface, so it borrows the same shell rather than growing a fourth look.
 *
 * The message sits under **Confirm password**: `resetPasswordAction` reports
 * two things, "they do not match" and "the update failed", and both are about
 * the second field or about the pair.
 */
export default async function ResetPassword(props: {
  searchParams: Promise<Message>;
}) {
  const searchParams = await props.searchParams;

  if ("success" in searchParams) {
    const returnTo = safeReturnPath((await cookies()).get(RETURN_COOKIE)?.value);
    return (
      <ResetFrame>
        <AuthShell
          title="Password updated"
          subtitle="Use the new one next time. You are signed in now."
        >
          <Button asChild variant="primary" className="w-full">
            <Link href={returnTo ?? SIGNED_IN_HOME}>Continue</Link>
          </Button>
        </AuthShell>
      </ResetFrame>
    );
  }

  const hasMessage =
    "error" in searchParams ||
    ("message" in searchParams && Boolean(searchParams.message));

  return (
    <ResetFrame>
      <AuthShell
        title="Set a new password"
        subtitle="Choose a password you have not used here before."
      >
        <form action={resetPasswordAction} className="flex flex-col gap-4">
          <AuthField label="New password" htmlFor="reset-password">
            <Input
              id="reset-password"
              type="password"
              name="password"
              autoComplete="new-password"
              placeholder="New password"
              minLength={6}
              required
            />
          </AuthField>

          <AuthField
            label="Confirm password"
            htmlFor="reset-confirm-password"
            message={
              hasMessage ? (
                <FormMessage
                  id="reset-confirm-message"
                  message={searchParams}
                />
              ) : null
            }
          >
            <Input
              id="reset-confirm-password"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Confirm password"
              minLength={6}
              required
              aria-invalid={"error" in searchParams}
              aria-describedby={
                "error" in searchParams
                  ? "reset-confirm-message"
                  : undefined
              }
            />
          </AuthField>

          <Button type="submit" variant="primary" className="w-full">
            Update password
          </Button>
        </form>
      </AuthShell>
    </ResetFrame>
  );
}

function ResetFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-5 py-5 sm:px-10 sm:py-8">
      <Brandmark />
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center py-12 outline-none"
      >
        <div className="w-full max-w-[380px]">{children}</div>
      </main>
    </div>
  );
}
