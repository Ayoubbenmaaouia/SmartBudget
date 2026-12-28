const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return "L'e-mail est obligatoire.";
  if (!EMAIL_RE.test(email.trim())) return 'E-mail invalide.';
}

export function validatePassword(password: string): string | undefined {
  if (password.length < 8) return 'Au moins 8 caractères.';
  if (password.length > 72) return '72 caractères maximum.';
}
