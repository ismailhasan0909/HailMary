const nodemailer = require("nodemailer");

function getTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error("Missing SMTP env vars (SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS)");
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
}

async function sendMail({ to, subject, text }) {
  const from = process.env.EMAIL_FROM || "ShushthoAI <no-reply@shushthoai.com>";
  const transport = getTransport();
  await transport.sendMail({ from, to, subject, text });
}

/** Sends email when SMTP is configured; otherwise no-ops (for optional notifications). */
async function sendMailOptional({ to, subject, text }) {
  try {
    await sendMail({ to, subject, text });
    return { sent: true };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("Email not sent:", err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendMail, sendMailOptional };

