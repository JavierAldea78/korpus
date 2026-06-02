import type { NextRequest } from "next/server";
import type { JWT } from "next-auth/jwt";
import { getToken } from "next-auth/jwt";
import { isAccessTokenExpired, refreshAccessToken } from "@/lib/auth";
import { PublicApiError } from "@/lib/errors";

export type AuthenticatedRequest = {
  userEmail: string;
  token: JWT;
};

export type AuthenticatedDriveRequest = AuthenticatedRequest & {
  accessToken: string;
};

export async function getAuthenticatedRequest(
  request: NextRequest
): Promise<AuthenticatedRequest> {
  const token = (await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET
  })) as JWT | null;

  if (!token) {
    throw new PublicApiError("Not signed in. Please sign in with Google.", 401, "NOT_SIGNED_IN");
  }

  const userEmail = token.email?.trim().toLowerCase();
  if (!userEmail) {
    throw new PublicApiError("Authenticated Google profile is missing an email address.", 401, "AUTH_EMAIL_MISSING");
  }

  return {
    userEmail,
    token
  };
}

export async function getAuthenticatedDriveRequest(
  request: NextRequest
): Promise<AuthenticatedDriveRequest> {
  const authenticated = await getAuthenticatedRequest(request);
  const usableToken = isAccessTokenExpired(authenticated.token)
    ? await refreshAccessToken(authenticated.token)
    : authenticated.token;

  if (usableToken.error || !usableToken.accessToken) {
    throw new PublicApiError("OAuth token expired. Please sign in again.", 401, "OAUTH_TOKEN_EXPIRED");
  }

  return {
    ...authenticated,
    token: usableToken,
    accessToken: usableToken.accessToken
  };
}
