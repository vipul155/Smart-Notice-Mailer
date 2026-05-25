from pathlib import Path

from docx import Document
from pypdf import PdfReader


def extract_text_from_file(file_path: str, mimetype: str | None = None) -> str:
    path = Path(file_path)
    if not path.exists():
        return f"[File not found: {path.name}]"

    suffix = path.suffix.lower()
    if mimetype == "application/pdf" or suffix == ".pdf":
        return extract_pdf(path)
    if mimetype == "application/vnd.openxmlformats-officedocument.wordprocessingml.document" or suffix == ".docx":
        return extract_docx(path)
    if mimetype == "text/plain" or suffix == ".txt":
        return extract_txt(path)
    return f"[Unsupported file type: {path.name}]"


def extract_pdf(path: Path) -> str:
    reader = PdfReader(str(path))
    pages = []
    for page in reader.pages:
        pages.append(page.extract_text() or "")
    return "\n".join(pages).strip()


def extract_docx(path: Path) -> str:
    document = Document(str(path))
    paragraphs = [paragraph.text for paragraph in document.paragraphs if paragraph.text.strip()]
    return "\n".join(paragraphs).strip()


def extract_txt(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8").strip()
    except UnicodeDecodeError:
        return path.read_text(encoding="latin-1").strip()
