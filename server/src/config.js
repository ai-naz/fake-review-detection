import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  // Comma-separated list of allowed university email domains
  allowedDomains: (process.env.ALLOWED_EMAIL_DOMAINS || 'kbtu.kz')
    .split(',').map((d) => d.trim().toLowerCase()).filter(Boolean),
  maxFileMb: Number(process.env.MAX_FILE_MB || 20),
  brevo: { apiKey: process.env.BREVO_API_KEY || '', sender: process.env.EMAIL_FROM || '' },
  code: { ttlMinutes: 15, maxAttempts: 5, resendSeconds: 60 },
  credits: {
    signupBonus: 20,
    uploadReward: 10,   // granted when a moderator publishes the material
    downloadCost: 2,    // charged once per material; re-downloads are free
    flagsToAutoHide: 3, // unresolved flags that hide a material automatically
  },
};

// true for "a@kbtu.kz" and subdomains like "a@stud.kbtu.kz"
export function isUniversityEmail(email) {
  const domain = String(email).toLowerCase().split('@')[1];
  if (!domain) return false;
  return config.allowedDomains.some((d) => domain === d || domain.endsWith('.' + d));
}
