import os
import re
from collections import Counter

from app.extractors import extract_text_from_file
from app.schemas import NoticeSummaryRequest, NoticeSummaryResponse

_pipeline = None


def summarize_notice(payload: NoticeSummaryRequest) -> NoticeSummaryResponse:
    file_sections = []
    for file in payload.files:
        extracted = extract_text_from_file(file.path, file.mimetype)
        if extracted:
            file_sections.append(f"Attachment: {file.originalName}\n{extracted}")

    combined_text = "\n\n".join([payload.title, payload.content, *file_sections]).strip()
    max_chars = int(os.getenv("MAX_INPUT_CHARS", "12000"))
    clipped_text = combined_text[:max_chars]

    summary, model = summarize_text(clipped_text)
    key_points = extract_key_points(clipped_text)
    action_items = extract_action_items(clipped_text)
    deadlines = extract_deadlines(clipped_text)
    priority = detect_priority(clipped_text)

    return NoticeSummaryResponse(
        summary=summary,
        keyPoints=key_points,
        actionItems=action_items,
        deadlines=deadlines,
        priority=priority,
        model=model,
        extractedCharacters=len(combined_text),
    )


def summarize_text(text: str) -> tuple[str, str]:
    if not text:
        return "No readable content was found in the notice or attachments.", "empty-input"

    use_transformers = os.getenv("USE_TRANSFORMERS", "false").lower() == "true"
    if use_transformers:
        try:
            return transformer_summary(text), os.getenv("HF_SUMMARIZATION_MODEL", "facebook/bart-large-cnn")
        except Exception as error:
            print(f"Transformer summarization failed. Using fallback. Error: {error}")

    return fallback_summary(text), "extractive-fallback"


def transformer_summary(text: str) -> str:
    global _pipeline
    if _pipeline is None:
        from transformers import pipeline

        model_name = os.getenv("HF_SUMMARIZATION_MODEL", "facebook/bart-large-cnn")
        _pipeline = pipeline("summarization", model=model_name)

    result = _pipeline(text[:4096], max_length=180, min_length=45, do_sample=False)
    return result[0]["summary_text"].strip()


def fallback_summary(text: str) -> str:
    sentences = split_sentences(text)
    if len(sentences) <= 3:
        return " ".join(sentences)

    words = re.findall(r"[a-zA-Z]{4,}", text.lower())
    stop_words = {
        "this", "that", "with", "from", "have", "will", "your", "about", "there",
        "their", "please", "notice", "team", "should", "would", "could", "were",
        "been", "into", "also", "than", "then", "them"
    }
    frequencies = Counter(word for word in words if word not in stop_words)

    scored = []
    for index, sentence in enumerate(sentences):
        score = sum(frequencies[word] for word in re.findall(r"[a-zA-Z]{4,}", sentence.lower()))
        scored.append((score, index, sentence))

    best = sorted(scored, reverse=True)[:4]
    ordered = [sentence for _score, _index, sentence in sorted(best, key=lambda item: item[1])]
    return " ".join(ordered)


def extract_key_points(text: str) -> list[str]:
    sentences = split_sentences(text)
    points = []
    for sentence in sentences:
        lowered = sentence.lower()
        if any(keyword in lowered for keyword in ["important", "required", "deadline", "meeting", "submit", "exam", "event", "schedule"]):
            points.append(clean_point(sentence))
        if len(points) == 5:
            break
    return points or [clean_point(sentence) for sentence in sentences[:3]]


def extract_action_items(text: str) -> list[str]:
    patterns = [
        r"[^.?!]*(?:submit|attend|complete|upload|send|prepare|register|fill|bring|join|review)[^.?!]*[.?!]?",
        r"[^.?!]*(?:must|should|required to|need to|requested to)[^.?!]*[.?!]?",
    ]
    items = []
    for pattern in patterns:
        for match in re.findall(pattern, text, flags=re.IGNORECASE):
            point = clean_point(match)
            if point and point not in items:
                items.append(point)
            if len(items) == 5:
                return items
    return items


def extract_deadlines(text: str) -> list[str]:
    patterns = [
        r"\b(?:by|before|on|due)\s+([A-Z]?[a-z]+day,?\s+\d{1,2}(?:st|nd|rd|th)?(?:\s+[A-Z]?[a-z]+)?(?:,?\s+\d{4})?)",
        r"\b(?:by|before|on|due)\s+(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
        r"\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})",
    ]
    deadlines = []
    for pattern in patterns:
        for match in re.findall(pattern, text, flags=re.IGNORECASE):
            value = clean_point(match)
            if value not in deadlines:
                deadlines.append(value)
    return deadlines[:5]


def detect_priority(text: str) -> str:
    lowered = text.lower()
    if any(word in lowered for word in ["urgent", "immediately", "critical", "asap", "emergency"]):
        return "urgent"
    if any(word in lowered for word in ["important", "deadline", "mandatory", "required"]):
        return "high"
    if any(word in lowered for word in ["optional", "informational", "fyi"]):
        return "low"
    return "normal"


def split_sentences(text: str) -> list[str]:
    normalized = re.sub(r"\s+", " ", text).strip()
    if not normalized:
        return []
    return [sentence.strip() for sentence in re.split(r"(?<=[.!?])\s+", normalized) if sentence.strip()]


def clean_point(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip(" -:\n\t")
