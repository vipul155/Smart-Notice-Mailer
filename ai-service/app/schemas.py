from pydantic import BaseModel


class NoticeFile(BaseModel):
    originalName: str
    path: str
    mimetype: str | None = None


class NoticeSummaryRequest(BaseModel):
    title: str
    content: str
    files: list[NoticeFile] = []


class NoticeSummaryResponse(BaseModel):
    summary: str
    keyPoints: list[str]
    actionItems: list[str]
    deadlines: list[str]
    priority: str
    model: str
    extractedCharacters: int = 0
