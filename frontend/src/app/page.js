
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  FileText,
  RefreshCw,
  Search,
  Database,
  Layers3,
} from "lucide-react";
import UploadDocument from "@/components/UploadDocument";
import DocumentChat from "@/components/DocumentChat";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const PAGE_SIZE = 10;

function statusClass(status) {
  switch (status) {
    case "INDEXED":
      return "bg-green-100 text-green-800";
    case "FAILED":
      return "bg-red-100 text-red-800";
    case "UPLOADED":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-amber-100 text-amber-800";
  }
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString();
}

export default function DashboardPage() {
  const [documents, setDocuments] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");

    const params = new URLSearchParams({
      page: String(page),
      page_size: String(PAGE_SIZE),
    });

    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);

    try {
      const response = await fetch(`/api/documents?${params.toString()}`, {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load documents.");
      }

      setDocuments(data.documents || []);
      setTotal(data.total || 0);
      setTotalPages(data.total_pages || 0);
    } catch (err) {
      setDocuments([]);
      setTotal(0);
      setTotalPages(0);
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  function handleSearch(event) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput);
  }

  function handleStatusChange(event) {
    setPage(1);
    setStatus(event.target.value);
  }

  async function handleViewDetails(documentId) {
    setActionLoading(true);
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/documents/${encodeURIComponent(documentId)}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not retrieve document details.");
      }

      setSelectedDocument(data);
    } catch (err) {
      setActionMessage(err.message || "Unable to retrieve document details.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeleteDocument(documentId, filename) {
    if (
      !window.confirm(
        `Delete "${filename}" and its associated files? This cannot be undone.`
      )
    ) {
      return;
    }

    setActionLoading(true);
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/documents/${encodeURIComponent(documentId)}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not delete the document.");
      }

      setSelectedDocument(null);
      setActionMessage(data.message || "Document deleted.");
      await loadDocuments();
    } catch (err) {
      setActionMessage(err.message || "Unable to delete the document.");
    } finally {
      setActionLoading(false);
    }
  }


  async function handleIndexDocument(documentId) {
    setActionLoading(true);
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/documents/${encodeURIComponent(documentId)}/index`,
        { method: "POST" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Document indexing failed.");
      }

      setActionMessage(
        `Indexing completed successfully. ${data.chunk_count} chunks created.`
      );

      await loadDocuments();
    } catch (err) {
      setActionMessage(err.message || "Unable to index the document.");
      await loadDocuments();
    } finally {
      setActionLoading(false);
    }
  }


  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-blue-700">
              AI DOCUMENT INTELLIGENCE
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              Document Dashboard
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Upload, index, and ask questions about your PDF documents.
            </p>
          </div>

          <Button onClick={loadDocuments} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">
                Total Documents
              </CardTitle>
              <FileText className="h-5 w-5 text-blue-600" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{loading ? "—" : total}</p>
              <p className="mt-1 text-xs text-slate-500">
                Matching current filters
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">
                Indexed on This Page
              </CardTitle>
              <Database className="h-5 w-5 text-green-600" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">
                {loading
                  ? "—"
                  : documents.filter((doc) => doc.status === "INDEXED").length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Documents ready for chat on this page
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">
                Chunks on This Page
              </CardTitle>
              <Layers3 className="h-5 w-5 text-violet-600" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">
                {loading
                  ? "—"
                  : documents.reduce(
                    (sum, doc) => sum + (doc.chunk_count || 0),
                    0
                  )}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Indexed text segments on this page
              </p>
            </CardContent>
          </Card>
        </section>

        <UploadDocument onUploaded={loadDocuments} />
        <DocumentChat documents={documents} />

        <Card>
          <CardHeader>
            <CardTitle>Documents</CardTitle>
            <p className="text-sm text-slate-500">
              Search and filter your document collection.
            </p>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="flex flex-col gap-3 md:flex-row">
              <form onSubmit={handleSearch} className="flex flex-1 gap-2">
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search by filename..."
                  aria-label="Search documents by filename"
                />
                <Button type="submit">
                  <Search className="mr-2 h-4 w-4" />
                  Search
                </Button>
              </form>

              <select
                value={status}
                onChange={handleStatusChange}
                aria-label="Filter by document status"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All statuses</option>
                <option value="UPLOADED">Uploaded</option>
                <option value="INDEXED">Indexed</option>
                <option value="FAILED">Failed</option>
              </select>
            </div>

            {error && (
              <div className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Unable to load documents</p>
                  <p className="mt-1">{error}</p>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-md border">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Filename</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Pages</th>
                    <th className="px-4 py-3 font-semibold">Chunks</th>
                    <th className="px-4 py-3 font-semibold">Created</th>
                    <th className="px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-white">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                        Loading documents...
                      </td>
                    </tr>
                  ) : documents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center">
                        <FileText className="mx-auto mb-3 h-8 w-8 text-slate-400" />
                        <p className="font-medium">No documents found</p>
                        <p className="mt-1 text-slate-500">
                          Upload a PDF or change your search filters.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    documents.map((doc) => (
                      <tr key={doc.document_id} className="hover:bg-slate-50">
                        <td className="max-w-xs truncate px-4 py-4 font-medium">
                          {doc.filename}
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(doc.status)}`}
                          >
                            {doc.status}
                          </span>
                        </td>
                        <td className="px-4 py-4">{doc.page_count}</td>
                        <td className="px-4 py-4">{doc.chunk_count ?? "—"}</td>
                        <td className="px-4 py-4 text-slate-500">
                          {formatDate(doc.created_at)}
                        </td>


                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            {["UPLOADED", "FAILED"].includes(doc.status) && (
                              <Button
                                size="sm"
                                disabled={actionLoading}
                                onClick={() => handleIndexDocument(doc.document_id)}
                              >
                                Index
                              </Button>
                            )}

                            <Button
                              size="sm"
                              variant="outline"
                              disabled={actionLoading}
                              onClick={() => handleViewDetails(doc.document_id)}
                            >
                              Details
                            </Button>

                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={actionLoading}
                              onClick={() =>
                                handleDeleteDocument(doc.document_id, doc.filename)
                              }
                            >
                              Delete
                            </Button>
                          </div>
                        </td>

                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500">
                Page {page} of {totalPages} · {total} matching documents
              </p>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={loading || page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  disabled={loading || page >= totalPages || totalPages === 0}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      {actionMessage && (
        <div
          role="status"
          className="rounded-md border bg-white p-3 text-sm"
        >
          {actionMessage}
        </div>
      )}

      {selectedDocument && (
        <Card>
          <CardHeader>
            <CardTitle>Document Details</CardTitle>
          </CardHeader>

          <CardContent className="space-y-2 text-sm">
            <p>
              <strong>Filename:</strong> {selectedDocument.filename}
            </p>
            <p>
              <strong>Document ID:</strong> {selectedDocument.document_id}
            </p>
            <p>
              <strong>Status:</strong> {selectedDocument.status}
            </p>
            <p>
              <strong>Pages:</strong> {selectedDocument.page_count}
            </p>
            <p>
              <strong>Chunks:</strong> {selectedDocument.chunk_count ?? "—"}
            </p>
            <p>
              <strong>Embedding dimensions:</strong>{" "}
              {selectedDocument.embedding_dimension ?? "—"}
            </p>
            <p>
              <strong>Created:</strong>{" "}
              {formatDate(selectedDocument.created_at)}
            </p>
            <p>
              <strong>Indexed:</strong>{" "}
              {formatDate(selectedDocument.indexed_at)}
            </p>

            {selectedDocument.error_message && (
              <p className="text-red-700">
                <strong>Processing error:</strong>{" "}
                {selectedDocument.error_message}
              </p>
            )}

            <Button
              variant="outline"
              onClick={() => setSelectedDocument(null)}
            >
              Close Details
            </Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
