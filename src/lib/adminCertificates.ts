import authFetch from "./authFetch";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;

/** One row of GET /admin/certificates. */
export interface AdminCertificate {
  id?: number;
  certificate_id: string;
  created_at: string;
  template_id: number;
  recipient_name: string;
  recipient_email: string;
  issuer_name?: string | null;
  event_name?: string | null;
  event_date?: string | null;
  revoked?: boolean | null;
  revoked_at?: string | null;
  revoked_by?: string | null;
  revoke_reason?: string | null;
}

/** One template from GET /admin/templates (only the fields this page uses). */
export interface AdminTemplate {
  id: number;
  template_name?: string | null;
  event_name?: string | null;
}

/** Error with the HTTP status, so callers can react to 401/403/404. */
export class AdminRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "AdminRequestError";
    this.status = status;
  }
}

async function readDetail(res: Response): Promise<string | null> {
  const body = (await res.json().catch(() => null)) as { detail?: unknown; message?: unknown } | null;
  if (typeof body?.detail === "string" && body.detail.trim()) return body.detail;
  if (typeof body?.message === "string" && body.message.trim()) return body.message;
  return null;
}

function statusMessage(status: number, fallback: string): string {
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "Your account doesn't have permission to do this.";
  return fallback;
}

export async function fetchAdminCertificates(
  filters: { templateId?: string; recipientEmail?: string },
  signal?: AbortSignal,
): Promise<AdminCertificate[]> {
  const params = new URLSearchParams();
  if (filters.templateId) params.set("template_id", filters.templateId);
  if (filters.recipientEmail) params.set("recipient_email", filters.recipientEmail);
  const query = params.toString();

  const res = await authFetch(`${API}/admin/certificates${query ? `?${query}` : ""}`, { signal });
  if (!res.ok) {
    const detail = res.status === 401 || res.status === 403 ? null : await readDetail(res);
    throw new AdminRequestError(
      res.status,
      detail ?? statusMessage(res.status, "Couldn't load certificates."),
    );
  }

  const body = (await res.json()) as { certificates?: unknown };
  if (!Array.isArray(body.certificates)) {
    throw new AdminRequestError(res.status, "Couldn't load certificates.");
  }
  return body.certificates as AdminCertificate[];
}

export async function fetchAdminTemplates(signal?: AbortSignal): Promise<AdminTemplate[]> {
  const res = await authFetch(`${API}/admin/templates`, { signal });
  if (!res.ok) {
    throw new AdminRequestError(res.status, statusMessage(res.status, "Couldn't load templates."));
  }
  const body = (await res.json()) as { templates?: unknown };
  return Array.isArray(body.templates) ? (body.templates as AdminTemplate[]) : [];
}

export interface RevokeResult {
  message: string;
  certificate: AdminCertificate | null;
}

/**
 * Revokes (`revoked: true`) or restores (`revoked: false`) a certificate.
 *
 * `revoked_by` is never sent: the backend takes it from the admin's token.
 * The reason is trimmed and only sent when revoking.
 */
export async function setCertificateRevoked(
  certificateId: string,
  revoked: boolean,
  reason?: string,
): Promise<RevokeResult> {
  const trimmed = reason?.trim();
  const payload: { revoked: boolean; reason?: string } = { revoked };
  if (revoked && trimmed) payload.reason = trimmed;

  const res = await authFetch(
    `${API}/admin/certificates/${encodeURIComponent(certificateId)}/revoke`,
    { method: "POST", body: JSON.stringify(payload) },
  );

  if (!res.ok) {
    if (res.status === 404) {
      throw new AdminRequestError(404, "This certificate no longer exists. It may have been deleted.");
    }
    const detail = res.status === 401 || res.status === 403 ? null : await readDetail(res);
    throw new AdminRequestError(
      res.status,
      detail ??
        statusMessage(
          res.status,
          revoked ? "Couldn't revoke the certificate." : "Couldn't restore the certificate.",
        ),
    );
  }

  const body = (await res.json().catch(() => ({}))) as {
    message?: unknown;
    certificate?: unknown;
  };
  return {
    message:
      typeof body.message === "string" && body.message
        ? body.message
        : revoked
          ? "Certificate revoked successfully"
          : "Certificate revocation reverted",
    certificate:
      body.certificate && typeof body.certificate === "object"
        ? (body.certificate as AdminCertificate)
        : null,
  };
}
