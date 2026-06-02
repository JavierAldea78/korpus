import type { Account, NextAuthOptions } from "next-auth";
import type { JWT } from "next-auth/jwt";
import GoogleProvider from "next-auth/providers/google";

export const googleDriveScope =
  "openid email profile https://www.googleapis.com/auth/drive.file";

function googleClientId(): string {
  return process.env.GOOGLE_CLIENT_ID || "missing-google-client-id";
}

function googleClientSecret(): string {
  return process.env.GOOGLE_CLIENT_SECRET || "missing-google-client-secret";
}

function getAccessTokenExpiry(account: Account): number | undefined {
  return account.expires_at ? account.expires_at * 1000 : undefined;
}

export function isAccessTokenExpired(token: JWT): boolean {
  if (!token.accessToken) {
    return true;
  }

  if (!token.accessTokenExpires) {
    return false;
  }

  return Date.now() >= token.accessTokenExpires - 60_000;
}

export async function refreshAccessToken(token: JWT): Promise<JWT> {
  if (!token.refreshToken) {
    return {
      ...token,
      error: "RefreshAccessTokenError"
    };
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      client_id: googleClientId(),
      client_secret: googleClientSecret(),
      grant_type: "refresh_token",
      refresh_token: token.refreshToken
    })
  });

  const refreshedToken = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    error?: string;
  };

  if (!response.ok || !refreshedToken.access_token) {
    return {
      ...token,
      error: "RefreshAccessTokenError"
    };
  }

  return {
    ...token,
    accessToken: refreshedToken.access_token,
    accessTokenExpires: Date.now() + (refreshedToken.expires_in ?? 3600) * 1000,
    refreshToken: refreshedToken.refresh_token ?? token.refreshToken,
    error: undefined
  };
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt"
  },
  providers: [
    GoogleProvider({
      clientId: googleClientId(),
      clientSecret: googleClientSecret(),
      authorization: {
        params: {
          scope: googleDriveScope,
          access_type: "offline",
          prompt: "consent",
          include_granted_scopes: "true",
          response_type: "code"
        }
      }
    })
  ],
  callbacks: {
    async jwt({ token, account }) {
      if (account) {
        return {
          ...token,
          accessToken: account.access_token,
          accessTokenExpires: getAccessTokenExpiry(account),
          refreshToken: account.refresh_token ?? token.refreshToken,
          error: undefined
        };
      }

      if (!isAccessTokenExpired(token)) {
        return token;
      }

      return refreshAccessToken(token);
    },
    async session({ session, token }) {
      if (token.error) {
        session.error = token.error;
      }

      return session;
    }
  },
  pages: {
    signIn: "/"
  }
};
