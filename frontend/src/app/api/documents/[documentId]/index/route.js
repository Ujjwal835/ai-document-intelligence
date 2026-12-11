
import { NextResponse } from "next/server";

// export const runtime = "nodejs";
// export const maxDuration = 300;

export async function POST(request, context) {
  const backendUrl = process.env.API_BACKEND_URL;
  const apiKey = process.env.BACKEND_API_KEY;

  if (!backendUrl) {
    return NextResponse.json(
      { detail: "Backend URL is not configured." },
      { status: 500 }
    );
  }

  if (!apiKey) {
    return NextResponse.json(
      { detail: "Backend API authentication is not configured." },
      { status: 500 }
    );
  }

  try {
    // Next.js 15+ supplies dynamic route params as a Promise.
    const { documentId } = await context.params;

    // Validate UUID before forwarding the request.
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(documentId)) {
      return NextResponse.json(
        { detail: "Invalid document ID." },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${backendUrl}/documents/${encodeURIComponent(documentId)}/index`,
      {
        method: "POST",
        headers: {
          "X-API-Key": apiKey,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(240_000),
      }
    );

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Document indexing proxy failed:", error.message);

    return NextResponse.json(
      {
        detail:
          error.name === "TimeoutError"
            ? "Indexing took too long. Check the document status before retrying."
            : "Unable to reach the document indexing service.",
      },
      { status: 502 }
    );
  }
}
