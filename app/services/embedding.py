from sentence_transformers import SentenceTransformer

# Load the embedding model once and reuse it.
MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
model = SentenceTransformer(MODEL_NAME)


def embed_chunks(chunks: list[dict]) -> list[dict]:
    """Generate embeddings for document chunks."""

    if not chunks:
        return []

    # Extract text from each chunk.
    texts = [chunk["text"] for chunk in chunks]

    # Convert text into normalized numerical vectors.
    embeddings = model.encode(
        texts,
        batch_size=32,
        show_progress_bar=True,
        normalize_embeddings=True,
        convert_to_numpy=True,
    )

    # Attach each vector to its original chunk.
    return [
        {
            **chunk,
            "embedding": embedding.tolist(),
        }
        for chunk, embedding in zip(chunks, embeddings)
    ]


def embed_query(query: str) -> list[float]:
    """Convert a user question into an embedding."""

    if not query.strip():
        raise ValueError("Query cannot be empty.")

    embedding = model.encode(
        query,
        normalize_embeddings=True,
        convert_to_numpy=True,
    )

    return embedding.tolist()
