const API = import.meta.env.VITE_PUBLIC_BACKEND_API;

/** One certificate as GET /certificate/{id} returns it. */
export interface CertificateVerification {
  certificate_id: string;
  recipient_name: string;
  course_name: string | null;
  event_name: string | null;
  event_date: string | null;
  issuer_name: string | null;
  is_valid: boolean;
  revoked: boolean;
  revoked_at: string | null;
  revoke_reason: string | null;
}

/** Full response body of GET /certificate/{id}. */
export interface CertificateVerificationResponse {
  ok: boolean;
  certificate: CertificateVerification;
}

export type VerificationResult =
  | { status: "found"; certificate: CertificateVerification }
  | { status: "not-found" }
  | { status: "unavailable" };

/**
 * Looks up a certificate's public details.
 *
 * Returns "unavailable" (instead of throwing) for network errors, 5xx and
 * unexpected bodies, so the page can still try to show the PDF preview.
 * Abort errors are re-thrown so the caller can ignore them.
 */
export async function fetchCertificateVerification(
  certificateId: string,
  signal?: AbortSignal,
): Promise<VerificationResult> {
  let response: Response;
  try {
    response = await fetch(`${API}/certificate/${encodeURIComponent(certificateId)}`, { signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    return { status: "unavailable" };
  }

  if (response.status === 404) return { status: "not-found" };
  if (!response.ok) return { status: "unavailable" };

  const body: unknown = await response.json().catch(() => undefined);
  const certificate = (body as Partial<CertificateVerificationResponse> | undefined)?.certificate;
  if (!certificate || typeof certificate !== "object" || typeof certificate.revoked !== "boolean") {
    return { status: "unavailable" };
  }

  return { status: "found", certificate };
}