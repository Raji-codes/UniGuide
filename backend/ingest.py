from pathlib import Path
from rag_engine import extract_title, infer_category, upsert_document

DATA_DIR = Path(__file__).parent / "data"


def ingest_default_corpus() -> int:
    if not DATA_DIR.exists():
        return 0

    total_chunks = 0
    for file_path in sorted(DATA_DIR.iterdir()):
        if file_path.suffix.lower() not in {".md", ".txt"}:
            continue
        raw_text = file_path.read_text(encoding="utf-8")
        doc_id = file_path.stem
        title = extract_title(file_path.name, raw_text)
        category = infer_category(file_path.name, raw_text)
        count = upsert_document(
            doc_id=doc_id,
            title=title,
            category=category,
            source_file=file_path.name,
            raw_text=raw_text,
        )
        total_chunks += count
        print(f"Indexed {file_path.name} [{category}] -> {count} chunks")

    return total_chunks


if __name__ == "__main__":
    chunks = ingest_default_corpus()
    print(f"Total indexed chunks in ChromaDB: {chunks}")
