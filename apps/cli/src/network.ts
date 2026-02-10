import fetch, { RequestInit } from 'node-fetch';
import { getApiUrl, getAuthToken } from './config.js';

export async function request(path: string, options: RequestInit = {}) {
  const url = `${getApiUrl()}${path}`;
  const token = getAuthToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        error?: { code: string; message: string };
        code?: string;
        message?: string;
      };
      throw {
        status: response.status,
        body,
      };
    }

    return response.json();
  } catch (err: unknown) {
    const error = err as { code?: string; type?: string; name?: string };
    if (error.code === 'ECONNREFUSED' || error.type === 'system' || error.name === 'FetchError') {
      throw {
        status: 503,
        body: {
          type: 'executor_error',
          code: 'SERVER_UNAVAILABLE',
          message: `Could not connect to the backend at ${getApiUrl()}. Is it running?`,
        },
      };
    }
    throw err;
  }
}
