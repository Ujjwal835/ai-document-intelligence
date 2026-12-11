# AI Document Intelligence Platform

A full-stack AI-powered document intelligence application that enables users to upload PDF documents, perform semantic search, and ask natural-language questions using Retrieval-Augmented Generation (RAG) and a locally hosted Large Language Model (LLM).

The platform combines **FastAPI, Next.js, PostgreSQL, FAISS, Sentence Transformers, and Ollama** to provide document ingestion, vector indexing, contextual retrieval, and AI-generated answers with source references.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [RAG Pipeline](#rag-pipeline)
- [Project Structure](#project-structure)
- [Backend Modules](#backend-modules)
- [API Endpoints](#api-endpoints)
- [Database and Vector Storage](#database-and-vector-storage)
- [Installation and Setup](#installation-and-setup)
- [Environment Configuration](#environment-configuration)
- [Running the Application](#running-the-application)
- [How Document Processing Works](#how-document-processing-works)
- [Security](#security)
- [Current Implementation Status](#current-implementation-status)
- [Future Improvements](#future-improvements)

---

## Overview

Traditional document management systems require users to manually search through lengthy PDF files to find relevant information.

This project addresses that problem by implementing a Retrieval-Augmented Generation (RAG) architecture.

Users can:

1. Upload PDF documents.
2. Extract and process document content.
3. Generate vector embeddings using Sentence Transformers.
4. Store searchable vectors in FAISS.
5. Ask questions about uploaded documents.
6. Retrieve semantically relevant passages.
7. Generate context-aware answers using a local LLM.
8. Trace answers back to their source references.

The application runs its language model locally through Ollama, reducing reliance on external LLM APIs.

## Features

### 1. PDF Document Management

- Upload PDF documents.
- Maximum frontend upload size: 25 MB.
- Extract PDF text and page information.
- Store document metadata in PostgreSQL.
- Generate a unique document ID for each uploaded document.
- Track document processing and indexing status.
- Search documents by filename.
- Filter documents by status.
- Paginate document listings.
- View individual document details.
- Delete documents and associated files.
- Retrieve PDF files for document viewing.

### 2. Document Indexing

- Split extracted PDF text into smaller chunks.
- Preserve page-level metadata for source traceability.
- Generate embeddings using Sentence Transformers.
- Create a separate FAISS index for each document.
- Persist vector indexes locally.
- Store chunk metadata alongside the vector index.
- Track chunk count and embedding dimensions.
- Support indexing through the upload workflow and dashboard.
- Allow indexing to be initiated again for eligible uploaded or failed documents.

### 3. Semantic Search

- Convert user questions into embeddings.
- Search document-specific FAISS indexes.
- Retrieve the most relevant text chunks.
- Calculate similarity scores.
- Apply a configurable minimum similarity threshold.
- Filter out low-relevance results before generating answers.

### 4. AI-Powered Question Answering

- Integrate a locally hosted Qwen 2.5 3B model through Ollama.
- Use retrieved document chunks as context.
- Generate natural-language answers.
- Include source labels such as `[S1]`, `[S2]`.
- Validate generated citation labels.
- Handle cases where relevant document context cannot be retrieved.

### 5. Document Dashboard

- View uploaded documents.
- View document processing status.
- Search and filter documents.
- Navigate through paginated results.
- View document metadata and processing details.
- Initiate document indexing.
- Delete documents.
- Refresh document information from the backend.

### 6. Backend API and Security

- RESTful API architecture using FastAPI.
- Next.js server-side API proxy routes.
- Backend API-key authentication using `X-API-Key`.
- Environment-based configuration.
- CORS configuration.
- HTTP request logging.
- Centralized error handling.
- Health-check endpoint.

---

## Technology Stack

| Component | Technology | Purpose |
|---|---|---|
| Frontend | Next.js | Web application |
| UI | React | Component-based interface |
| Styling | Tailwind CSS | Responsive styling |
| UI Components | shadcn/ui | Reusable components |
| Icons | Lucide React | Interface icons |
| Backend | FastAPI | REST API |
| Language | Python | Backend and AI processing |
| ORM | SQLAlchemy | Database operations |
| Database | PostgreSQL 16 | Document metadata |
| Vector Database/Index | FAISS | Semantic vector search |
| Embedding Model | all-MiniLM-L6-v2 | Text embeddings |
| LLM Runtime | Ollama | Local LLM inference |
| Language Model | Qwen 2.5 3B | Answer generation |
| Server | Uvicorn | ASGI application server |

---

## System Architecture

The application follows a client-server architecture with a separate RAG processing pipeline.

```text
                   USER
                    |
                    v
          +--------------------+
          |   Next.js Frontend |
          |                    |
          | Document Dashboard |
          | Upload PDF         |
          | Document Chat      |
          +--------------------+
                    |
                    v
          +--------------------+
          | Next.js API Routes |
          |                    |
          | Server-side Proxy  |
          | API Key Injection  |
          +--------------------+
                    |
                    v
          +--------------------+
          |    FastAPI Backend |
          |                    |
          | Document APIs      |
          | Indexing APIs      |
          | Chat APIs          |
          +--------------------+
                    |
          +---------+----------+
          |                    |
          v                    v
 +----------------+   +----------------+
 |   PostgreSQL   |   | RAG Processing |
 |                |   |                |
 | Document Data  |   | PDF Extraction |
 | Status         |   | Chunking       |
 | Metadata       |   | Embeddings     |
 +----------------+   +----------------+
                              |
                              v
                     +----------------+
                     |     FAISS      |
                     |                |
                     | Vector Index   |
                     | Similarity     |
                     | Search         |
                     +----------------+
                              |
                              v
                     +----------------+
                     | Ollama / Qwen  |
                     |                |
                     | Context-based  |
                     | Answer         |
                     +----------------+
                              |
                              v
                     +----------------+
                     | Chat Response  |
                     | + Sources      |
                     +----------------+
```

### Architecture Responsibilities

**Next.js Frontend**
- Provides the user interface.
- Handles document upload and document management.
- Provides the chat interface.

**Next.js API Routes**
- Proxy browser requests to FastAPI.
- Forward backend authentication headers.
- Keep the backend API key out of client-side JavaScript.

**FastAPI Backend**
- Handles document ingestion and management.
- Coordinates indexing and retrieval.
- Communicates with PostgreSQL, FAISS, and Ollama.

**PostgreSQL**
- Stores document metadata and processing status.

**FAISS**
- Stores and searches document embeddings.

**Ollama**
- Runs the local language model for answer generation.

---

## RAG Pipeline

The platform implements the following Retrieval-Augmented Generation workflow.

### Step 1: PDF Upload

The user uploads a PDF through the Next.js frontend.

The request is forwarded to:

```http
POST /documents/upload
```

The backend processes the uploaded document and creates a document record.

### Step 2: Text Extraction and Chunking

Extracted text is divided into smaller chunks.

Each chunk maintains metadata such as:

- Chunk text.
- Starting page.
- Ending page.
- Chunk position or identifier, where available.

Page metadata helps identify the original document location of retrieved information.

### Step 3: Embedding Generation

The Sentence Transformer model converts text chunks into numerical vectors.

Model:

```text
sentence-transformers/all-MiniLM-L6-v2
```

Embeddings are normalized to support inner-product similarity search.

### Step 4: FAISS Index Creation

The generated embeddings are stored in a document-specific FAISS index.

Index type:

```python
faiss.IndexFlatIP
```

Each document maintains its own vector index and associated chunk metadata.

### Step 5: Question Embedding

When the user submits a question, the same embedding model converts the question into a vector.

### Step 6: Semantic Retrieval

FAISS searches the selected document's vector index and retrieves the most relevant chunks.

The retrieval process uses similarity scores to identify relevant passages.

A configurable threshold is used to filter weakly matching results.

### Step 7: LLM Answer Generation

Retrieved chunks are supplied as context to the local Ollama model.

Model:

```text
qwen2.5:3b
```

The model generates an answer based on the retrieved context.

### Step 8: Source References

Retrieved chunks are assigned source labels such as:

```text
[S1]
[S2]
[S3]
```

The generated response includes source references, which are validated against the available retrieved sources.

---

## Project Structure

The following represents the main application structure. Additional configuration, database, and helper files may exist in the repository.

```text
ai-document-intelligence/
│
├── app/
│   ├── main.py
│   ├── models.py
│   │
│   └── services/
│       ├── chunking.py
│       ├── embedding.py
│       ├── vector_store.py
│       └── rag_service.py
│
├── storage/
│   └── documents/
│       └── <document-uuid>/
│           ├── documents.faiss
│           └── chunks.json
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── documents/
│   │   │   │   └── page.js
│   │   │   │
│   │   │   └── api/
│   │   │       ├── chat/
│   │   │       │   └── route.js
│   │   │       │
│   │   │       └── documents/
│   │   │           ├── route.js
│   │   │           ├── upload/
│   │   │           │   └── route.js
│   │   │           └── [documentId]/
│   │   │               ├── route.js
│   │   │               ├── index/
│   │   │               │   └── route.js
│   │   │               └── file/
│   │   │                   └── route.js
│   │   │
│   │   └── components/
│   │       ├── UploadDocument.jsx
│   │       └── DocumentChat.jsx
│   │
│   ├── package.json
│   └── .env.local
│
├── .env
├── .gitignore
└── README.md
```

### Backend Modules

#### `app/main.py`

Main FastAPI application entry point.

Responsibilities:

- Application initialization.
- API endpoint definitions.
- PDF upload handling.
- Document indexing requests.
- Chat request handling.
- Document listing and search.
- Document details and deletion.
- PDF retrieval.
- API-key middleware.
- CORS configuration.
- Request logging.
- Exception handling.
- Health checks.

#### `app/models.py`

Contains SQLAlchemy database models.

Responsible for representing document metadata and processing state in PostgreSQL.

Document information includes fields such as:

- Document ID.
- Filename.
- Page count.
- Document status.
- Chunk count.
- Embedding dimensions.
- Created timestamp.
- Indexed timestamp.
- Processing error information.

#### `app/services/chunking.py`

Responsible for splitting extracted PDF text into manageable chunks.

Preserves page information to support source traceability.

#### `app/services/embedding.py`

Responsible for loading the Sentence Transformer model and generating embeddings for document chunks and user queries.

Model:

```text
sentence-transformers/all-MiniLM-L6-v2
```

#### `app/services/vector_store.py`

Responsible for:

- Creating FAISS indexes.
- Storing document embeddings.
- Persisting indexes to disk.
- Saving chunk metadata.
- Performing similarity searches.
- Returning retrieved chunks with similarity scores.

Each document has its own storage directory.

#### `app/services/rag_service.py`

Coordinates the RAG workflow.

Responsibilities:

- Generate question embeddings.
- Retrieve relevant document chunks.
- Apply similarity threshold filtering.
- Construct LLM context.
- Assign source labels.
- Communicate with Ollama.
- Validate generated citation labels.
- Return the final answer and source information.

---

## API Endpoints

The following endpoints are implemented in the FastAPI backend.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Backend root endpoint |
| GET | `/health` | Backend health check |
| POST | `/documents/upload` | Upload a PDF document |
| POST | `/documents/{document_id}/index` | Index an uploaded document |
| POST | `/chat` | Ask questions using RAG |
| GET | `/documents` | List documents |
| GET | `/documents/{document_id}` | Retrieve document details |
| DELETE | `/documents/{document_id}` | Delete document and associated files |
| GET | `/documents/{document_id}/file` | Retrieve PDF file |

### Document Listing

The document listing endpoint supports pagination and document search/filtering.

Example:

```http
GET /documents?page=1&page_size=10
```

### Document Indexing

```http
POST /documents/{document_id}/index
```

Builds the vector index for the specified document.

### Chat

```http
POST /chat
```

Accepts a document identifier and user question, retrieves relevant chunks, and generates a contextual response.

Refer to the backend request models for the exact request and response schemas.

---

## Database and Vector Storage

The application uses PostgreSQL and FAISS for different responsibilities.

### PostgreSQL

PostgreSQL stores document metadata and processing information.

Database:

```text
ai_document_intelligence
```

Application role:

```text
ai_doc_app
```

### FAISS

FAISS stores vector representations used for semantic retrieval.

Storage layout:

```text
storage/
└── documents/
    └── <document-uuid>/
        ├── documents.faiss
        └── chunks.json
```

**Why use both PostgreSQL and FAISS?**

| PostgreSQL | FAISS |
|---|---|
| Document metadata | Vector embeddings |
| Document status | Similarity search |
| Filename search | Nearest-neighbor retrieval |
| Pagination and filtering | Relevant chunk retrieval |
| Timestamps and errors | Vector index persistence |

PostgreSQL is the metadata database. FAISS is the vector search engine.

---

## Installation and Setup

### Prerequisites

Ensure the following are installed:

- Python 3.9 or compatible version.
- Node.js and npm.
- PostgreSQL 16.
- Ollama.
- Git.
- FAISS-compatible Python dependencies.

The application was developed and tested in a Linux environment using RHEL 9.7.

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>

cd ai-document-intelligence
```

### 2. Create Python Virtual Environment

```bash
python3 -m venv .venv

source .venv/bin/activate
```

### 3. Install Backend Dependencies

Install the dependencies listed in the project's backend dependency file.

If a `requirements.txt` is present:

```bash
pip install -r requirements.txt
```

If dependencies are not yet recorded, generate a reviewed dependency file from the working environment before setting up another machine.

### 4. Configure PostgreSQL

Open PostgreSQL:

```bash
sudo -u postgres psql
```

Create the application role:

```sql
CREATE ROLE ai_doc_app WITH LOGIN;
```

Set its password:

```sql
\password ai_doc_app
```

Create the database:

```sql
CREATE DATABASE ai_document_intelligence
OWNER ai_doc_app;
```

Exit PostgreSQL:

```sql
\q
```

Ensure the application role has the permissions required by the database schema and migrations.

### 5. Configure Backend Environment

Create the backend `.env` file in the project root.

Configure the database connection and the settings expected by your application's configuration module.

At minimum, configure the backend API key:

```env
BACKEND_API_KEY=YOUR_GENERATED_SECRET_KEY
```

Generate a secure API key:

```bash
openssl rand -hex 32
```

Use the same key in the frontend server-side configuration.

Do not commit `.env` to GitHub.

### 6. Install and Configure Ollama

Install Ollama according to its official installation instructions.

Download the model:

```bash
ollama pull qwen2.5:3b
```

Start Ollama if it is not already running:

```bash
ollama serve
```

Verify the model:

```bash
ollama list
```

The backend should be configured to communicate with the Ollama service available on your machine.

### 7. Prepare the Embedding Model

The project uses:

```text
sentence-transformers/all-MiniLM-L6-v2
```

On the first run, Sentence Transformers may need to download the model.

For offline environments, download/cache the model in an environment with access first and make it available to the target machine.

If the model is already cached, offline mode can be enabled:

```bash
export HF_HUB_OFFLINE=1
export TRANSFORMERS_OFFLINE=1
```

The model cache must exist before enabling offline mode.

### 8. Configure the Frontend

Navigate to the frontend:

```bash
cd frontend
```

Install packages:

```bash
npm install
```

Create:

```text
frontend/.env.local
```

Configure:

```env
API_BACKEND_URL=http://127.0.0.1:8000
BACKEND_API_KEY=YOUR_GENERATED_SECRET_KEY
```

Replace the key with the same secret configured in the backend `.env`.

These values are used by the Next.js server-side API routes. Do not expose the backend key through a `NEXT_PUBLIC_` environment variable.

---

## Running the Application

The backend and frontend run as separate services.

### Start Backend

From the project root:

```bash
source .venv/bin/activate
```

Start FastAPI:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend:

```text
http://127.0.0.1:8000
```

Health check:

```text
http://127.0.0.1:8000/health
```

API documentation, if enabled and accessible with the configured authentication:

```text
http://127.0.0.1:8000/docs
```

### Start Frontend

Open another terminal:

```bash
cd frontend

npm run dev
```

Frontend:

```text
http://localhost:3000
```

For remote development access, the Next.js server can be started with:

```bash
npm run dev -- --hostname 0.0.0.0
```

Ensure firewall rules and network access are configured appropriately before exposing the development server.

---

## How Document Processing Works

A typical user workflow is:

1. Open the document dashboard.
2. Select a PDF file.
3. Upload the document.
4. The backend processes the PDF and saves its document metadata.
5. The user initiates indexing.
6. Text is divided into chunks.
7. Embeddings are generated.
8. FAISS creates and saves the document-specific vector index.
9. The document status is updated.
10. The user selects the indexed document and asks a question.
11. The backend retrieves relevant chunks.
12. Ollama generates an answer using the retrieved context.
13. The response includes source references.

Document indexing can also be initiated from the dashboard using the document's persisted status. This allows uploaded or failed documents to remain eligible for indexing after a dashboard refresh.

---

## Security

The application includes backend API-key protection.

### API Key Middleware

The FastAPI backend validates the following header:

```http
X-API-Key: YOUR_SECRET_KEY
```

The middleware:

- Allows health-check requests without an API key.
- Allows CORS preflight requests.
- Protects other backend endpoints.
- Returns HTTP 401 when the key is missing or invalid.

### Next.js API Proxy

The browser communicates with Next.js API routes rather than calling FastAPI directly.

The Next.js server adds the API key when forwarding requests to the backend.

This prevents the backend API key from being included in client-side JavaScript.

### Important Security Notes

- Never commit `.env` or `frontend/.env.local`.
- Never publish API keys, database passwords, or proxy credentials.
- Use HTTPS when deploying outside a trusted development environment.
- API-key protection does not replace user authentication.
- Implement user authentication and document-level authorization before allowing access by multiple untrusted users.

---

## Current Implementation Status

The following components have been implemented and exercised during development:

| Component | Status |
|---|---|
| FastAPI backend | Implemented |
| PostgreSQL integration | Implemented |
| PDF upload | Implemented |
| PDF text processing | Implemented |
| Document chunking | Implemented |
| Sentence Transformer embeddings | Implemented |
| FAISS vector indexing | Implemented |
| Document-specific vector storage | Implemented |
| Semantic retrieval | Implemented |
| Similarity threshold filtering | Implemented |
| Ollama integration | Implemented |
| Context-based answer generation | Implemented |
| Source-label generation and validation | Implemented |
| Document listing and search | Implemented |
| Pagination and status filtering | Implemented |
| Document details and deletion | Implemented |
| Next.js dashboard | Implemented |
| Backend API-key middleware | Implemented |
| Next.js API proxy routes | Implemented |
| PDF retrieval endpoint | Implemented |

Some frontend chat, source-display, PDF-viewer, and production-hardening behavior still requires end-to-end verification. Feature presence in the code should not be treated as proof of production readiness.

---

## Future Improvements

Potential areas for further development:

- Complete end-to-end chat and source citation verification.
- Improve citation-to-page navigation in the PDF viewer.
- Add user authentication and role-based access control.
- Implement document-level permissions.
- Support multiple