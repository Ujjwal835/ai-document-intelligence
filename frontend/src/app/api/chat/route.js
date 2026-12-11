
import { NextResponse } from "next/server";

export async function POST(request) {
  const backendUrl = process.env.API_BACKEND_URL;
  const apiKey = process.env.BACKEND_API_KEY;

  if (!apiKey) {
    return Response.json(
      { detail: "Backend API authentication is not configured." },
      { status: 500 }
    );
  }
  if (!backendUrl) {
    return NextResponse.json(
      { detail: "Backend URL is not configured." },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();

    if (
      typeof body.document_id !== "string" ||
      typeof body.question !== "string" ||
      !body.question.trim()
    ) {
      return NextResponse.json(
        { detail: "A document ID and question are required." },
        { status: 400 }
      );
    }

    // Forward the request to the existing FastAPI RAG endpoint.
    const response = await fetch(`${backendUrl}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({
        document_id: body.document_id,
        question: body.question.trim(),
        top_k: body.top_k ?? 3,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(210_000),
    });

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Chat API proxy failed:", error.message);

    return NextResponse.json(
      {
        detail:
          error.name === "TimeoutError"
            ? "The AI response took too long. Please try again."
            : "Unable to reach the AI chat service.",
      },
      { status: 502 }
    );
  }
}
