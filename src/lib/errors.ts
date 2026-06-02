type MaybeGoogleError = {
  code?: number;
  status?: number;
  response?: {
    status?: number;
    data?: {
      error?: string;
      error_description?: string;
      message?: string;
    };
  };
  message?: string;
};

export class PublicApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
  }
}

export function toPublicApiError(error: unknown): PublicApiError {
  if (error instanceof PublicApiError) {
    return error;
  }

  const googleError = error as MaybeGoogleError;
  const status = googleError.response?.status ?? googleError.status ?? googleError.code;
  const apiMessage =
    googleError.response?.data?.message ??
    googleError.response?.data?.error_description ??
    googleError.message;

  if (status === 401) {
    return new PublicApiError("OAuth token expired. Please sign in again.", 401, "OAUTH_TOKEN_EXPIRED");
  }

  if (status === 403) {
    return new PublicApiError(
      "Drive permission denied. Confirm the Google Drive API is enabled and the OAuth client uses the drive.file scope.",
      403,
      "DRIVE_PERMISSION_DENIED"
    );
  }

  if (apiMessage?.toLowerCase().includes("invalid_grant")) {
    return new PublicApiError("OAuth token expired. Please sign in again.", 401, "OAUTH_TOKEN_EXPIRED");
  }

  return new PublicApiError("Corpus generation failed.", 500, "CORPUS_GENERATION_FAILED");
}

export function logServerError(context: string, error: unknown): void {
  const maybeError = error as MaybeGoogleError;

  console.error(context, {
    message: maybeError.message,
    code: maybeError.code,
    status: maybeError.status ?? maybeError.response?.status,
    googleError: maybeError.response?.data?.error
  });
}
