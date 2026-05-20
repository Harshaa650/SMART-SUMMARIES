"""
Text Extraction Service — PyMuPDF (primary) + pypdf (fallback)
Extracts clean text from PDFs, plain text, and markdown files.
"""

import io
import re
from pathlib import Path
from typing import Optional


def clean_extracted_text(text: str) -> str:
    """
    Clean extracted text: fix common OCR/extraction artifacts.
    """
    # Normalize whitespace
    text = re.sub(r'\r\n', '\n', text)
    text = re.sub(r'\r', '\n', text)

    # Remove excessive blank lines (keep max 2 consecutive)
    text = re.sub(r'\n{4,}', '\n\n\n', text)

    # Fix hyphenated line breaks (common in PDFs)
    text = re.sub(r'(\w)-\n(\w)', r'\1\2', text)

    # Fix broken sentences (line breaks mid-sentence in PDFs)
    text = re.sub(r'([a-z,;])\n([a-z])', r'\1 \2', text)

    # Remove page numbers (common patterns)
    text = re.sub(r'\n\s*\d+\s*\n', '\n', text)
    text = re.sub(r'\n\s*Page \d+\s*of\s*\d+\s*\n', '\n', text, flags=re.IGNORECASE)

    # Normalize spaces
    text = re.sub(r'[ \t]{3,}', '  ', text)

    return text.strip()


def extract_text_pymupdf(file_bytes: bytes) -> str:
    """
    Primary PDF extraction using PyMuPDF (fitz).
    Most accurate for text-based PDFs.
    """
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        pages_text = []
        for page_num in range(len(doc)):
            page = doc[page_num]
            # Use 'text' mode for clean extraction, 'blocks' for layout-aware
            text = page.get_text("text")
            if text.strip():
                pages_text.append(f"[Page {page_num + 1}]\n{text}")
        doc.close()
        return clean_extracted_text("\n\n".join(pages_text))
    except ImportError:
        raise ImportError("PyMuPDF (fitz) not installed. Run: pip install PyMuPDF")
    except Exception as e:
        raise RuntimeError(f"PyMuPDF extraction failed: {e}")


def extract_text_pypdf(file_bytes: bytes) -> str:
    """
    Fallback PDF extraction using pypdf.
    More permissive with malformed PDFs.
    """
    try:
        import pypdf
        reader = pypdf.PdfReader(io.BytesIO(file_bytes))
        pages_text = []
        for i, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            if text.strip():
                pages_text.append(f"[Page {i + 1}]\n{text}")
        return clean_extracted_text("\n\n".join(pages_text))
    except ImportError:
        raise ImportError("pypdf not installed. Run: pip install pypdf")
    except Exception as e:
        raise RuntimeError(f"pypdf extraction failed: {e}")


def extract_text_from_bytes(
    file_bytes: bytes,
    filename: str,
    content_type: str = "",
) -> str:
    """
    Main extraction function. Routes by file type.
    PDF: PyMuPDF primary, pypdf fallback.
    TXT/MD: direct decode.
    Returns clean extracted text.
    """
    ext = Path(filename).suffix.lower()
    ct = content_type.lower()

    # Plain text files
    if ext in (".txt", ".md", ".markdown") or "text/plain" in ct:
        try:
            return clean_extracted_text(file_bytes.decode("utf-8"))
        except UnicodeDecodeError:
            return clean_extracted_text(file_bytes.decode("latin-1", errors="replace"))

    # PDF files
    if ext == ".pdf" or "application/pdf" in ct:
        # Try PyMuPDF first (better quality)
        try:
            text = extract_text_pymupdf(file_bytes)
            if text and len(text) > 100:
                return text
        except Exception as e:
            print(f"PyMuPDF failed ({e}), trying pypdf...")

        # Fallback to pypdf
        try:
            text = extract_text_pypdf(file_bytes)
            if text and len(text) > 50:
                return text
        except Exception as e:
            print(f"pypdf also failed: {e}")

        # Last resort: return metadata
        return f"[PDF: {filename}] Text extraction failed. File may be scanned/image-based."

    # Unsupported format
    return f"[File: {filename}] Unsupported format for text extraction."


def get_document_stats(text: str) -> dict:
    """
    Compute basic document statistics for metadata.
    """
    words = text.split()
    sentences = re.split(r'[.!?]+', text)
    paragraphs = [p for p in text.split('\n\n') if p.strip()]

    return {
        "char_count": len(text),
        "word_count": len(words),
        "sentence_count": len([s for s in sentences if s.strip()]),
        "paragraph_count": len(paragraphs),
        "estimated_read_time_mins": max(1, len(words) // 250),
        "pages_estimated": max(1, len(text) // 3000),
    }
