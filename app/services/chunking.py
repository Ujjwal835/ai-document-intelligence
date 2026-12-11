from typing import Any


def chunk_document(
    pages: list[dict[str, Any]],
    document_id: str,
    chunk_size: int = 500,
    overlap: int = 75,
) -> list[dict[str, Any]]:
    """
    Split extracted document text into overlapping word-based chunks.

    Args:
        pages:
            A list of dictionaries containing page_number and text.
        document_id:
            Unique identifier of the uploaded document.
        chunk_size:
            Maximum number of words in each chunk.
        overlap:
            Number of words repeated between consecutive chunks.

    Returns:
        A list of chunks containing text and source metadata.
    """

    # Validate the chunking configuration.
    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than zero.")

    if overlap < 0 or overlap >= chunk_size:
        raise ValueError(
            "overlap must be non-negative and smaller than chunk_size."
        )

    # Combine the words from all pages while remembering
    # which original page each word belongs to.
    words = []

    for page in pages:
        page_number = page["page_number"]
        page_text = page.get("text", "")

        for word in page_text.split():
            words.append({
                "word": word,
                "page_number": page_number,
            })

    # Return an empty list when the document contains no text.
    if not words:
        return []

    chunks = []
    start = 0

    # Move through the document in overlapping windows.
    while start < len(words):
        end = min(start + chunk_size, len(words))

        # Extract the current window of words.
        current_words = words[start:end]

        # Reconstruct the text for this chunk.
        chunk_text = " ".join(
            item["word"] for item in current_words
        )

        # Determine which original PDF pages contribute to
        # this chunk. A chunk may span multiple pages.
        page_numbers = [
            item["page_number"] for item in current_words
        ]

        chunks.append({
            "chunk_id": len(chunks),
            "document_id": document_id,
            "page_start": min(page_numbers),
            "page_end": max(page_numbers),
            "text": chunk_text,
            "word_count": len(current_words),
        })

        # Stop after processing the final chunk.
        if end == len(words):
            break

        # Advance by chunk_size minus overlap so that some
        # words from the previous chunk appear again.
        start += chunk_size - overlap

    return chunks