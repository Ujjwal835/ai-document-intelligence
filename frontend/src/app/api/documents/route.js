
import { NextResponse } from "next/server";

// export const dynamic = "force-dynamic";

export async function GET(request) {
  const backendUrl = process.env.API_BACKEND_URL;

  if (!backendUrl) {
    return NextResponse.json(
      { detail: "Backend URL is not configured." },
      { status: 500 }
    );
  }
  const apiKey = process.env.BACKEND_API_KEY;

  if (!apiKey) {
    return Response.json(
      { detail: "Backend API authentication is not configured." },
      { status: 500 }
    );
  }

  // Preserve pagination, search, and status filters from the frontend.
  const queryString = request.nextUrl.searchParams.toString();
  const endpoint = `${backendUrl}/documents${queryString ? `?${queryString}` : ""
    }`;

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "X-API-Key": apiKey,
      },
    });

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Document API proxy failed:", error.message);

    return NextResponse.json(
      { detail: "Unable to connect to the document backend." },
      { status: 502 }
    );
  }
}
