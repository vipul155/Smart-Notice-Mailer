import axios from 'axios';

const fallbackSummary = {
  summary: 'AI service is unavailable. The original notice was saved and can be reviewed by recipients.',
  keyPoints: ['Original notice is available in the message body.'],
  actionItems: [],
  deadlines: [],
  priority: 'normal',
  model: 'backend-fallback'
};

export async function generateAiSummary({ title, content, attachments }) {
  const url = process.env.AI_SERVICE_URL || 'http://localhost:8000';
  const files = attachments.map((file) => ({
    originalName: file.originalName,
    path: file.path,
    mimetype: file.mimetype
  }));

  try {
    const response = await axios.post(
      `${url}/summarize-notice`,
      { title, content, files },
      { timeout: 120000 }
    );
    return response.data;
  } catch (error) {
    console.warn('AI service failed:', error.message);
    return fallbackSummary;
  }
}
