import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { makeRedirectUri } from 'expo-auth-session';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { AppState } from 'react-native';
import { shareKeys as defaultShareKeys } from '@/lib/share-key-client';
import type { ShareKeyManager } from '@/lib/share-key';
import { clearBookmarkCache } from '@/lib/bookmark-cache';
import { searchHistory } from '@/lib/search-history';
import { linkMessage, linkProblem, type LinkProblem } from '@/lib/auth-errors';
import { isAuthCallback } from '@/lib/auth-link';

// Required for web only
WebBrowser.maybeCompleteAuthSession();

// The system keeps handing back the link that started the app, also when the screens are rebuilt.
const handledLaunchUrls = new Set<string>();

// Only the access token's own expiry is read here. The service still checks the token.
function isPast(token: string) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

type AuthContextType = {
  session: Session | null;
  user: User | null;
  ownerEpoch: number;
  isLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  signOutBusy: boolean;
  signOutError: string;
  isReauthenticating: boolean;
  requireSignIn: () => void;
  sendMagicLink: (email: string) => Promise<void>;
  /** Why the last email link did not sign the reader in. A new object each time one fails. */
  linkFailure?: { message: string };
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function AuthProvider({ children, shareKeys = defaultShareKeys }: { children: React.ReactNode; shareKeys?: ShareKeyManager }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [ownerEpoch, setOwnerEpoch] = useState(0);
  const [isReauthenticating, setIsReauthenticating] = useState(false);
  const owner = useRef<string | null>(null);
  const explicitSignIn = useRef(false);
  const [linkFailure, setLinkFailure] = useState<{ message: string }>();
  const reauthenticating = useRef(false);
  reauthenticating.current = isReauthenticating;
  const inGoogle = useRef(false);
  const openingLinks = useRef(new Set<string>());
  const linkQueue = useRef(Promise.resolve());
  const observeSession = React.useCallback((next: Session | null) => {
    const id = next?.user.id ?? null;
    if (owner.current !== id) {
      owner.current = id;
      setOwnerEpoch(epoch => epoch + 1);
    }
    setSession(next);
    setUser(next?.user ?? null);
  }, []);

  useEffect(() => {
    if (user) {
      shareKeys.activate(user.id);
      void shareKeys.ensure(user.id).catch(() => {});
    }
  }, [user?.id, shareKeys]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active' && user) void shareKeys.ensure(user.id).catch(() => {});
    });
    return () => listener.remove();
  }, [user?.id, shareKeys]);

  const [signOutBusy, setSignOutBusy] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const signOutRequest = useRef<Promise<void> | null>(null);

  // Generate the redirect URI for OAuth
  // Use the custom scheme for native apps
  const redirectTo = makeRedirectUri({
    scheme: 'cosmicdolphin',
    path: 'auth/callback',
  });

  // Handle deep link URL and create session
  const createSessionFromUrl = async (url: string) => {
    const { params, errorCode } = QueryParams.getQueryParams(url);

    if (errorCode) throw new Error('The sign-in link carried an error');

    const { access_token, refresh_token } = params;

    if (!access_token) return null;
    explicitSignIn.current = true;

    const { data, error } = await supabase.auth.setSession({
      access_token,
      refresh_token,
    });

    if (error) {
      explicitSignIn.current = false;
      throw error;
    }

    return data.session;
  };

  const isSignedIn = async () => !!(await supabase.auth.getSession()).data.session && !reauthenticating.current;

  // Signs in from a link, or says why it could not. A signed-in reader has
  // what the link was for, so an old one is left alone.
  const openLink = async (url: string) => {
    const callback = isAuthCallback(url);
    let problem: LinkProblem | undefined;
    try {
      const { params } = QueryParams.getQueryParams(url);
      if (callback && (params.error || params.error_code || params.error_description)) {
        problem = linkProblem({ code: params.error_code });
      } else if (params.access_token && !params.refresh_token) {
        problem = 'incomplete';
      } else if (params.access_token) {
        // Refreshing a spent session fails, and Supabase then drops the one the reader has.
        if (isPast(params.access_token) && await isSignedIn()) return;
        await createSessionFromUrl(url);
      } else if (callback && !params.message) {
        problem = 'incomplete';
      }
    } catch (error) {
      problem = linkProblem(error);
    }
    if (!problem) return;
    // The kind only: a link, and the errors about one, can carry tokens.
    console.warn('A sign-in link did not work:', problem);
    if (await isSignedIn()) return;
    setLinkFailure({ message: linkMessage(problem) });
  };

  // Handle incoming deep links
  useEffect(() => {
    const handleDeepLink = ({ url }: { url: string }) => {
      // Android also sends Google's return here. The Google request answers for that one.
      if ((inGoogle.current && isAuthCallback(url)) || openingLinks.current.has(url)) return;
      openingLinks.current.add(url);
      // One at a time, or an old link could undo the session a newer one just made.
      linkQueue.current = linkQueue.current
        .then(() => openLink(url))
        .catch(() => console.warn('A sign-in link did not work'))
        .finally(() => { openingLinks.current.delete(url); });
    };

    // Listen for deep links
    const subscription = Linking.addEventListener('url', handleDeepLink);

    // Check for initial URL (app opened via deep link)
    Linking.getInitialURL().then((url) => {
      if (url && !handledLaunchUrls.has(url)) {
        handledLaunchUrls.add(url);
        handleDeepLink({ url });
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Initialize auth state
  useEffect(() => {
    let authChanged = false;
    let mounted = true;
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (authChanged || !mounted) return;
      observeSession(session);
      setIsLoading(false);
    }).catch((error) => {
      console.error('AuthProvider: could not read the session', error);
      setIsLoading(false);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        authChanged = true;
        if (!mounted) return;
        if (event === 'SIGNED_IN' && session && (explicitSignIn.current || owner.current !== session.user.id)) {
          if (owner.current === session.user.id) setOwnerEpoch(epoch => epoch + 1);
          void searchHistory.purge(session.user.id).catch(() => {});
          explicitSignIn.current = false;
        }
        if (event === 'SIGNED_OUT' && owner.current) {
          void searchHistory.purge(owner.current).catch(() => {});
        }
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setIsReauthenticating(false);
        if (event === 'SIGNED_IN') setLinkFailure(undefined);
        observeSession(session);
        setIsLoading(false);
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [observeSession]);

  // Each of these throws when it fails. The screen that asked says so, beside the form.
  const signInWithGoogle = async () => {
    setLinkFailure(undefined);
    explicitSignIn.current = true;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) throw error;
    inGoogle.current = true;
    try {
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      // Closing the browser is the reader's choice, not a failure.
      if (result.type === 'success' && !(await createSessionFromUrl(result.url))) {
        throw new Error('Google returned no session');
      }
    } finally {
      inGoogle.current = false;
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setLinkFailure(undefined);
    explicitSignIn.current = true;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUpWithEmail = async (email: string, password: string) => {
    setLinkFailure(undefined);
    const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
    if (error) throw error;
  };

  // Revocation is acknowledged while the owner JWT and session still exist.
  const signOut = (): Promise<void> => {
    if (signOutRequest.current) return signOutRequest.current;
    const signedInUserId = user?.id;
    if (!signedInUserId) return Promise.resolve();
    setSignOutBusy(true);
    setSignOutError('');
    void searchHistory.purge(signedInUserId).catch(() => {});
    const pending = shareKeys.signOut(signedInUserId, async () => {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      observeSession(null);
      await clearBookmarkCache(signedInUserId);
    }).catch(() => {
      setSignOutError('Connect to finish signing out');
    }).finally(() => {
      setSignOutBusy(false);
      signOutRequest.current = null;
    });
    signOutRequest.current = pending;
    return pending;
  };

  const sendMagicLink = async (email: string) => {
    setLinkFailure(undefined);
    explicitSignIn.current = true;
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
    if (error) throw error;
  };

  const value: AuthContextType = {
    session,
    user,
    ownerEpoch,
    isLoading,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signOut,
    signOutBusy,
    signOutError,
    isReauthenticating,
    requireSignIn: () => setIsReauthenticating(true),
    sendMagicLink,
    linkFailure,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
