/**
 * Client for POST /admin/certificates/{certificate_id}/revoke.
 *
 * Body: { revoked: boolean, reason?: string }. The backend sets `revoked_by`
 * from the admin's token, so it is never sent from here.
 */

import authFetch from "./authFetch";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;

/** Certificate row as the revoke endpoint and GET /admin/certificates return it. */
export interface RevokedCertificate {
    certificate_id: string;
    revoked?: boolean | null;
    revoked_at?: string | null;
    revoked_by?: string | null;
    revoke_reason?: string | null;
    [key: string]: unknown;
}

export interface RevokeResult {
    message: string;
    certificate?: RevokedCertificate;
}

export class RevokeError extends Error {
    readonly status: number;
    constructor(status: number, message: string) {
        super(message);
        this.name = "RevokeError";
        this.status = status;
    }
}

/** Pulls a readable message out of a FastAPI error body (`detail` string or validation list). */
function errorMessage(body: unknown): string | undefined {
    if (!body || typeof body !== "object") return undefined;
    const { detail, message } = body as { detail?: unknown; message?: unknown };
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
        const parts = detail
            .map((d) => (d && typeof d === "object" ? (d as { msg?: unknown }).msg : undefined))
            .filter((m): m is string => typeof m === "string");
        if (parts.length) return parts.join("; ");
    }
    if (typeof message === "string") return message;
    return undefined;
}

/**
 * Revokes (`revoked: true`) or restores (`revoked: false`) a certificate.
 * Throws a RevokeError with the HTTP status on failure; 404 means the
 * certificate no longer exists.
 */
export async function setCertificateRevoked(
    certificateId: string,
    revoked: boolean,
    reason?: string,
): Promise<RevokeResult> {
    const payload: { revoked: boolean; reason?: string } = { revoked };
    const trimmed = reason?.trim();
    if (revoked && trimmed) payload.reason = trimmed;

    let res: Response;
    try {
        res = await authFetch(
            `${API}/admin/certificates/${encodeURIComponent(certificateId)}/revoke`,
            { method: "POST", body: JSON.stringify(payload) },
        );
    } catch {
        throw new RevokeError(0, "Couldn't reach the server. Check your connection and try again.");
    }

    const body: unknown = await res.json().catch(() => undefined);

    if (!res.ok) {
        const detail = errorMessage(body);
        switch (res.status) {
            case 404:
                throw new RevokeError(404, "Certificate not found. It may have been deleted.");
            case 401:
                throw new RevokeError(401, "Your session has expired. Sign in again to continue.");
            case 403:
                throw new RevokeError(403, "Your account isn't allowed to revoke certificates.");
            default:
                throw new RevokeError(
                    res.status,
                    detail ?? `Request failed (${res.status}). Please try again.`,
                );
        }
    }

    const data = (body ?? {}) as { message?: unknown; certificate?: unknown };
    return {
        message:
            typeof data.message === "string"
                ? data.message
                : revoked
                  ? "Certificate revoked successfully"
                  : "Certificate revocation reverted",
        certificate:
            data.certificate && typeof data.certificate === "object"
                ? (data.certificate as RevokedCertificate)
                : undefined,
    };
}
