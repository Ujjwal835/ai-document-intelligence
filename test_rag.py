from app.services.embedding import embed_chunks
from app.services.vector_store import build_index
from app.services.rag_service import answer_question


# Sample document passages.
chunks = [
    {
        "chunk_id": 0,
        "document_id": "drdo-report",
        "page_start": 1,
        "page_end": 1,
        "text": (
            "DRDO develops defence technologies for India, "
            "including systems for military applications."
        ),
        "word_count": 12,
    },
    {
        "chunk_id": 1,
        "document_id": "geography-report",
        "page_start": 2,
        "page_end": 2,
        "text": (
            "The capital of France is Paris, a major city "
            "in Western Europe."
        ),
        "word_count": 12,
    },
]

# Generate embeddings and build a test index.
embedded_chunks = embed_chunks(chunks)
build_index(embedded_chunks)

# Ask a question about the sample document.
result = answer_question(
    "What does DRDO develop?",
    top_k=2,
)

print("\nANSWER:")
print(result["answer"])

print("\nSOURCES:")
for source in result["sources"]:
    print(
        f"{source['source']}: "
        f"Document={source['document_id']}, "
        f"Pages={source['page_start']}-{source['page_end']}, "
        f"Similarity={source['similarity_score']:.4f}"
    )
