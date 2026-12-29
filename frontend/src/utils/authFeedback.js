export function passwordFeedback(password) {
  if (!password) return '';
  const bytes = new TextEncoder().encode(password).length;
  if (password.length < 8 || bytes > 72) return 'Check length';
  return password.length >= 12 && /[A-Z]/.test(password) && /\d/.test(password) ? 'Strong' : 'Meets length requirement';
}
