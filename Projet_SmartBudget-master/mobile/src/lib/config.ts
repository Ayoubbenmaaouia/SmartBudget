import Constants from 'expo-constants';

const API_PORT = 8000;

/**
 * Base URL of the FastAPI backend.
 *
 * 1. EXPO_PUBLIC_API_URL from mobile/.env wins (use it for a tunnel or a deployed API).
 * 2. Otherwise, in dev, reuse the laptop's LAN IP that Metro is served from
 *    (e.g. "192.168.1.130:8081" -> "http://192.168.1.130:8000"), so the iPhone
 *    running Expo Go hits the API on the same machine.
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');

  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:${API_PORT}`;

  return `http://localhost:${API_PORT}`;
}

export const API_URL = resolveApiUrl();
