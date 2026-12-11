
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel


class DocumentSummary(BaseModel):
    """Fields shown for each document in the document library."""

    document_id: str
    filename: str
    status: str
    page_count: int
    chunk_count: Optional[int] = None
    embedding_dimension: Optional[int] = None
    created_at: datetime
    indexed_at: Optional[datetime] = None


class DocumentListResponse(BaseModel):
    """Paginated response for GET /documents."""

    page: int
    page_size: int
    total: int
    total_pages: int
    search: Optional[str] = None
    status: Optional[str] = None
    documents: List[DocumentSummary]


class DocumentDetailResponse(DocumentSummary):
    """Detailed metadata for GET /documents/{document_id}."""

    error_message: Optional[str] = None


class DocumentUploadResponse(BaseModel):
    """Response returned after uploading a PDF."""

    document_id: str
    filename: str
    page_count: int
    status: str
    message: str


class ChatRequestSchema(BaseModel):
    """Input expected by POST /chat."""

    document_id: str
    question: str
    top_k: int = 3


class ChatResponse(BaseModel):
    """Response returned by document question answering."""

    document_id: str
    question: str
    answer: str
    sources: List[Dict[str, Any]]



class IndexDocumentResponse(BaseModel):
    """Response returned after indexing a PDF."""

    document_id: str
    status: str
    chunk_count: int
    embedding_dimension: int
    message: str
