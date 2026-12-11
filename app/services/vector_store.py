import json
from pathlib import Path

import faiss
import numpy as np

from app.services.embedding import embed_query


# ------------------------------------------------------------
# 1. CONFIGURATION
# ------------------------------------------------------------

STORAGE_DIR = Path("storage")

# Create the storage directory if it does not exist.
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

INDEX_PATH = STORAGE_DIR / "documents.faiss"
METADATA_PATH = STORAGE_DIR / "chunks.json"


# ------------------------------------------------------------
# 2. BUILD AND SAVE THE VECTOR INDEX
# ------------------------------------------------------------

def build_index(
    embedded_chunks: list[dict],
    index_path: Path = INDEX_PATH,
    metadata_path: Path = METADATA_PATH,
) -> dict:
    """
    Build a FAISS index from embedded document chunks.

    Each chunk must contain:
        document_id
        chunk_id
        page_start
        page_end
        text
        embedding

    Saves:
        A FAISS index containing the vectors.
        A JSON file containing corresponding chunk metadata.
    """

    if not embedded_chunks:
        raise ValueError("Cannot build an index without chunks.")

    # Convert the embedding lists into a 2D NumPy array.
    # Shape: (number_of_chunks, embedding_dimensions)
    vectors = np.asarray(
        [chunk["embedding"] for chunk in embedded_chunks],
        dtype=np.float32,
    )

    # Ensure all vectors have the same dimensions.
    if vectors.ndim != 2 or vectors.shape[1] == 0:
        raise ValueError("Embeddings must be non-empty vectors.")

    if not np.isfinite(vectors).all():
        raise ValueError("Embeddings contain invalid numeric values.")

    # Our embedding model normalizes vectors, so their
    # inner product is equivalent to cosine similarity.
    vector_norms = np.linalg.norm(vectors, axis=1)

    if not np.allclose(vector_norms, 1.0, atol=1e-3):
        raise ValueError(
            "Expected normalized embeddings. "
            "Generate them with normalize_embeddings=True."
        )

    # IndexFlatIP performs exact inner-product similarity search.
    # IndexFlatIP does not compress vectors or approximate results.
    dimension = vectors.shape[1]
    index = faiss.IndexFlatIP(dimension)

    # Add the vectors to FAISS in the same order as their metadata.
    index.add(vectors)

    # Keep metadata separate from the vector index.
    # The list position matches the corresponding FAISS result ID.
    metadata = []

    for chunk in embedded_chunks:
        metadata.append({
            "chunk_id": chunk["chunk_id"],
            "document_id": chunk["document_id"],
            "page_start": chunk["page_start"],
            "page_end": chunk["page_end"],
            "text": chunk["text"],
            "word_count": chunk["word_count"],
        })

    # Create parent directories if custom paths are supplied.
    index_path.parent.mkdir(parents=True, exist_ok=True)
    metadata_path.parent.mkdir(parents=True, exist_ok=True)

    # Persist the index so we can reload it later.
    faiss.write_index(index, str(index_path))

    # Persist metadata in JSON format.
    metadata_path.write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    return {
        "indexed_chunks": index.ntotal,
        "embedding_dimensions": dimension,
    }


# ------------------------------------------------------------
# 3. SEARCH THE INDEX
# ------------------------------------------------------------

def search_chunks(
    query: str,
    top_k: int = 3,
    index_path: Path = INDEX_PATH,
    metadata_path: Path = METADATA_PATH,
) -> list[dict]:
    """
    Find the most relevant document chunks for a question.

    Returns:
        Matching chunk metadata and similarity scores,
        ordered from highest to lowest score.
    """

    if not query.strip():
        raise ValueError("Query cannot be empty.")

    if top_k <= 0:
        raise ValueError("top_k must be greater than zero.")

    # Ensure the index and metadata have both been created.
    if not index_path.exists() or not metadata_path.exists():
        raise FileNotFoundError(
            "Vector index not found. Build the index first."
        )

    # Load the persisted FAISS index.
    index = faiss.read_index(str(index_path))

    # Load the chunk metadata corresponding to the index.
    metadata = json.loads(
        metadata_path.read_text(encoding="utf-8")
    )

    # Verify that vector IDs still correspond to metadata rows.
    if index.ntotal != len(metadata):
        raise RuntimeError(
            "Index and metadata are inconsistent. Rebuild the index."
        )

    # Convert the question into a vector using the same model
    # used to generate the document embeddings.
    query_vector = np.asarray(
        [embed_query(query)],
        dtype=np.float32,
    )

    if query_vector.shape[1] != index.d:
        raise ValueError(
            "Query and document embedding dimensions do not match."
        )

    # FAISS cannot return more results than there are vectors.
    result_count = min(top_k, index.ntotal)

    # Search returns similarity scores and corresponding vector IDs.
    scores, indices = index.search(query_vector, result_count)

    results = []

    for score, vector_id in zip(scores[0], indices[0]):
        # FAISS uses -1 when no result is available.
        if vector_id == -1:
            continue

        # The vector ID identifies the matching metadata entry.
        chunk = metadata[int(vector_id)].copy()

        chunk["similarity_score"] = float(score)
        results.append(chunk)

    return results