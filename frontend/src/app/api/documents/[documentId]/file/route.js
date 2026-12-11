
import { NextResponse } from "next/server";

export async function GET(request, context) {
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
    const { documentId } = await context.params;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(documentId)) {
      return NextResponse.json(
        { detail: "Invalid document ID." },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${backendUrl}/documents/${encodeURIComponent(documentId)}/file`,
      {
        headers: {
          "X-API-Key": apiKey,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      }
    );

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));

      return NextResponse.json(
        { detail: data.detail || "Could not retrieve the PDF." },
        { status: response.status }
      );
    }

    // Stream the PDF without buffering the entire file in memory.
    return new Response(response.body, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="document.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("PDF viewer proxy failed:", error.message);

    return NextResponse.json(
      {
        detail:
          error.name === "TimeoutError"
            ? "PDF retrieval timed out. Please try again."
            : "Unable to retrieve the PDF from the backend.",
      },
      { status: 502 }
    );
  }
}
