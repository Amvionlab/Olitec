/**
 * QR codes printed on the Olitec warranty card: https://olitec.in/qr/warranty, /qr/video-demo1 and
 * /qr/feedback1. Each redirects to the page or video set in Admin → QR Links.
 */
const API = (process.env.API_INTERNAL_URL || "http://127.0.0.1:4000/api").replace(/\/$/, "");

const fallback: Record<string, string> = {
  warranty: "/warranties/register",
  "video-demo1": "/warranties/register",
  feedback1: "/media",
};

export const dynamic = "force-dynamic";

function redirect(location: string) {
  // A relative Location is valid (RFC 9110), so the redirect keeps whatever host the visitor used.
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store" } });
}

export async function GET(_request: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const key = code.toLowerCase();
  try {
    const res = await fetch(`${API}/qr/${encodeURIComponent(key)}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const body = (await res.json()) as { data?: { url?: string } };
      const url = body.data?.url;
      if (url && (/^\/(?!\/)/.test(url) || /^https:\/\//i.test(url))) return redirect(url);
    }
  } catch {
    // Backend unreachable: fall back to the default page, so a printed card never leads nowhere.
  }
  return redirect(fallback[key] ?? "/");
}
