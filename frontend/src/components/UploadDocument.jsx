
"use client";

import { useState } from "react";
import { FileUp, FileText, LoaderCircle, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const MAX_FILE_SIZE = 25 * 1024 * 1024;

export default function UploadDocument({ onUploaded }) {
  const [file, setFile] = useState(null);
  const [uploadedDocument, setUploadedDocument] = useState(null);
  const [status, setStatus] = useState("IDLE");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const busy = status === "UPLOADING" || status === "INDEXING";

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0];

    setError("");
    setMessage("");
    setUploadedDocument(null);

    if (!selectedFile) {
      setFile(null);
      setStatus("IDLE");
      return;
    }

    if (!selectedFile.name.toLowerCase().endsWith(".pdf")) {
      setFile(null);
      setStatus("IDLE");
      setError("Please select a PDF file.");
      event.target.value = "";
      return;
    }

    if (selectedFile.size === 0 || selectedFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setStatus("IDLE");
      setError("The file must be non-empty and no larger than 25 MB.");
      event.target.value = "";
      return;
    }

    setFile(selectedFile);
    setStatus("IDLE");
  }

  async function handleUpload() {
    if (!file || busy) return;

    setError("");
    setMessage("");
    setStatus("UPLOADING");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "PDF upload failed.");
      }

      setUploadedDocument(data);
      setStatus("UPLOADED");
      setMessage("PDF uploaded successfully. You can now index it.");
      await onUploaded?.();
    } catch (err) {
      setStatus("IDLE");
      setError(err.message || "Unable to upload the PDF.");
    }
  }

  async function handleIndex() {
    if (!uploadedDocument?.document_id || busy) return;

    setError("");
    setMessage("");
    setStatus("INDEXING");

    try {
      const response = await fetch(
        `/api/documents/${encodeURIComponent(uploadedDocument.document_id)}/index`,
        { method: "POST" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Document indexing failed.");
      }

      setStatus("INDEXED");
      setMessage(
        `Indexing completed. ${data.chunk_count} chunks created with ${data.embedding_dimension}-dimensional embeddings.`
      );
      await onUploaded?.();
    } catch (err) {
      setStatus("UPLOADED");
      setError(err.message || "Unable to index the document.");
      await onUploaded?.();
    }
  }

  function resetForm() {
    setFile(null);
    setUploadedDocument(null);
    setStatus("IDLE");
    setError("");
    setMessage("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileUp className="h-5 w-5 text-blue-600" />
          Upload and Index a PDF
        </CardTitle>
        <p className="text-sm text-slate-500">
          Upload a text-based PDF and prepare it for AI question answering.
          Maximum file size: 25 MB.
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        <label
          htmlFor="pdf-file"
          className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center transition hover:border-blue-400 hover:bg-blue-50"
        >
          <FileText className="mb-3 h-9 w-9 text-slate-500" />
          <span className="font-medium">
            {file ? file.name : "Choose a PDF file"}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Select a file from your computer
          </span>
          <input
            id="pdf-file"
            type="file"
            accept=".pdf,application/pdf"
            className="sr-only"
            disabled={busy || Boolean(uploadedDocument)}
            onChange={handleFileChange}
          />
        </label>

        {file && !uploadedDocument && (
          <p className="text-sm text-slate-500">
            Size: {(file.size / (1024 * 1024)).toFixed(2)} MB
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {uploadedDocument && (
          <div className="rounded-md border bg-white p-3 text-sm">
            <p className="font-medium">{uploadedDocument.filename}</p>
            <p className="mt-1 text-slate-500">
              Document ID: {uploadedDocument.document_id}
            </p>
            <p className="mt-1 text-slate-500">
              Pages: {uploadedDocument.page_count}
            </p>
            <p className="mt-1 text-slate-500">
              Status: {status}
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {!uploadedDocument ? (
            <Button onClick={handleUpload} disabled={!file || busy}>
              {status === "UPLOADING" ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="mr-2 h-4 w-4" />
              )}
              {status === "UPLOADING" ? "Uploading..." : "Upload PDF"}
            </Button>
          ) : status !== "INDEXED" ? (
            <Button
              onClick={handleIndex}
              disabled={busy || status !== "UPLOADED"}
            >
              {status === "INDEXING" && (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              )}
              {status === "INDEXING" ? "Indexing..." : "Index Document"}
            </Button>
          ) : null}

          {uploadedDocument && !busy && (
            <Button variant="outline" onClick={resetForm}>
              Upload Another
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
