import dotenv from 'dotenv';
import nodemailer from 'nodemailer';

dotenv.config();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

await transporter.verify();

const info = await transporter.sendMail({
  from: process.env.SMTP_FROM,
  to: 'zilagurgaon@gmail.com',
  subject: 'Smart Notice AI SMTP direct test',
  text: 'This is a direct SMTP test from Smart Notice AI.'
});

console.log(JSON.stringify({
  accepted: info.accepted,
  rejected: info.rejected,
  response: info.response,
  messageId: info.messageId
}, null, 2));
