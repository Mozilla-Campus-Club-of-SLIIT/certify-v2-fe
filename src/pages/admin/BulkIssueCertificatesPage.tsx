import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import authFetch from "../../lib/authFetch";
import { useAuth } from "../../lib/useAuth";
import { downloadText, toCsv } from "../../lib/csv";
import {
  BulkIssueError,
  CsvError,
  MAX_BULK_ROWS,
  MAX_CSV_BYTES,
  issueCertificatesBulk,
  parseRecipientsCsv,
  sampleCsv,
  type BulkRow,
} from "../../lib/bulkIssue";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;
const font = "font-['Poppins',system-ui,sans-serif]";
const inputClass =
  "w-full h-[34px] bg-[#F5F5F5] rounded-[6px] border-none px-3 text-[12px] outline-none text-[#1E1E1E] placeholder:text-[#A6A6A6] focus:ring-2 focus:ring-[#F47624] transition-all";

interface Template {
  id: number;
  template_name?: string | null;
  event_name?: string | null;
}

type Outcome =
  | { status: "issued"; certificateId: string }
  | { status: "skipped"; reason: string };

interface Summary {
  message: string;
  rows: Array<BulkRow & { outcome: Outcome }>;
}

function Field({
  label,
  htmlFor,
  required,
  hint,
  children,
}: Readonly<{ label: string; htmlFor?: string; required?: boolean; hint?: string; children: React.ReactNode }>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="font-medium text-[12px] tracking-[0.02em] text-[#1E1E1E]">
        {label}
        {required && <span className="text-[#E53935]">*</span>}
      </label>
      {children}
      {hint && <span className="text-[11px] text-[#8C8C8C]">{hint}</span>}
    </div>
  );
}

