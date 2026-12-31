type ServerError = { message?: string; data?: { code?: string; httpStatus?: number } };

/** Why something failed, in words for the person using the site. */
export function describeError(error: unknown): string {
  const { data, message } = (error ?? {}) as ServerError;

  if (!data) {
    // No structured answer: the request never arrived, or something other than our API replied.
    return navigator.onLine
      ? 'The server can’t be reached. It may be down; try again in a moment.'
      : 'You’re offline. Check your connection and try again.';
  }
  // The API writes a readable message for every error it raises on purpose.
  return message || `The server answered with an error (${data.httpStatus ?? data.code}).`;
}

/** A 4xx answer: asking again won't change it. */
export const isRejection = (error: unknown) => {
  const status = (error as ServerError).data?.httpStatus;
  return status !== undefined && status >= 400 && status < 500;
};

/** Messages for the `?error=` code a failed sign-in comes back with. */
export function describeSignInError(code: string) {
  const reasons: Record<string, string> = {
    access_denied: 'you cancelled, or didn’t give permission',
    state_mismatch: 'the sign-in took too long or was opened in another browser',
    account_not_linked: 'that email already belongs to an account that isn’t linked to Google',
  };
  return `Sign-in failed: ${reasons[code] ?? `Google or the server reported “${code.replaceAll('_', ' ')}”`}. Please try again.`;
}
