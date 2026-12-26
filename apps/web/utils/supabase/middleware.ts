import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import {
  needsAccount,
  RETURN_COOKIE,
  RETURN_COOKIE_SECONDS,
  safeReturnPath,
  SIGNED_IN_HOME,
} from "@/lib/auth-return";

export const updateSession = async (request: NextRequest) => {
  // This `try/catch` block is only here for the interactive tutorial.
  // Feel free to remove once you have Supabase connected.
  try {
    // Create an unmodified response
    let response = NextResponse.next({
      request: {
        headers: request.headers,
      },
    });

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value),
            );
            response = NextResponse.next({
              request,
            });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            );
          },
        },
      },
    );

    // This will refresh session if expired - required for Server Components
    // https://supabase.com/docs/guides/auth/server-side/nextjs
    const user = await supabase.auth.getUser();

    const { pathname, search, searchParams } = request.nextUrl;
    // A failed request to the auth server is not a signed-out reader.
    const status = user.error?.status ?? 0;
    const signedOut =
      !user.data.user &&
      (!user.error || user.error.name === "AuthSessionMissingError" ||
        (status >= 400 && status < 500 && status !== 429));

    // Rotated session cookies live on `response`; a redirect has to carry them
    // or the next request arrives with a token that has already been spent.
    const redirectTo = (path: string) => {
      const redirect = NextResponse.redirect(new URL(path, request.url));
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      return redirect;
    };

    if (pathname.startsWith("/protected") && user.error) {
      return redirectTo("/sign-in");
    }

    if (needsAccount(pathname) && signedOut) {
      return redirectTo(`/sign-in?redirect_to=${encodeURIComponent(pathname + search)}`);
    }

    if (pathname === "/" && !user.error) {
      return redirectTo(SIGNED_IN_HOME);
    }

    const returnTo =
      pathname === "/sign-in" || pathname === "/sign-up"
        ? safeReturnPath(searchParams.get("redirect_to"))
        : undefined;
    if (returnTo) {
      response.cookies.set(RETURN_COOKIE, returnTo, {
        httpOnly: true,
        maxAge: RETURN_COOKIE_SECONDS,
        path: "/",
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
      });
    }

    return response;
  } catch (e) {
    // If you are here, a Supabase client could not be created!
    // This is likely because you have not set up environment variables.
    // Check out http://localhost:3000 for Next Steps.
    return NextResponse.next({
      request: {
        headers: request.headers,
      },
    });
  }
};
