// Sends the sign-up confirmation code through Brevo (free plan, no own domain needed:
// a verified sender address such as a Gmail is enough).
// Without BREVO_API_KEY email confirmation is switched off and new accounts are verified at once,
// so the demo keeps working before the email account is set up.
import { config } from './config.js';

export const emailEnabled = () => Boolean(config.brevo.apiKey && config.brevo.sender);

export async function sendCode(to, code) {
  const res = await fetch(process.env.BREVO_URL || 'https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.brevo.apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'PeerNotes', email: config.brevo.sender },
      to: [{ email: to }],
      subject: `PeerNotes: код подтверждения ${code}`,
      textContent: `Ваш код подтверждения PeerNotes: ${code}\n\nКод действует 15 минут. Если вы не регистрировались, просто проигнорируйте это письмо.`,
    }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
