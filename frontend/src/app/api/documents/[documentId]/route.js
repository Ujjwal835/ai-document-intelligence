
import { NextResponse } from "next/server";

function isValidUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

async function getDocumentId(context) {
  const params = await context.params;
  return params.documentId;
}

function getBackendConfig() {
  const backendUrl = process.env.API_BACKEND_URL;
  const apiKey = process.env.BACKEND_API_KEY;

  if (!backendUrl) {
    return { error: "Backend URL is not configured." };
  }

  if (!apiKey) {
    return { error: "Backend API authentication is not configured." };
  }

  return { backendUrl, apiKey };
}

export async function GET(request, context) {
  const config = getBackendConfig();

  if (config.error) {
    return NextResponse.json(
      { detail: config.error },
      { status: 500 }
    );
  }

  try {
    const documentId = await getDocumentId(context);

    if (!isValidUuid(documentId)) {
      return NextResponse.json(
        { detail: "Invalid document ID." },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${config.backendUrl}/documents/${encodeURIComponent(documentId)}`,
      {
        headers: {
          "X-API-Key": config.apiKey,
        },
        cache: "no-store",
      }
    );

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Document detail proxy failed:", error.message);

    return NextResponse.json(
      { detail: "Unable to retrieve document details." },
      { status: 502 }
    );
  }
}

export async function DELETE(request, context) {
  const config = getBackendConfig();

  if (config.error) {
    return NextResponse.json(
      { detail: config.error },
      { status: 500 }
    );
  }

  try {
    const documentId = await getDocumentId(context);

    if (!isValidUuid(documentId)) {
      return NextResponse.json(
        { detail: "Invalid document ID." },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${config.backendUrl}/documents/${encodeURIComponent(documentId)}`,
      {
        method: "DELETE",
        headers: {
          "X-API-Key": config.apiKey,
        },
        cache: "no-store",
      }
    );

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Document deletion proxy failed:", error.message);

    return NextResponse.json(
      { detail: "Unable to reach the document backend." },
      { status: 502 }
    );
  }
}
