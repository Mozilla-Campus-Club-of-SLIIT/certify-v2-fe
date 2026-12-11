import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ExternalLink,
  FileText,
  ImageOff,
  Loader2,
  RotateCw,
  Upload,
} from "lucide-react";
import authFetch from "../../lib/authFetch";
import PDFViewer from "../../components/PDFViewer";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;
const font = "font-['Poppins',system-ui,sans-serif]";

/**
 * Shape shared by GET /admin/templates and GET /admin/badge-templates.
 * Certificate-only fields (font, name position) are optional because the
 * list endpoint does not always return them.
 */
interface Template {
  id: number;
  created_at?: string;
  url?: string;
  template_name?: string | null;
  template_for?: string | null;
  event_name?: string | null;
  issuer_name?: string | null;
  notes?: string | null;
  font_size?: number | string | null;
  font_color?: string | null;
  name_x_pos?: number | null;
  name_y_pos?: number | null;
}

type Kind = "certificate" | "badge";

const CONFIG: Record<
  Kind,
  { title: string; endpoint: string; key: string; uploadTo: string; issueTo: string; noun: string }
> = {
  certificate: {
    title: "Certificate Templates",
    endpoint: "/admin/templates",
    key: "templates",
    uploadTo: "/admin/templates/new",
    issueTo: "/admin/certificates/new",
    noun: "certificate template",
  },
  badge: {
    title: "Badge Templates",
    endpoint: "/admin/badge-templates",
    key: "badge_templates",
    uploadTo: "/admin/badges/templates/new",
    issueTo: "/admin/badges/new",
    noun: "badge template",
  },
};

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: Template[] };

function formatDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function TemplateLibraryPage({ kind }: Readonly<{ kind: Kind }>) {
  const config = CONFIG[kind];
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setState({ status: "loading" });
      try {
        const res = await authFetch(`${API}${config.endpoint}`);
        if (!res.ok) throw new Error(`${config.endpoint} returned ${res.status}`);
        const body = (await res.json()) as Record<string, unknown>;
        const list = body[config.key];
        if (!Array.isArray(list)) throw new Error(`No "${config.key}" list`);
        const sorted = [...(list as Template[])].sort(
          (a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""),
        );
        if (!cancelled) setState({ status: "ready", data: sorted });
      } catch {
        if (!cancelled) setState({ status: "error" });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [config.endpoint, config.key, attempt]);

  return (
    <div className={`flex-1 bg-[#FAFAFA] px-3 sm:px-6 py-7.5 sm:py-[42px] ${font}`}>
      <div className="max-w-[1100px] mx-auto flex flex-col gap-6 sm:gap-8">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="m-0 font-semibold text-[24px] sm:text-[38px] leading-[1.2] text-black">
              {config.title}
            </h1>
            {state.status === "ready" && (
              <p className="m-0 mt-1 text-[13px] sm:text-[14px] text-[#6D6D6D]">
                {state.data.length} {config.noun}
                {state.data.length === 1 ? "" : "s"}
              </p>
            )}
          </div>
          <Link
            id="upload-template-link"
            to={config.uploadTo}
            className="self-start sm:self-auto flex items-center gap-2 px-4 py-2 rounded-[6px] bg-[#F47624] text-white text-[13px] font-medium no-underline shadow-[0_2px_10px_rgba(244,118,36,0.3)] transition-colors hover:bg-[#E36614]"
          >
            <Upload size={15} /> Upload new
          </Link>
        </header>

        {state.status === "loading" && (
          <div className="flex justify-center py-16">
            <Loader2 aria-label="Loading" className="w-7 h-7 animate-spin text-[#F47624]" />
          </div>
        )}

        {state.status === "error" && (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <span className="flex items-center gap-1.5 text-[14px] text-[#c0392b]">
              <AlertCircle size={16} /> Couldn't load {config.noun}s.
            </span>
            <button
              onClick={() => setAttempt((n) => n + 1)}
              className="flex items-center gap-1 p-0 bg-transparent border-none text-[13px] font-medium text-[#F47624] cursor-pointer hover:opacity-75"
            >
              <RotateCw size={13} /> Retry
            </button>
          </div>
        )}

        {state.status === "ready" && state.data.length === 0 && (
          <div className="bg-white rounded-[12px] p-8 text-center shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
            <p className="m-0 text-[14px] text-[#6D6D6D]">
              No {config.noun}s have been uploaded yet.
            </p>
            <Link
              to={config.uploadTo}
              className="inline-block mt-3 text-[13px] font-medium text-[#F47624] no-underline hover:opacity-75"
            >
              Upload the first one →
            </Link>
          </div>
        )}

        {state.status === "ready" && state.data.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {state.data.map((template) => (
              <TemplateCard key={template.id} template={template} kind={kind} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TemplateCard({ template, kind }: Readonly<{ template: Template; kind: Kind }>) {
  const config = CONFIG[kind];
  const name = template.template_name?.trim() || `Template #${template.id}`;

  const details: Array<[string, React.ReactNode]> = [
    ["Event", template.event_name || "—"],
    ["Issuer", template.issuer_name || "—"],
  ];
  if (kind === "certificate") {
    details.push(
      ["Font size", template.font_size ?? "—"],
      [
        "Font color",
        template.font_color ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-full border border-[#E0E0E0]"
              style={{ backgroundColor: template.font_color }}
            />
            {template.font_color}
          </span>
        ) : (
          "—"
        ),
      ],
      [
        "Name position",
        template.name_x_pos != null && template.name_y_pos != null
          ? `x ${template.name_x_pos}, y ${template.name_y_pos}`
          : "—",
      ],
    );
  }
  details.push(["Created", formatDate(template.created_at)]);

  return (
    <article className="flex flex-col bg-white rounded-[12px] overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.08)] border border-transparent transition-colors hover:border-[#F47624]">
      <Thumbnail template={template} kind={kind} name={name} />

      <div className="flex flex-col flex-1 gap-3 p-4">
        <div>
          <h2 className="m-0 font-semibold text-[15px] text-[#0F172A] break-words">{name}</h2>
          {template.template_for && (
            <p className="m-0 mt-0.5 text-[12px] text-[#6D6D6D]">For {template.template_for}</p>
          )}
        </div>

        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-[#8C8C8C]">{label}</dt>
              <dd className="m-0 text-[#1E1E1E] break-words">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-auto pt-1 flex items-center justify-between gap-3">
          <Link
            to={`${config.issueTo}?template_id=${template.id}`}
            className="px-3 py-1.5 rounded-[6px] bg-[#F47624] text-white text-[12px] font-medium no-underline transition-colors hover:bg-[#E36614]"
          >
            Issue with this template
          </Link>
          {template.url && (
            <a
              href={template.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-[12px] text-[#6D6D6D] no-underline hover:text-[#F47624]"
            >
              File <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

function Thumbnail({
  template,
  kind,
  name,
}: Readonly<{ template: Template; kind: Kind; name: string }>) {
  const [imageFailed, setImageFailed] = useState(false);
  const box = "h-[180px] bg-[#F5F5F5] flex items-center justify-center overflow-hidden";

  if (!template.url) {
    return (
      <div className={`${box} text-[#A6A6A6]`}>
        <FileText size={32} />
      </div>
    );
  }

  if (kind === "certificate") {
    return (
      <div className={`${box} p-2`}>
        <PDFViewer url={template.url} />
      </div>
    );
  }

  return (
    <div className={`${box} p-4`}>
      {imageFailed ? (
        <ImageOff size={32} className="text-[#A6A6A6]" />
      ) : (
        <img
          src={template.url}
          alt={name}
          loading="lazy"
          onError={() => setImageFailed(true)}
          className="max-h-full max-w-full object-contain"
        />
      )}
    </div>
  );
}
