"""
Chunker Service — LangChain RecursiveCharacterTextSplitter equivalent
Splits document text into overlapping chunks for embeddings + RAG.
"""

import re
from typing import List, Tuple
from dataclasses import dataclass


@dataclass
class TextChunk:
    content: str
    chunk_index: int
    start_char: int
    end_char: int
    char_count: int
    word_count: int
    metadata: dict


class RecursiveCharacterTextSplitter:
    """
    Port of LangChain's RecursiveCharacterTextSplitter logic.
    Splits on paragraphs → sentences → words → chars in priority order.
    """

    SEPARATORS = [
        "\n\n\n",   # Multiple blank lines (section breaks)
        "\n\n",     # Paragraph breaks
        "\n",       # Line breaks
        ". ",       # Sentence ends
        "! ",
        "? ",
        "; ",
        ": ",
        ", ",
        " ",        # Word breaks
        "",         # Character-level fallback
    ]

    def __init__(
        self,
        chunk_size: int = 1500,
        chunk_overlap: int = 200,
        separators: List[str] = None,
        length_function=len,
    ):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        self.separators = separators or self.SEPARATORS
        self.length_function = length_function

    def _split_text(self, text: str, separators: List[str]) -> List[str]:
        """Recursively split text using separators in priority order."""
        final_chunks = []
        separator = separators[-1]  # Default: character-level

        # Find the highest-priority separator that exists in the text
        new_separators = []
        for i, sep in enumerate(separators):
            if sep == "":
                separator = sep
                break
            if sep in text:
                separator = sep
                new_separators = separators[i + 1:]
                break

        splits = text.split(separator) if separator else list(text)
        good_splits = []

        for split in splits:
            if self.length_function(split) < self.chunk_size:
                good_splits.append(split)
            else:
                if good_splits:
                    merged = self._merge_splits(good_splits, separator)
                    final_chunks.extend(merged)
                    good_splits = []
                if new_separators:
                    other_chunks = self._split_text(split, new_separators)
                    final_chunks.extend(other_chunks)
                else:
                    final_chunks.append(split)

        if good_splits:
            merged = self._merge_splits(good_splits, separator)
            final_chunks.extend(merged)

        return final_chunks

    def _merge_splits(self, splits: List[str], separator: str) -> List[str]:
        """Merge splits while respecting chunk_size, with overlap."""
        chunks = []
        current_chunks = []
        current_len = 0
        sep_len = self.length_function(separator)

        for split in splits:
            split_len = self.length_function(split)
            total = current_len + split_len + (sep_len if current_chunks else 0)

            if total > self.chunk_size:
                if current_chunks:
                    chunk = separator.join(current_chunks)
                    if chunk.strip():
                        chunks.append(chunk)

                    # Keep overlap: pop from front while still over overlap
                    while current_chunks and current_len > self.chunk_overlap:
                        popped = current_chunks.pop(0)
                        current_len -= self.length_function(popped) + sep_len
                    current_len = max(0, current_len)

            current_chunks.append(split)
            current_len += split_len + (sep_len if len(current_chunks) > 1 else 0)

        if current_chunks:
            chunk = separator.join(current_chunks)
            if chunk.strip():
                chunks.append(chunk)

        return chunks

    def split_text(self, text: str) -> List[str]:
        return self._split_text(text, self.separators)

    def create_chunks(self, text: str, metadata: dict = None) -> List[TextChunk]:
        """Split text and return structured TextChunk objects with positions."""
        raw_chunks = self.split_text(text)
        chunks = []
        cursor = 0

        for i, chunk_content in enumerate(raw_chunks):
            # Find actual position in original text
            start = text.find(chunk_content[:50], cursor) if chunk_content else cursor
            if start == -1:
                start = cursor
            end = start + len(chunk_content)
            cursor = max(0, end - self.chunk_overlap)

            chunks.append(TextChunk(
                content=chunk_content,
                chunk_index=i,
                start_char=start,
                end_char=end,
                char_count=len(chunk_content),
                word_count=len(chunk_content.split()),
                metadata=metadata or {},
            ))

        return chunks


def chunk_document(
    text: str,
    doc_id: str = "",
    doc_name: str = "",
    chunk_size: int = 1500,
    chunk_overlap: int = 200,
) -> List[TextChunk]:
    """
    Main chunking function. Returns a list of TextChunk objects.
    Default: 1500 char chunks with 200 char overlap — optimized for
    LLM context windows and embedding quality.
    """
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )
    metadata = {"doc_id": doc_id, "doc_name": doc_name}
    chunks = splitter.create_chunks(text, metadata)
    return chunks


def get_map_reduce_text(text: str, max_chunk_size: int = 6000) -> Tuple[bool, List[str]]:
    """
    Decide if map-reduce is needed and return chunks for it.
    Returns (needs_map_reduce, chunks)
    """
    if len(text) <= max_chunk_size:
        return False, [text]

    # For map-reduce, use larger chunks to preserve context
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=max_chunk_size,
        chunk_overlap=300,
    )
    chunks = splitter.split_text(text)
    return True, chunks
