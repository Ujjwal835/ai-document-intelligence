from app.services.chunking import chunk_document

# Simulate text extracted from a two-page PDF.
pages = [
    {
        "page_number": 1,
        "text": " ".join(f"word{i}" for i in range(1, 701)),
    },
    {
        "page_number": 2,
        "text": " ".join(f"word{i}" for i in range(701, 1201)),
    },
]

chunks = chunk_document(
    pages=pages,
    document_id="test-document",
    chunk_size=500,
    overlap=75,
)

print(f"Total chunks: {len(chunks)}")

for chunk in chunks:
    print(
        f"\nChunk ID: {chunk['chunk_id']}"
        f"\nWords: {chunk['word_count']}"
        f"\nPages: {chunk['page_start']}-{chunk['page_end']}"
        f"\nStart: {chunk['text'].split()[0]}"
        f"\nEnd: {chunk['text'].split()[-1]}"
    )
