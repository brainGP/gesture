import nodemailer from 'nodemailer';

export class EmailDeliveryError extends Error {
  constructor(code, message, status = 502) { super(message); this.code = code; this.status = status; }
}

export function gmailConfiguration(env) {
  const user = (env.GMAIL_USER || '').trim();
  // Google displays app passwords in groups; spaces are not part of the password.
  const pass = (env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '');
  if (!/^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(user) || !/^[A-Za-z0-9]{16}$/.test(pass)) {
    throw new EmailDeliveryError('GMAIL_CONFIG', 'Email sign-in needs GMAIL_USER and the 16-character GMAIL_APP_PASSWORD in hand-games/.env. Save the file and restart the backend.', 503);
  }
  return { user, pass };
}

export function createGmailMailer(env = process.env, createTransport = nodemailer.createTransport) {
  let transport;
  return {
    checkConfiguration() { gmailConfiguration(env); },
    async sendCode(email, code) {
      const auth = gmailConfiguration(env);
      if (!/^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(email) || !/^\d{6}$/.test(code)) throw new EmailDeliveryError('EMAIL_INPUT', 'Enter a valid email address and request a new code.', 400);
      transport ||= createTransport({ host:'smtp.gmail.com', port:465, secure:true, auth, connectionTimeout:10000, greetingTimeout:10000, socketTimeout:15000, logger:false, debug:false });
      try {
        const result = await transport.sendMail({
          from: { name:'Handplay', address:auth.user },
          to: email,
          subject:'Your Handplay sign-in code',
          text:`Your one-time code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`
        });
        if (!result.accepted?.some(address => String(address).toLowerCase() === email.toLowerCase()) || result.rejected?.length) {
          throw new EmailDeliveryError('GMAIL_RECIPIENT', 'Gmail did not accept this recipient. Check the email address and try again.');
        }
      } catch (error) {
        if (error instanceof EmailDeliveryError) throw error;
        if (error.code === 'EAUTH') throw new EmailDeliveryError('GMAIL_AUTH', 'Gmail rejected the login. Check GMAIL_USER and the Google app password, enable 2-Step Verification, then restart the backend.');
        if (['ETIMEDOUT','ESOCKET','ECONNECTION','EDNS'].includes(error.code)) throw new EmailDeliveryError('GMAIL_CONNECTION', 'Could not connect to Gmail. Check the server internet connection and try again shortly.');
        if (error.responseCode === 454 || error.responseCode === 421) throw new EmailDeliveryError('GMAIL_LIMIT', 'Gmail temporarily limited sending. Wait and try again later.');
        throw new EmailDeliveryError('GMAIL_SEND', 'Gmail could not send this code. Check the recipient address and Gmail account, then try again.');
      }
    }
  };
}
