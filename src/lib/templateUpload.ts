/**
 * Client-side checks that mirror the backend's template upload rules,
 * so admins get a clear message before (or instead of) a failed request.
 */

/** Largest template file the backend accepts (50MB). */
export const MAX_TEMPLATE_BYTES = 50 * 1024 * 1024;

export const FILE_TOO_LARGE_MESSAGE =
  "This file is larger than 50MB. Please choose a smaller file.";

/** Same pattern the backend uses for `font_color`. */
export const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_PATTERN.test(value);
}

/**
 * `<input type="color">` only understands `#RRGGBB`. Expand a 3-digit value
 * (`#F70` -> `#FF7700`) so the picker shows the right colour. Falls back to
 * black for anything that is not a valid hex colour.
 */
export function toPickerColor(value: string): string {
  if (!isValidHexColor(value)) return "#000000";
  if (value.length === 7) return value;
  const [r, g, b] = value.slice(1);
  return `#${r}${r}${g}${g}${b}${b}`;
}

export function isPdfFile(file: File): boolean {
  // Some browsers leave `type` empty, so fall back to the extension.
  if (file.type) return file.type === "application/pdf";
  return file.name.toLowerCase().endsWith(".pdf");
}

export function isTooLarge(file: File): boolean {
  return file.size > MAX_TEMPLATE_BYTES;
}

type ValidationItem = { msg?: unknown; loc?: unknown };

/**
 * Turns a failed upload response into a message for the user.
 * - 413: friendly size message.
 * - 400/422: the backend's `detail` (a string, or FastAPI's list of errors).
 * - Anything else: `fallback`.
 */
export async function uploadErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  if (response.status === 413) return FILE_TOO_LARGE_MESSAGE;

  const body = (await response.json().catch(() => ({}))) as {
    detail?: unknown;
  };
  const { detail } = body;

  if (response.status === 400 || response.status === 422) {
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) {
      const messages = (detail as ValidationItem[])
        .map((item) => {
          if (typeof item?.msg !== "string") return null;
          const field = Array.isArray(item.loc)
            ? item.loc.filter((part) => part !== "body").join(".")
            : "";
          return field ? `${field}: ${item.msg}` : item.msg;
        })
        .filter((msg): msg is string => Boolean(msg));
      if (messages.length) return messages.join("; ");
    }
  }

  if (typeof detail === "string" && detail.trim()) return detail;
  return fallback;
}
