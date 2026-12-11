from app.services.embedding import embed_chunks
from app.services.vector_store import build_index, search_chunks

# Two sample passages with source metadata.
chunks = [
    {
        "chunk_id": 0,
        "document_id": "test-document",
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
        "document_id": "test-document",
        "page_start": 2,
        "page_end": 2,
        "text": (
            "The capital of France is Paris, a major city "
            "in Western Europe."
        ),
        "word_count": 12,
    },
]

# Generate vectors using our existing embedding service.
embedded_chunks = embed_chunks(chunks)

# Build and persist the FAISS index.
summary = build_index(embedded_chunks)

print("\nIndex summary:")
print(summary)

# Search using a question related to the DRDO passage.
query = "What defence technologies does DRDO develop?"
results = search_chunks(query, top_k=2)

print("\nSearch results:")

for result in results:
    print(f"\nDocument: {result['document_id']}")
    print(f"Chunk ID: {result['chunk_id']}")
    print(f"Pages: {result['page_start']}-{result['page_end']}")
    print(f"Similarity: {result['similarity_score']:.4f}")
    print(f"Text: {result['text']}")
