import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AlertCircle, Ban, CheckCircle2, Loader2, RotateCcw, X } from "lucide-react";
import PDFViewer from "../components/PDFViewer";
import RevokeCertificateModal, { type RevokeAction } from "../components/RevokeCertificateModal";
import { useAuth } from "../lib/useAuth";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;

/** Fields of GET /certificate/{id} that the admin panel uses. */
interface CertificateInfo {
  recipient_name?: string | null;
  revoked?: boolean;
  revoked_at?: string | null;
  revoke_reason?: string | null;
}

type Notice = { tone: "success" | "error"; text: string };

function PreviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const certificateId = id || "Not provided";
  const [certificateBlob, setCertificateBlob] = useState<Blob>();
  const [certificateImg, setCertificateImg] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [revoked, setRevoked] = useState(false);
  // Bumped after a revoke or restore so the preview and status load again.
  const [reload, setReload] = useState(0);
  const [info, setInfo] = useState<CertificateInfo | null>(null);
  const [pendingAction, setPendingAction] = useState<RevokeAction | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";

    const fetchCertificate = async () => {
      try {
        setLoading(true);
        setError("");
        setRevoked(false);
        setCertificateImg("");
        setCertificateBlob(undefined);

        const response = await fetch(
          `${API}/certificate/${encodeURIComponent(certificateId)}/preview`,
          { signal: controller.signal },
        );

        if (response.status === 410) {
          setRevoked(true);
          setError("This certificate has been revoked and is no longer valid.");
          return;
        }

        if (!response.ok) {
          setError("Certificate not found. Please check the ID and try again.");
          return;
        }

        const rawBlob = await response.blob();
        const blob = new Blob([rawBlob], { type: "application/pdf" });
        objectUrl = URL.createObjectURL(blob);
        setCertificateImg(objectUrl);
        setCertificateBlob(blob);
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError") {
          return;
        }
        setError(
          `Error fetching certificate: ${fetchError instanceof Error ? fetchError.message : String(fetchError)}`
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchCertificate();

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [certificateId, reload]);

  // Admins also get the certificate's status, for the revoke/restore panel.
  useEffect(() => {
    if (!isAdmin) {
      setInfo(null);
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`${API}/certificate/${encodeURIComponent(certificateId)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setInfo(null);
          return;
        }
        const body = (await res.json()) as { certificate?: CertificateInfo };
        setInfo(body.certificate ?? null);
      } catch {
        if (!controller.signal.aborted) setInfo(null);
      }
    })();
    return () => controller.abort();
  }, [certificateId, isAdmin, reload]);

  const handleDownload = () => {
    if (!certificateBlob) return;
    const fileUrl = URL.createObjectURL(certificateBlob);
    const link = document.createElement("a");
    link.href = fileUrl;
    link.download = `certificate-${certificateId}.pdf`;
    link.click();
    URL.revokeObjectURL(fileUrl);
  };

  const isRevoked = info?.revoked ?? revoked;

  return (
    <section className="flex-1 bg-[#FAFAFA] flex flex-col items-center px-3 pt-7.5 sm:pt-[52px] pb-9 sm:pb-[48px] font-['Poppins',system-ui,sans-serif]">
      <h1 className="m-0 font-semibold text-[24px] sm:text-[45px] leading-[1.2] text-black text-center">
        Certificate Preview
      </h1>

      {isAdmin && info && (
        <div className="w-full max-w-[675px] mt-5 sm:mt-8 flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white rounded-[10px] shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
            <div className="min-w-0 text-[13px]">
              <span className="text-[#8C8C8C]">Admin · Status: </span>
              {isRevoked ? (
                <span className="font-semibold text-[#c0392b]">Revoked</span>
              ) : (
                <span className="font-semibold text-[#1E7B34]">Active</span>
              )}
              {isRevoked && info.revoke_reason && (
                <p className="m-0 mt-0.5 text-[12px] text-[#6D6D6D] break-words">
                  Reason: {info.revoke_reason}
                </p>
              )}
            </div>
            {isRevoked ? (
              <button
                id="restore-certificate-button"
                onClick={() => setPendingAction("restore")}
                className="self-start sm:self-auto flex items-center gap-1.5 h-[32px] px-3 rounded-[6px] border border-[#F47624] bg-white text-[13px] font-medium text-[#F47624] cursor-pointer transition-colors hover:bg-[#FFF8F3]"
              >
                <RotateCcw size={14} /> Restore
              </button>
            ) : (
              <button
                id="revoke-certificate-button"
                onClick={() => setPendingAction("revoke")}
                className="self-start sm:self-auto flex items-center gap-1.5 h-[32px] px-3 rounded-[6px] border border-[#E8B4AE] bg-white text-[13px] font-medium text-[#c0392b] cursor-pointer transition-colors hover:bg-[#fdf0ef]"
              >
                <Ban size={14} /> Revoke
              </button>
            )}
          </div>

          {notice && (
            <div
              role="status"
              className={`flex items-start gap-2 px-4 py-2.5 rounded-[8px] text-[13px] border ${
                notice.tone === "success"
                  ? "bg-[#EEF8F0] border-[#BFE3C7] text-[#1E7B34]"
                  : "bg-[#fdf0ef] border-[#F5C6C2] text-[#c0392b]"
              }`}
            >
              {notice.tone === "success" ? (
                <CheckCircle2 size={16} className="shrink-0 mt-[1px]" />
              ) : (
                <AlertCircle size={16} className="shrink-0 mt-[1px]" />
              )}
              <span className="flex-1 break-words">{notice.text}</span>
              <button
                onClick={() => setNotice(null)}
                aria-label="Dismiss"
                className="shrink-0 p-0 bg-transparent border-none text-current opacity-70 cursor-pointer hover:opacity-100"
              >
                <X size={15} />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="w-full max-w-[675px] mt-6 sm:mt-[52px] flex flex-col items-center">
        {loading && (
          <div className="flex items-center gap-2.25 py-12 text-[#6D6D6D] text-[14px]">
            <Loader2 className="w-3.75 h-3.75 animate-spin text-[#F47624]" />
            Loading certificate…
          </div>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center gap-4.5 py-7.5 text-center">
            <p className="m-0 py-3 px-4.5 bg-[#FDF0EF] text-[#C0392B] rounded-[4px] border border-[#F5C6C2] text-[12px]">
              {error}
            </p>
            <button
              onClick={() => navigate("/")}
              className="h-[36px] px-6 rounded-[3px] border-none bg-[#F47624] text-white text-[14px] font-medium cursor-pointer transition-colors hover:bg-[#E36614]"
            >
              Try another ID
            </button>
          </div>
        )}

        {certificateImg && !loading && !error && (
          <>
            <div className="w-full h-[min(46.5vw,450px)] min-h-[165px]">
              <PDFViewer url={certificateImg} />
            </div>

            <button
              id="download-certificate-button"
              onClick={handleDownload}
              className="mt-7.5 sm:mt-[63px] w-full max-w-[315px] h-[42px] sm:h-[51px] rounded-[3px] border-none bg-[#F47624] text-white text-[15px] sm:text-[21px] font-medium cursor-pointer transition-colors hover:bg-[#E36614] active:scale-[0.99]"
            >
              Download as PDF
            </button>
          </>
        )}
      </div>

      {pendingAction && (
        <RevokeCertificateModal
          key={pendingAction}
          certificateId={certificateId}
          recipientName={info?.recipient_name ?? undefined}
          action={pendingAction}
          onClose={() => setPendingAction(null)}
          onSuccess={(result) => {
            setPendingAction(null);
            setNotice({ tone: "success", text: result.message });
            if (result.certificate) {
              const c = result.certificate;
              setInfo((prev) => ({
                ...prev,
                revoked: Boolean(c.revoked),
                revoked_at: c.revoked_at ?? null,
                revoke_reason: c.revoke_reason ?? null,
              }));
            }
            setReload((n) => n + 1);
          }}
          onNotFound={(message) => {
            setPendingAction(null);
            setNotice({ tone: "error", text: message });
          }}
        />
      )}
    </section>
  );
}

export default PreviewPage;
