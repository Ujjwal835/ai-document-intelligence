
"""
FastAPI entry point for the AI Document Intelligence Platform.

Responsibilities:
1. Upload and validate PDF documents.
2. Register uploaded documents in PostgreSQL.
3. Extract text, chunk it, generate embeddings, and build FAISS indexes.
4. Track document indexing status in PostgreSQL.
5. Answer questions using the existing RAG service.
"""

from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4
from typing import Optional
from fastapi import Query
from fastapi.responses import FileResponse
import logging
import time
import os
from app.schemas import IndexDocumentResponse
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()
from app.logging_config import configure_logging
import fitz
import shutil
from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from fastapi.responses import JSONResponse
from app.database import SessionLocal, engine
from app.models import Document
from app.services.chunking import chunk_document
from app.services.embedding import embed_chunks
from app.services.vector_store import build_index
from app.services.rag_service import answer_question
from app.schemas import (
    ChatResponse,
    DocumentDetailResponse,
    DocumentListResponse,
    DocumentUploadResponse,
)

from secrets import compare_digest
from fastapi import Request

logger = logging.getLogger(__name__)
# Resolve paths relative to the project root, not the shell's current directory.
PROJECT_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = PROJECT_DIR / "uploads"
STORAGE_DIR = PROJECT_DIR / "storage" / "documents"

# Create required directories if they do not already exist.
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 25 * 1024 * 1024  # 25 MB

app = FastAPI(
    title="AI Document Intelligence Platform",
    description="PDF ingestion, semantic search, and RAG question answering",
    version="1.0.0",
)

# Load the shared secret from the backend .env file.
BACKEND_API_KEY = os.getenv("BACKEND_API_KEY", "").strip()

if not BACKEND_API_KEY:
    raise RuntimeError(
        "BACKEND_API_KEY is missing. Configure it in the .env file."
    )


@app.middleware("http")
async def verify_backend_api_key(request: Request, call_next):
    """Require the shared API key for backend API requests."""

    # Allow CORS preflight requests.
    if request.method == "OPTIONS":
        return await call_next(request)

    # Keep the health endpoint available for local monitoring.
    if request.url.path == "/health":
        return await call_next(request)

    supplied_key = request.headers.get("X-API-Key", "")

    if not compare_digest(supplied_key, BACKEND_API_KEY):
        return JSONResponse(
            status_code=401,
            content={"detail": "Invalid or missing API key."},
        )

    return await call_next(request)

# Read permitted browser origins from the environment.
# These are development defaults; production origins should be configured separately.
frontend_origins = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

@app.middleware("http")
async def log_requests(request, call_next):
    """Log request method, path, status, duration, and unexpected failures."""

    start_time = time.perf_counter()

    try:
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start_time) * 1000, 2)

        logger.info(
            "request method=%s path=%s status=%s duration_ms=%s",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )

        return response

    except Exception:
        duration_ms = round((time.perf_counter() - start_time) * 1000, 2)

        logger.exception(
            "request_failed method=%s path=%s duration_ms=%s",
            request.method,
            request.url.path,
            duration_ms,
        )
        raise


@app.exception_handler(Exception)
async def handle_unexpected_exception(request, exc):
    """Return a safe error response without exposing internal details."""

    # The request middleware records the exception and traceback.
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An unexpected server error occurred. Check application logs."
        },
    )

class ChatRequest(BaseModel):
    """Input schema for asking a question about an indexed document."""

    document_id: str
    question: str = Field(min_length=1, max_length=2000)
    top_k: int = Field(default=3, ge=1, le=10)


def validate_document_id(document_id: str) -> str:
    """Accept only valid UUIDs before using them in filesystem paths."""

    try:
        return str(UUID(document_id))
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(
            status_code=400,
            detail="Invalid document ID. A UUID is required.",
        )


def get_document_index_paths(document_id: str) -> tuple[Path, Path]:
    """Return the isolated FAISS index and metadata paths for one document."""

    document_dir = STORAGE_DIR / document_id
    return (
        document_dir / "documents.faiss",
        document_dir / "chunks.json",
    )


@app.get("/")
def root():
    """Basic API information."""

    return {
        "message": "AI Document Intelligence Platform API",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    """Check both API availability and PostgreSQL connectivity."""

    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {"status": "healthy", "database": "connected"}

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="The database is unavailable.",
        )


