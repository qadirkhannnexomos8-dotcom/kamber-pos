const activeTokens = new Map();

export function rememberOwnerPinToken(token, userId, expiresAt) {
  for (const [oldToken, details] of activeTokens) if (details.userId === String(userId)) activeTokens.delete(oldToken);
  activeTokens.set(token, { userId: String(userId), expiresAt });
}

export function isOwnerPinTokenValid(token, userId) {
  const entry = activeTokens.get(token);
  if (!entry) return false;
  if (entry.expiresAt <= Date.now()) { activeTokens.delete(token); return false; }
  return entry.userId === String(userId);
}

export function revokeOwnerPinToken(token, userId) {
  const entry = activeTokens.get(token);
  if (!entry || entry.userId !== String(userId)) return false;
  activeTokens.delete(token);
  return true;
}

export function clearOwnerPinTokens() {
  activeTokens.clear();
}
