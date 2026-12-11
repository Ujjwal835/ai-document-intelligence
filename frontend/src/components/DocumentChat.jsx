"use client";
import { useEffect, useState } from "react";
import { Bot, MessageSquare, Send, LoaderCircle, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function getSourceText(source) {
  return (
    source.text ||
    source.content ||
    source.excerpt ||
    "Source text unavailable."
  );
}

function getSourcePages(source) {
  if (source.page_start && source.page_end) {
    return source.page_start === source.page_end
      ? `Page ${source.page_start}`
      : `Pages ${source.page_start}–${source.page_end}`;
  }

  if (source.page_number) return `Page ${source.page_number}`;
  return "Page not specified";
}

export default function DocumentChat({ documents = [] }) {
  const indexedDocuments = documents.filter(
    (document) => document.status === "INDEXED",
  );

  const [documentId, setDocumentId] = useState("");
  const [question, setQuestion] = useState("");
  const [conversation, setConversation] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [historyLoadedFor, setHistoryLoadedFor] = useState(null);
  const [viewerPage, setViewerPage] = useState(1);
  const [showPdf, setShowPdf] = useState(false);

  // Restore conversation history when the selected document changes.
  useEffect(() => {
    setHistoryLoadedFor(null);

    if (!documentId) {
      setConversation([]);
      setHistoryLoadedFor("");
      return;
    }

    try {
      const saved = localStorage.getItem(`doc-chat:${documentId}`);
      const parsed = saved ? JSON.parse(saved) : [];

      // Accept only the message structure this component renders.
      const validMessages =
        Array.isArray(parsed) &&
        parsed.every(
          (message) =>
            message &&
            typeof message.id === "string" &&
            ["question", "answer"].includes(message.type) &&
            typeof message.text === "string",
        );

      setConversation(validMessages ? parsed : []);
    } catch {
      setConversation([]);
    }

    setHistoryLoadedFor(documentId);
  }, [documentId]);

  // Persist only after the selected document's history has loaded.
  useEffect(() => {
    if (!documentId || historyLoadedFor !== documentId) return;

    try {
      localStorage.setItem(
        `doc-chat:${documentId}`,
        JSON.stringify(conversation),
      );
    } catch (error) {
      console.error("Could not save chat history:", error);
    }
  }, [documentId, conversation, historyLoadedFor]);

  function clearConversation() {
    if (!documentId) return;

    setConversation([]);
    setError("");

    try {
      localStorage.removeItem(`doc-chat:${documentId}`);
    } catch (error) {
      console.error("Could not clear chat history:", error);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!documentId || !question.trim() || loading) return;

    const currentQuestion = question.trim();

    setQuestion("");
    setError("");
    setLoading(true);

    // Show the user's question immediately.
    setConversation((previous) => [
      ...previous,
      {
        id: `${Date.now()}-question`,
        type: "question",
        text: currentQuestion,
      },
    ]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: documentId,
          question: currentQuestion,
          top_k: 3,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to answer the question.");
      }

      setConversation((previous) => [
        ...previous,
        {
          id: `${Date.now()}-answer`,
          type: "answer",
          text: data.answer,
          sources: Array.isArray(data.sources) ? data.sources : [],
        },
      ]);
    } catch (err) {
      setError(err.message || "Chat request failed.");
    } finally {
      setLoading(false);
    }
  }

  function handleDocumentChange(event) {
    setDocumentId(event.target.value);
    setConversation([]);
    setViewerPage(1);
    setShowPdf(false);
    setError("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-blue-600" />
          Chat with Your Documents
        </CardTitle>
        <p className="text-sm text-slate-500">
          Ask questions about an indexed PDF and inspect the retrieved sources.
        </p>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="chat-document" className="text-sm font-medium">
            Select an indexed document
          </label>

          <select
            id="chat-document"
            value={documentId}
            onChange={handleDocumentChange}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Choose a document...</option>
            {indexedDocuments.map((document) => (
              <option key={document.document_id} value={document.document_id}>
                {document.filename}
              </option>
            ))}
          </select>

          {indexedDocuments.length === 0 && (
            <p className="text-sm text-amber-700">
              No indexed documents are available on the current document-list
              page. Upload and index a PDF first, or find an indexed document
              using the document library filters.
            </p>
          )}
        </div>

        <div
          aria-live="polite"
          className="max-h-[480px] min-h-36 space-y-4 overflow-y-auto rounded-lg border bg-slate-50 p-4"
        >
          {conversation.length === 0 && (
            <div className="flex min-h-28 flex-col items-center justify-center text-center">
              <Bot className="mb-2 h-8 w-8 text-slate-400" />
              <p className="font-medium text-slate-700">
                Ask your first question
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Answers are generated using the selected document's retrieved
                text.
              </p>
            </div>
          )}

          {conversation.map((message) => (
            <div
              key={message.id}
              className={`rounded-lg p-3 ${
                message.type === "question"
                  ? "ml-6 bg-blue-100 text-slate-900"
                  : "mr-4 border bg-white text-slate-800"
              }`}
            >
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                {message.type === "question" ? "You" : "AI Assistant"}
              </p>

              <p className="whitespace-pre-wrap break-words text-sm leading-6">
                {message.text}
              </p>

              {message.type === "answer" && message.sources?.length > 0 && (
                <div className="mt-4 border-t pt-3">
                  <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
                    <FileText className="h-4 w-4" />
                    Retrieved sources
                  </p>

                  <div className="space-y-3">
                    {message.sources.map((source, index) => (
                      <div
                        key={source.chunk_id || `${message.id}-source-${index}`}
                        className="rounded-md bg-slate-50 p-3"
                      >
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-blue-700">
                            Source {index + 1}
                          </span>

                          <span className="rounded bg-blue-50 px-2 py-1 text-xs text-blue-800">
                            {getSourcePages(source)}
                          </span>

                          {source.chunk_id && (
                            <span className="text-xs text-slate-500">
                              Chunk: {source.chunk_id}
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
                          {getSourceText(source)}
                        </p>
                        {/* Open the original PDF at this source's page */}
                        {(source.page_start || source.page_number) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-2"
                            onClick={() => {
                              setViewerPage(
                                source.page_start || source.page_number,
                              );
                              setShowPdf(true);
                            }}
                          >
                            Open source page
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Searching the document and generating an answer...
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {documentId && conversation.length > 0 && (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={clearConversation}
            >
              Clear Conversation
            </Button>
          </div>
        )}

        {showPdf && documentId && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle>Source PDF · Page {viewerPage}</CardTitle>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPdf(false)}
                >
                  Close PDF
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              <iframe
                key={`${documentId}-${viewerPage}`}
                title="Original source PDF"
                src={`/api/documents/${encodeURIComponent(documentId)}/file#page=${viewerPage}`}
                className="h-[650px] w-full rounded-md border"
              />
            </CardContent>
          </Card>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <label htmlFor="chat-question" className="text-sm font-medium">
            Your question
          </label>

          <textarea
            id="chat-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="e.g. What are the main findings in this document?"
            maxLength={2000}
            rows={3}
            disabled={!documentId || loading}
            className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">Maximum 2,000 characters</p>

            <Button
              type="submit"
              disabled={!documentId || !question.trim() || loading}
            >
              {loading ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              {loading ? "Thinking..." : "Ask Question"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