@app.post("/documents/upload", status_code=201, response_model=DocumentUploadResponse)
async def upload_document(file: UploadFile = File(...)):
    """
    Validate a PDF, save it to disk, and register its metadata in PostgreSQL.
    """

    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported.",
        )

    # Read one byte beyond the limit to detect oversized files.
    file_bytes = await file.read(MAX_FILE_SIZE + 1)

    if not file_bytes:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="PDF exceeds the maximum file size of 25 MB.",
        )

    if not file_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="The uploaded file does not have a valid PDF signature.",
        )

    # Extract text to reject malformed PDFs and image-only PDFs that currently
    # have no extractable text. OCR can be added in a later phase.
    try:
        with fitz.open(stream=file_bytes, filetype="pdf") as pdf:
            page_count = len(pdf)
            has_text = any(page.get_text().strip() for page in pdf)

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="The PDF could not be opened or parsed.",
        )

    if page_count == 0:
        raise HTTPException(status_code=400, detail="The PDF has no pages.")

    if not has_text:
        raise HTTPException(
            status_code=422,
            detail="No extractable text found. OCR support is not enabled yet.",
        )

    # Use a server-generated UUID for storage paths; never use the supplied
    # filename as a filesystem path.
    document_id = str(uuid4())
    pdf_path = UPLOAD_DIR / f"{document_id}.pdf"

    db = SessionLocal()

    try:
        pdf_path.write_bytes(file_bytes)

        document = Document(
            document_id=document_id,
            filename=Path(file.filename).name[:255],
            file_path=str(pdf_path),
            page_count=page_count,
            status="UPLOADED",
        )

        db.add(document)
        db.commit()
        db.refresh(document)

        logger.info(
            "document_uploaded document_id=%s filename=%s pages=%s",
            document.document_id,
            document.filename,
            document.page_count,
        )

        return {
            "document_id": document.document_id,
            "filename": document.filename,
            "page_count": document.page_count,
            "status": document.status,
            "message": "PDF uploaded and registered. Index it next.",
        }

    except Exception:
        db.rollback()

        # Avoid leaving an orphaned PDF when its database registration fails.
        pdf_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail="Document upload or database registration failed.",
        )

    finally:
        db.close()


@app.post("/documents/{document_id}/index", response_model=IndexDocumentResponse)
def index_document(document_id: str):
    """
    Extract PDF text, create chunks and embeddings, save FAISS files,
    and update the document's processing status in PostgreSQL.
    """

    document_id = validate_document_id(document_id)
    db = SessionLocal()

    try:
        document = db.get(Document, document_id)

        if document is None:
            raise HTTPException(status_code=404, detail="Document not found.")
        logger.info("document_indexing_started document_id=%s", document_id)
        pdf_path = Path(document.file_path)

        if not pdf_path.is_file():
            raise HTTPException(
                status_code=404,
                detail="The uploaded PDF file was not found on disk.",
            )

        # Extract page text while preserving original page numbers.
        with fitz.open(pdf_path) as pdf:
            pages = [
                {
                    "page_number": page_number,
                    "text": page.get_text(),
                }
                for page_number, page in enumerate(pdf, start=1)
            ]

        chunks = chunk_document(
            pages,
            document_id=document_id,
            chunk_size=500,
            overlap=75,
        )

        if not chunks:
            document.status = "FAILED"
            document.error_message = "No text chunks could be created."
            db.commit()

            raise HTTPException(
                status_code=422,
                detail="No text chunks could be created from this PDF.",
            )

        # Convert each text chunk into a normalized embedding vector.
        embedded_chunks = embed_chunks(chunks)

        if not embedded_chunks:
            raise RuntimeError("Embedding generation returned no results.")

        # Store each document's vectors separately to prevent cross-document
        # retrieval from the wrong FAISS index.
        index_path, metadata_path = get_document_index_paths(document_id)
        index_path.parent.mkdir(parents=True, exist_ok=True)

        build_index(
            embedded_chunks,
            index_path=index_path,
            metadata_path=metadata_path,
        )

        # Record successful indexing in PostgreSQL.
        document.status = "INDEXED"
        document.chunk_count = len(embedded_chunks)
        document.embedding_dimension = len(embedded_chunks[0]["embedding"])
        document.error_message = None
        document.indexed_at = datetime.now(timezone.utc)

        db.commit()
        logger.info(
            "document_indexed document_id=%s chunks=%s dimensions=%s",
            document_id,
            document.chunk_count,
            document.embedding_dimension,
        )
        return {
            "document_id": document_id,
            "status": document.status,
            "page_count": document.page_count,
            "chunk_count": document.chunk_count,
            "embedding_dimension": document.embedding_dimension,
            "message": "Document indexed successfully.",
        }

    except HTTPException:
        raise

    except Exception as exc:
        db.rollback()

        # Record failures so the UI or an administrator can identify them.
        try:
            document = db.get(Document, document_id)

            if document is not None:
                document.status = "FAILED"
                document.error_message = str(exc)[:4000]
                db.commit()
        except Exception:
            db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Document indexing failed. Check the server logs.",
        ) from exc

    finally:
        db.close()


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    """Answer a question using only the selected document's RAG index."""

    document_id = validate_document_id(request.document_id)
    db = SessionLocal()

    try:
        document = db.get(Document, document_id)

        if document is None:
            raise HTTPException(status_code=404, detail="Document not found.")

        if document.status != "INDEXED":
            raise HTTPException(
                status_code=409,
                detail="Document is not indexed yet. Index it before chatting.",
            )

    finally:
        db.close()

    try:
        return answer_question(
            question=request.question,
            document_id=document_id,
            top_k=request.top_k,
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail="Document index not found. Index the PDF first.",
        ) from exc

    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    except RuntimeError as exc:
        raise HTTPException(
            status_code=503,
            detail="The local RAG service is unavailable or failed.",
        ) from exc



 
