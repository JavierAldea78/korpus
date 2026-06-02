import { NextResponse, type NextRequest } from "next/server";
import { PublicApiError, logServerError, toPublicApiError } from "@/lib/errors";
import { getAuthenticatedRequest } from "@/lib/requestAuth";
import { getRunStore } from "@/services/runStore";

export const runtime = "nodejs";

type RouteContext = {
  params: {
    runId: string;
  };
};

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const authenticated = await getAuthenticatedRequest(request);
    const run = await getRunStore().getRun(context.params.runId);

    if (!run || run.userEmail !== authenticated.userEmail) {
      throw new PublicApiError("Run not found.", 404, "RUN_NOT_FOUND");
    }

    return NextResponse.json(run);
  } catch (error) {
    const publicError = toPublicApiError(error);
    logServerError("Run status lookup failed", error);

    return NextResponse.json(
      {
        status: "ERROR",
        code: publicError.code,
        error: publicError.message
      },
      {
        status: publicError.statusCode
      }
    );
  }
}
