import nodemailer from 'nodemailer';

function createTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return nodemailer.createTransport({ jsonTransport: true });
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

function renderEmail({ notice, senderName }) {
  const summary = notice.aiSummary || {};
  const keyPoints = (summary.keyPoints || []).map((point) => `<li>${point}</li>`).join('');
  const actions = (summary.actionItems || []).map((item) => `<li>${item}</li>`).join('');
  const deadlines = (summary.deadlines || []).map((item) => `<li>${item}</li>`).join('');

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#172033">
      <h2>${notice.title}</h2>
      <p><strong>Sent by:</strong> ${senderName}</p>
      <p><strong>Priority:</strong> ${notice.priority}</p>
      <hr/>
      <h3>Original Notice</h3>
      <p>${notice.content.replace(/\n/g, '<br/>')}</p>
      <hr/>
      <h3>AI Summary</h3>
      <p>${summary.summary || 'No summary generated.'}</p>
      <h4>Key Points</h4>
      <ul>${keyPoints || '<li>No key points found.</li>'}</ul>
      <h4>Action Items</h4>
      <ul>${actions || '<li>No action items found.</li>'}</ul>
      <h4>Deadlines</h4>
      <ul>${deadlines || '<li>No deadlines found.</li>'}</ul>
    </div>
  `;
}

export async function sendNoticeEmail({ notice, recipients, senderName }) {
  const transporter = createTransporter();
  const attachments = (notice.attachments || []).map((file) => ({
    filename: file.originalName,
    path: file.path
  }));

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || 'Smart Notice AI <notices@smartnotice.ai>',
    to: recipients.map((user) => user.email).join(','),
    subject: `[${notice.priority.toUpperCase()}] ${notice.title}`,
    html: renderEmail({ notice, senderName }),
    attachments
  });

  if (info.message) {
    console.log('Email JSON transport output:', info.message.toString());
  }

  return info;
}

export async function sendOtpEmail({ email, name, otp }) {
  const transporter = createTransporter();
  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || 'Smart Notice AI <notices@smartnotice.ai>',
    to: email,
    subject: 'Smart Notice AI email verification code',
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.5;color:#172033">
        <h2>Smart Notice AI verification</h2>
        <p>Hello ${name},</p>
        <p>Use this OTP to verify your email and complete registration:</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:4px">${otp}</p>
        <p>This code expires in 10 minutes.</p>
      </div>
    `
  });

  if (info.message) {
    console.log('OTP email JSON transport output:', info.message.toString());
  }

  return info;
}
