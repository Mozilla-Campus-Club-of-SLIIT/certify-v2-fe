import authFetch from "./authFetch";
import { parseCsv } from "./csv";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;

/** Most rows accepted in one upload, to keep a single request reasonable. */
export const MAX_BULK_ROWS = 1000;
/** Largest CSV file read in the browser. */
export const MAX_CSV_BYTES = 2 * 1024 * 1024;

export const REQUIRED_COLUMNS = ["recipient_name", "recipient_email"] as const;

/** The backend's bulk endpoint only takes these per recipient. */
const SAMPLE_ROWS = [
  ["recipient_name", "recipient_email"],
  ["Jane Perera", "jane.perera@example.com"],
  ["Kasun Silva", "kasun.silva@example.com"],
];

export function sampleCsv(): string {
  return SAMPLE_ROWS.map((r) => r.join(",")).join("\r\n") + "\r\n";
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface BulkRow {
  /** Line number in the file (the header is line 1). */
  line: number;
  recipient_name: string;
  recipient_email: string;
  errors: string[];
  warnings: string[];
}

export interface ParsedCsv {
  rows: BulkRow[];
  /** Columns in the file that are not sent to the backend. */
  ignoredColumns: string[];
}

export class CsvError extends Error {}

/** Reads the CSV text and checks each row. Throws CsvError for file-level problems. */
export function parseRecipientsCsv(text: string): ParsedCsv {
  const table = parseCsv(text);
  if (table.length === 0) throw new CsvError("The file is empty.");

  const header = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) {
    throw new CsvError(
      `Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. ` +
        "The first row must be a header with recipient_name and recipient_email.",
    );
  }

  // Keep each row's line number in the file, then drop rows with only blank cells.
  const body = table
    .slice(1)
    .map((cells, i) => ({ cells, line: i + 2 }))
    .filter(({ cells }) => cells.some((c) => c.trim() !== ""));
  if (body.length === 0) throw new CsvError("The file has a header but no recipients.");
  if (body.length > MAX_BULK_ROWS) {
    throw new CsvError(
      `The file has ${body.length} recipients. Upload at most ${MAX_BULK_ROWS} at a time.`,
    );
  }

  const nameIdx = header.indexOf("recipient_name");
  const emailIdx = header.indexOf("recipient_email");
  const ignoredColumns = table[0]
    .map((h) => h.trim())
    .filter((h, i) => h && i !== nameIdx && i !== emailIdx);

  const seenEmails = new Map<string, number>();
  const rows = body.map(({ cells, line }) => {
    const recipient_name = (cells[nameIdx] ?? "").trim();
    const recipient_email = (cells[emailIdx] ?? "").trim();
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!recipient_name) errors.push("Name is empty");
    if (!recipient_email) errors.push("Email is empty");
    else if (!EMAIL_PATTERN.test(recipient_email)) errors.push("Email is not valid");

    const key = recipient_email.toLowerCase();
    if (recipient_email && seenEmails.has(key)) {
      warnings.push(`Same email as line ${seenEmails.get(key)}`);
    } else if (recipient_email) {
      seenEmails.set(key, line);
    }

    return { line, recipient_name, recipient_email, errors, warnings };
  });

  return { rows, ignoredColumns };
}

export interface IssuedCertificate {
  certificate_id: string;
  recipient_name: string;
  recipient_email: string;
}

export interface BulkIssueResult {
  message: string;
  certificates: IssuedCertificate[];
}

export class BulkIssueError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "BulkIssueError";
    this.status = status;
  }
}

/**
 * POST /admin/certificates/bulk. The backend inserts every recipient in one
 * batch: either all are issued or none are.
 */
export async function issueCertificatesBulk(request: {
  template_id: number;
  recipients: Array<{ recipient_name: string; recipient_email: string }>;
  event_name?: string;
  event_date?: string;
}): Promise<BulkIssueResult> {
  const res = await authFetch(`${API}/admin/certificates/bulk`, {
    method: "POST",
    body: JSON.stringify(request),
  });

  const body = (await res.json().catch(() => ({}))) as {
    message?: unknown;
    detail?: unknown;
    certificates?: unknown;
    certificate_ids?: unknown;
  };

  if (!res.ok) {
    let message: string;
    if (res.status === 401) message = "Your session has expired. Please sign in again.";
    else if (res.status === 403) message = "Your account doesn't have permission to issue certificates.";
    else if (typeof body.detail === "string" && body.detail.trim()) message = body.detail;
    else if (Array.isArray(body.detail)) {
      message =
        body.detail
          .map((d: { msg?: unknown; loc?: unknown }) => {
            if (typeof d?.msg !== "string") return null;
            const loc = Array.isArray(d.loc) ? d.loc.filter((p) => p !== "body").join(".") : "";
            return loc ? `${loc}: ${d.msg}` : d.msg;
          })
          .filter(Boolean)
          .join("; ") || `The server rejected the request (${res.status}).`;
    } else message = `The server returned an error (${res.status}). No certificates were issued.`;
    throw new BulkIssueError(res.status, message);
  }

  let certificates: IssuedCertificate[] = [];
  if (Array.isArray(body.certificates)) {
    certificates = (body.certificates as Partial<IssuedCertificate>[])
      .filter((c) => typeof c?.certificate_id === "string")
      .map((c) => ({
        certificate_id: c.certificate_id as string,
        recipient_name: c.recipient_name ?? "",
        recipient_email: c.recipient_email ?? "",
      }));
  } else if (Array.isArray(body.certificate_ids)) {
    certificates = (body.certificate_ids as unknown[])
      .filter((id): id is string => typeof id === "string")
      .map((id, i) => ({
        certificate_id: id,
        recipient_name: request.recipients[i]?.recipient_name ?? "",
        recipient_email: request.recipients[i]?.recipient_email ?? "",
      }));
  }

  return {
    message:
      typeof body.message === "string" && body.message
        ? body.message
        : `Issued ${certificates.length} certificates`,
    certificates,
  };
}
