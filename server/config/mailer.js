const nodemailer = require('nodemailer');
const env = require('./env');

const isSmtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

let transporter = null;

if (isSmtpConfigured) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
}

async function sendMail({ to, subject, html, text }) {
  if (!transporter) {
    console.log(`[MAILER DEV FALLBACK] To: ${to} | Subject: ${subject}`);
    return {
      delivered: false,
      mode: 'development-fallback',
      previewText: text || subject,
    };
  }

  const info = await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    html,
    text,
  });

  return {
    delivered: true,
    mode: 'smtp',
    messageId: info.messageId,
  };
}

module.exports = { sendMail, isSmtpConfigured };