export default function BulkIssueCertificatesPage() {
  const { promptSignIn } = useAuth();
  const [searchParams] = useSearchParams();

  const [templates, setTemplates] = useState<Template[]>([]);
  const [templatesState, setTemplatesState] = useState<"loading" | "ready" | "error">("loading");
  const [templateId, setTemplateId] = useState(() => {
    const preselected = searchParams.get("template_id") ?? "";
    return /^\d+$/.test(preselected) ? preselected : "";
  });
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("");

  const [fileName, setFileName] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [ignoredColumns, setIgnoredColumns] = useState<string[]>([]);
  const [fileError, setFileError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    authFetch(`${API}/admin/templates`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { templates?: Template[] };
        const list = Array.isArray(body.templates) ? body.templates : [];
        setTemplates(list);
        // Drop a ?template_id= preselection that isn't a known template.
        setTemplateId((prev) => (list.some((t) => String(t.id) === prev) ? prev : ""));
        setTemplatesState("ready");
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setTemplatesState("error");
      });
    return () => controller.abort();
  }, []);

  const selectedTemplate = templates.find((t) => String(t.id) === templateId);
  const validRows = useMemo(() => rows.filter((r) => r.errors.length === 0), [rows]);
  const invalidCount = rows.length - validRows.length;

  const clearFile = () => {
    setRows([]);
    setIgnoredColumns([]);
    setFileName("");
    setFileError("");
    setFileInputKey((k) => k + 1);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setSubmitError("");
    setFileError("");
    setRows([]);
    setIgnoredColumns([]);
    setFileName(file?.name ?? "");
    if (!file) return;

    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      setFileError("Please choose a .csv file.");
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      setFileError("This CSV is larger than 2MB. Split it into smaller files.");
      return;
    }

    try {
      const parsed = parseRecipientsCsv(await file.text());
      setRows(parsed.rows);
      setIgnoredColumns(parsed.ignoredColumns);
    } catch (err) {
      setFileError(err instanceof CsvError ? err.message : "Couldn't read this file.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateId || validRows.length === 0) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      const result = await issueCertificatesBulk({
        template_id: Number(templateId),
        recipients: validRows.map((r) => ({
          recipient_name: r.recipient_name,
          recipient_email: r.recipient_email,
        })),
        ...(eventName.trim() ? { event_name: eventName.trim() } : {}),
        ...(eventDate ? { event_date: eventDate } : {}),
      });

      // The backend returns the new rows in the order they were sent.
      let next = 0;
      setSummary({
        message: result.message,
        rows: rows.map((row) => {
          if (row.errors.length > 0) {
            return { ...row, outcome: { status: "skipped", reason: row.errors.join("; ") } };
          }
          const issued = result.certificates[next++];
          return issued
            ? { ...row, outcome: { status: "issued", certificateId: issued.certificate_id } }
            : { ...row, outcome: { status: "skipped", reason: "No ID returned by the server" } };
        }),
      });
    } catch (err) {
      if (err instanceof BulkIssueError && err.status === 401) promptSignIn();
      setSubmitError(err instanceof Error ? err.message : "Something went wrong. No certificates were issued.");
    } finally {
      setSubmitting(false);
    }
  };

  const downloadResults = () => {
    if (!summary) return;
    const origin = window.location.origin;
    downloadText(
      "bulk-issue-results.csv",
      toCsv([
        ["line", "recipient_name", "recipient_email", "status", "certificate_id", "certificate_url", "reason"],
        ...summary.rows.map((r) => [
          r.line,
          r.recipient_name,
          r.recipient_email,
          r.outcome.status,
          r.outcome.status === "issued" ? r.outcome.certificateId : "",
          r.outcome.status === "issued"
            ? `${origin}/certificates/${encodeURIComponent(r.outcome.certificateId)}`
            : "",
          r.outcome.status === "skipped" ? r.outcome.reason : "",
        ]),
      ]),
    );
  };

  const startOver = () => {
    setSummary(null);
    clearFile();
  };

  if (summary) {
    const issued = summary.rows.filter((r) => r.outcome.status === "issued").length;
    const skipped = summary.rows.length - issued;
    return (
      <div className={`flex-1 bg-[#FAFAFA] px-3 sm:px-6 py-7.5 sm:py-[42px] ${font}`}>
        <div className="max-w-[1000px] mx-auto flex flex-col gap-5">
          <h1 className="m-0 font-semibold text-[24px] sm:text-[38px] leading-[1.2] text-black">
            Bulk issue results
          </h1>
          <div
            role="status"
            className="flex items-start gap-2 px-4 py-3 rounded-[8px] bg-[#EEF8F0] border border-[#BFE3C7] text-[#1E7B34] text-[13px]"
          >
            <CheckCircle2 size={16} className="shrink-0 mt-[1px]" />
            <span>
              {summary.message}. {issued} issued
              {skipped > 0 ? `, ${skipped} skipped because of errors in the file` : ""}.
            </span>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={downloadResults}
              className="flex items-center gap-1.5 px-4 py-2 rounded-[6px] border-none bg-[#F47624] text-white text-[13px] font-medium cursor-pointer hover:bg-[#E36614]"
            >
              <Download size={15} /> Download results (CSV)
            </button>
            <button
              type="button"
              onClick={startOver}
              className="px-4 py-2 rounded-[6px] border border-[#F47624] bg-white text-[#F47624] text-[13px] font-medium cursor-pointer hover:bg-[#FFF8F3]"
            >
              Issue another batch
            </button>
            <Link
              to="/admin"
              className="px-4 py-2 text-[13px] font-medium text-[#0F172A] no-underline hover:opacity-75"
            >
              Back to Dashboard
            </Link>
          </div>

          <RowsTable
            rows={summary.rows}
            renderStatus={(row) => {
              const outcome = (row as BulkRow & { outcome: Outcome }).outcome;
              return outcome.status === "issued" ? (
                <span className="flex items-center gap-1.5 text-[#1E7B34]">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <Link
                    to={`/certificates/${encodeURIComponent(outcome.certificateId)}`}
                    className="font-mono text-[12px] text-[#F47624] no-underline hover:underline break-all"
                  >
                    {outcome.certificateId}
                  </Link>
                </span>
              ) : (
                <span className="flex items-start gap-1.5 text-[#c0392b]">
                  <XCircle size={14} className="shrink-0 mt-[1px]" /> Skipped: {outcome.reason}
                </span>
              );
            }}
          />
        </div>
      </div>
    );
  }

  const canSubmit = !submitting && Boolean(templateId) && validRows.length > 0;

  return (
    <div className={`flex-1 bg-[#FAFAFA] px-3 sm:px-6 py-7.5 sm:py-[42px] ${font}`}>
      <div className="max-w-[1000px] mx-auto flex flex-col gap-5 sm:gap-6">
        <header>
          <h1 className="m-0 font-semibold text-[24px] sm:text-[38px] leading-[1.2] text-black">
            Bulk Issue Certificates
          </h1>
          <p className="m-0 mt-1 text-[13px] sm:text-[14px] text-[#6D6D6D]">
            Upload a CSV of recipients to issue one certificate each, with the same template and event.
          </p>
        </header>

        <form
          id="bulk-issue-form"
          onSubmit={handleSubmit}
          noValidate
          className="bg-white shadow-[0_4px_12px_rgba(0,0,0,0.15)] rounded-[15px] px-4.5 py-6 sm:px-[38px] sm:py-[30px] flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Template" htmlFor="bulk-template-select" required>
              {templatesState === "loading" ? (
                <span className="flex items-center gap-1.5 h-[34px] text-[12px] text-[#6D6D6D]">
                  <Loader2 size={14} className="animate-spin text-[#F47624]" /> Loading templates…
                </span>
              ) : templatesState === "error" ? (
                <>
                  <input
                    id="bulk-template-select"
                    type="number"
                    min={1}
                    placeholder="Template ID"
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                    className={inputClass}
                  />
                  <span className="text-[11px] text-[#c0392b]">
                    Couldn't load templates. Enter the template ID.
                  </span>
                </>
              ) : (
                <select
                  id="bulk-template-select"
                  value={templateId}
                  onChange={(e) => {
                    setTemplateId(e.target.value);
                    const t = templates.find((x) => String(x.id) === e.target.value);
                    if (t?.event_name && !eventName.trim()) setEventName(t.event_name);
                  }}
                  className={inputClass}
                >
                  <option value="">Select a template</option>
                  {templates.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.template_name?.trim() || `Template #${t.id}`}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field label="Event name" htmlFor="bulk-event-name">
              <input
                id="bulk-event-name"
                type="text"
                value={eventName}
                placeholder={selectedTemplate?.event_name ?? "e.g. Hackathon 2026"}
                onChange={(e) => setEventName(e.target.value)}
                className={inputClass}
              />
            </Field>

            <Field label="Event date" htmlFor="bulk-event-date">
              <input
                id="bulk-event-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <Field
            label="Recipients CSV"
            htmlFor="bulk-csv-input"
            required
            hint={`Columns: recipient_name, recipient_email. Up to ${MAX_BULK_ROWS} rows.`}
          >
            <div className="flex flex-col sm:flex-row gap-2.5">
              <label
                htmlFor="bulk-csv-input"
                className="flex-1 cursor-pointer bg-[#F5F5F5] rounded-[6px] h-[64px] flex items-center justify-center gap-2 px-3 transition-colors hover:bg-[#EDEDED]"
              >
                {fileName ? (
                  <FileSpreadsheet className="text-[#F47624] shrink-0" size={18} />
                ) : (
                  <Upload className="text-[#1E1E1E] opacity-70 shrink-0" size={17} />
                )}
                <span className="text-[12px] font-medium text-[#1E1E1E] truncate">
                  {fileName || "Click to choose a CSV file"}
                </span>
                <input
                  key={fileInputKey}
                  id="bulk-csv-input"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFile}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => downloadText("certificate-recipients-sample.csv", sampleCsv())}
                className="flex items-center justify-center gap-1.5 px-3 h-[34px] sm:h-auto rounded-[6px] border border-[#E0E0E0] bg-white text-[12px] font-medium text-[#0F172A] cursor-pointer hover:border-[#F47624] hover:text-[#F47624]"
              >
                <Download size={14} /> Sample CSV
              </button>
            </div>
            {fileError && (
              <p role="alert" className="m-0 text-[12px] text-[#c0392b] flex items-center gap-1.5">
                <AlertCircle size={13} className="shrink-0" /> {fileError}
              </p>
            )}
          </Field>

          {rows.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                <span className="text-[#1E7B34] font-medium">{validRows.length} ready</span>
                {invalidCount > 0 && (
                  <span className="text-[#c0392b] font-medium">
                    {invalidCount} with errors (will be skipped)
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearFile}
                  className="ml-auto p-0 bg-transparent border-none text-[12px] text-[#6D6D6D] cursor-pointer hover:text-[#F47624]"
                >
                  Remove file
                </button>
              </div>
              {ignoredColumns.length > 0 && (
                <p className="m-0 text-[11px] text-[#A35214]">
                  These columns are not used and will be ignored: {ignoredColumns.join(", ")}. The
                  event name and date above apply to every recipient.
                </p>
              )}
              <RowsTable
                rows={rows}
                renderStatus={(row) =>
                  row.errors.length > 0 ? (
                    <span className="flex items-start gap-1.5 text-[#c0392b]">
                      <XCircle size={14} className="shrink-0 mt-[1px]" /> {row.errors.join("; ")}
                    </span>
                  ) : row.warnings.length > 0 ? (
                    <span className="flex items-start gap-1.5 text-[#A35214]">
                      <AlertTriangle size={14} className="shrink-0 mt-[1px]" /> {row.warnings.join("; ")}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-[#1E7B34]">
                      <CheckCircle2 size={14} className="shrink-0" /> Ready
                    </span>
                  )
                }
              />
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="bg-[#fdf0ef] border border-[#f5c6c2] text-[#c0392b] px-3 py-2.25 rounded-lg text-[13px] flex gap-1.5 items-start"
            >
              <AlertCircle size={15} className="shrink-0 mt-[2px]" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-end items-center gap-4 mt-1">
            <Link to="/admin" className="text-[14px] font-semibold text-[#0F172A] no-underline hover:opacity-70">
              Cancel
            </Link>
            <button
              id="bulk-issue-submit"
              type="submit"
              disabled={!canSubmit}
              className={`w-full sm:w-auto flex items-center justify-center gap-1.5 text-[14px] px-6 py-2 rounded-[4px] border-none transition-all ${
                canSubmit
                  ? "bg-[#F47624] text-white cursor-pointer hover:bg-[#E36614] shadow-[0_2px_10px_rgba(244,118,36,0.3)]"
                  : "bg-[#D9D9D9] text-[#8C8C8C] cursor-not-allowed"
              }`}
            >
              {submitting && <Loader2 size={15} className="animate-spin" />}
              {submitting
                ? "Issuing…"
                : `Issue ${validRows.length || ""} certificate${validRows.length === 1 ? "" : "s"}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RowsTable({
  rows,
  renderStatus,
}: Readonly<{ rows: BulkRow[]; renderStatus: (row: BulkRow) => React.ReactNode }>) {
  return (
    <div className="max-h-[420px] overflow-auto rounded-[10px] border border-[#EEEEEE] bg-white">
      <table className="w-full min-w-[640px] border-collapse text-left text-[12px]">
        <thead className="sticky top-0 bg-[#FAFAFA]">
          <tr className="text-[#6D6D6D] text-[11px] uppercase tracking-[0.04em]">
            <th className="px-3 py-2 font-semibold w-[56px]">Line</th>
            <th className="px-3 py-2 font-semibold">Name</th>
            <th className="px-3 py-2 font-semibold">Email</th>
            <th className="px-3 py-2 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F0F0F0]">
          {rows.map((row) => (
            <tr key={row.line} className={row.errors.length ? "bg-[#FFF9F8]" : undefined}>
              <td className="px-3 py-2 text-[#8C8C8C]">{row.line}</td>
              <td className="px-3 py-2 text-[#1E1E1E]">{row.recipient_name || "—"}</td>
              <td className="px-3 py-2 text-[#1E1E1E] break-all">{row.recipient_email || "—"}</td>
              <td className="px-3 py-2">{renderStatus(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
