
import { NextResponse } from "next/server";

export async function POST(request) {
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
    // Read the multipart form submitted by the browser.
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { detail: "Please select a PDF file." },
        { status: 400 }
      );
    }

    // Forward the file and authenticate the backend request.
    const response = await fetch(`${backendUrl}/documents/upload`, {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
      },
      body: formData,
      cache: "no-store",
    });

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("PDF upload proxy failed:", error.message);

    return NextResponse.json(
      { detail: "Unable to upload the PDF to the backend." },
      { status: 502 }
    );
  }
}
