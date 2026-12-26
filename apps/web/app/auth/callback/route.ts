import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { RETURN_COOKIE, safeReturnPath, SIGNED_IN_HOME } from "@/lib/auth-return";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const origin = process.env.NEXT_PUBLIC_BASE_URL || requestUrl.origin;
  const redirectTo = safeReturnPath(requestUrl.searchParams.get("redirect_to"));

  if (code) {
    const cookieStore = await cookies();
    const returnTo = redirectTo ?? safeReturnPath(cookieStore.get(RETURN_COOKIE)?.value);
    const response = NextResponse.redirect(`${origin}${returnTo ?? SIGNED_IN_HOME}`);
    // A password reset stops on the way, so the page asked for has to wait.
    if (!redirectTo) response.cookies.delete(RETURN_COOKIE);

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              response.cookies.set(name, value, options);
            });
          },
        },
        auth: {
          autoRefreshToken: false,
          persistSession: true,
        },
      },
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error("Auth callback error:", error.message);
      const errorUrl = new URL("/sign-in", origin);
      errorUrl.searchParams.set(
        "error",
        "That link didn't work. It may be old or already used. Sign in, or ask for a new one.",
      );
      if (redirectTo) errorUrl.searchParams.set("redirect_to", redirectTo);
      return NextResponse.redirect(errorUrl.toString());
    }

    return response;
  }

  return NextResponse.redirect(`${origin}${redirectTo ?? ""}`);
}