@app.get("/documents", response_model=DocumentListResponse)
def list_documents(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(
        default=20,
        ge=1,
        le=100,
        description="Number of documents per page (maximum 100)",
    ),
    search: Optional[str] = Query(
        default=None,
        description="Search documents by filename",
    ),
    status: Optional[str] = Query(
        default=None,
        description="Filter by document status",
    ),
):
    """Return a paginated, searchable list of documents."""

    db = SessionLocal()

    try:
        # Start with all documents.
        query = db.query(Document)

        # Filter by filename when a search term is provided.
        if search and search.strip():
            query = query.filter(
                Document.filename.ilike(f"%{search.strip()}%")
            )

        # Filter by status, ignoring capitalization and extra spaces.
        if status and status.strip():
            query = query.filter(
                Document.status == status.strip().upper()
            )

        # Count matching documents before applying pagination.
        total = query.count()

        # Fetch only the requested page.
        documents = (
            query.order_by(Document.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        # Calculate the number of pages (zero if no results).
        total_pages = (total + page_size - 1) // page_size

        return {
            "page": page,
            "page_size": page_size,
            "total": total,
            "total_pages": total_pages,
            "search": search,
            "status": status.strip().upper() if status and status.strip() else None,
            "documents": [
                {
                    "document_id": doc.document_id,
                    "filename": doc.filename,
                    "status": doc.status,
                    "page_count": doc.page_count,
                    "chunk_count": doc.chunk_count,
                    "embedding_dimension": doc.embedding_dimension,
                    "created_at": doc.created_at,
                    "indexed_at": doc.indexed_at,
                }
                for doc in documents
            ],
        }

    finally:
        db.close()


@app.get("/documents/{document_id}",response_model=DocumentDetailResponse)
def get_document(document_id: str):
    """Return metadata for a single document."""

    document_id = validate_document_id(document_id)
    db = SessionLocal()

    try:
        document = db.get(Document, document_id)

        if document is None:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        return {
            "document_id": document.document_id,
            "filename": document.filename,
            "status": document.status,
            "page_count": document.page_count,
            "chunk_count": document.chunk_count,
            "embedding_dimension": document.embedding_dimension,
            "created_at": document.created_at,
            "indexed_at": document.indexed_at,
            "error_message": document.error_message,
        }

    finally:
        db.close()


@app.delete("/documents/{document_id}")
def delete_document(document_id: str):
    """
    Delete a document record and its server-managed artifacts.

    The database record is removed first. If file cleanup fails,
    the response identifies that cleanup is still required.
    """

    document_id = validate_document_id(document_id)
    db = SessionLocal()

    try:
        document = db.get(Document, document_id)

        if document is None:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        # This project stores uploads as <UUID>.pdf.
        pdf_path = UPLOAD_DIR / f"{document_id}.pdf"

        # Each document has its own FAISS index directory.
        index_dir = STORAGE_DIR / document_id

        # Delete the database record first.
        db.delete(document)
        db.commit()
        logger.info("document_deleted document_id=%s", document_id)

    except HTTPException:
        raise

    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not delete the document database record.",
        ) from exc

    finally:
        db.close()

    # Perform filesystem cleanup only on paths derived from the validated UUID.
    cleanup_pending = []

    try:
        pdf_path.unlink(missing_ok=True)
    except OSError:
        cleanup_pending.append("PDF file")

    try:
        # Resolve paths before removal to ensure the directory is within
        # the application's designated document storage directory.
        storage_root = STORAGE_DIR.resolve()
        resolved_index_dir = index_dir.resolve()

        if resolved_index_dir.parent != storage_root:
            cleanup_pending.append("FAISS index directory")
        elif resolved_index_dir.exists():
            shutil.rmtree(resolved_index_dir)

    except OSError:
        cleanup_pending.append("FAISS index directory")

    return {
        "document_id": document_id,
        "deleted": True,
        "cleanup_pending": cleanup_pending,
        "message": (
            "Document record deleted. Some files require cleanup."
            if cleanup_pending
            else "Document and associated files deleted successfully."
        ),
    }



@app.get("/documents/{document_id}/file")
def get_document_pdf(document_id: str):
    """Serve the original PDF associated with a registered document."""

    document_id = validate_document_id(document_id)
    db = SessionLocal()

    try:
        document = db.get(Document, document_id)

        if document is None:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        # Resolve the path recorded in the database.
        pdf_path = Path(document.file_path).resolve()
        uploads_root = UPLOAD_DIR.resolve()

        # Never allow this endpoint to serve arbitrary filesystem paths.
        if pdf_path.parent != uploads_root:
            logger.error(
                "pdf_path_validation_failed document_id=%s",
                document_id,
            )
            raise HTTPException(
                status_code=500,
                detail="The stored PDF path is invalid.",
            )

        if not pdf_path.is_file():
            raise HTTPException(
                status_code=404,
                detail="The PDF file is missing.",
            )

        return FileResponse(
            path=str(pdf_path),
            media_type="application/pdf",
            headers={
                "Content-Disposition": 'inline; filename="document.pdf"',
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, no-store",
            },
        )

    finally:
        db.close()
