import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    originalName: String,
    storedName: String,
    path: String,
    mimetype: String,
    size: Number
  },
  { _id: false }
);

const aiSummarySchema = new mongoose.Schema(
  {
    summary: String,
    keyPoints: [String],
    actionItems: [String],
    deadlines: [String],
    priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
    model: String
  },
  { _id: false }
);

const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    content: { type: String, required: true },
    audience: { type: String, enum: ['organization', 'team'], default: 'organization' },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
    priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
    attachments: [attachmentSchema],
    aiSummary: aiSummarySchema,
    recipients: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

export const Notice = mongoose.model('Notice', noticeSchema);
