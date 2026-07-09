/**
 * Vercel Serverless Function: /api/upload
 *
 * Receives one grouped payload from the React app and forwards it to the
 * SAP RAP OData V4 API using Basic Authentication.
 *
 * SAP credentials live ONLY here (in Vercel Environment Variables) and are
 * never exposed to the browser.
 *
 * SAP RAP services require a CSRF token for modifying requests, so the flow is:
 *   1. GET the endpoint with header "x-csrf-token: fetch" -> token + session cookies
 *   2. POST the payload with the token and cookies
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import axios, { AxiosError } from 'axios';

// Allow up to 60s per request - SAP may take a while for large groups.
export const maxDuration = 60;

interface UploadResponse {
  success: boolean;
  message: string;
  materialDocument: string;
}

/** Extract a human-readable error message from an SAP OData error response. */
function extractSapError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<any>;
    const data = axiosError.response?.data;
    // OData V4 error format: { "error": { "code": "...", "message": "..." } }
    if (data?.error?.message) {
      return typeof data.error.message === 'string'
        ? data.error.message
        : data.error.message.value ?? JSON.stringify(data.error.message);
    }
    if (typeof data === 'string' && data.length > 0) {
      // Trim HTML/long bodies to something readable
      return data.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    }
    if (axiosError.response) {
      return `SAP returned HTTP ${axiosError.response.status} ${axiosError.response.statusText}`;
    }
    return axiosError.message;
  }
  return error instanceof Error ? error.message : 'Unknown error';
}

/**
 * Find the material document number in the SAP response.
 * The created entity is returned by RAP; the property name may vary slightly
 * per service, so match any key containing "materialdoc".
 */
function extractMaterialDocument(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (/materialdoc/i.test(key) && value) {
      return String(value);
    }
  }
  return '';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ success: false, message: 'Method not allowed', materialDocument: '' });
    return;
  }

  const { SAP_API_URL, SAP_USERNAME, SAP_PASSWORD } = process.env;
  if (!SAP_API_URL || !SAP_USERNAME || !SAP_PASSWORD) {
    res.status(500).json({
      success: false,
      message: 'Server is not configured. Set SAP_API_URL, SAP_USERNAME and SAP_PASSWORD environment variables.',
      materialDocument: '',
    } satisfies UploadResponse);
    return;
  }

  const auth = { username: SAP_USERNAME, password: SAP_PASSWORD };

  try {
    // Step 1: fetch CSRF token + session cookies.
    // $top=0 keeps the response body empty - we only need the headers.
    const tokenResponse = await axios.get(`${SAP_API_URL}?$top=0`, {
      auth,
      headers: {
        'x-csrf-token': 'fetch',
        Accept: 'application/json',
      },
      timeout: 30000,
    });

    const csrfToken = tokenResponse.headers['x-csrf-token'] as string | undefined;
    // Forward the SAP session cookies, otherwise the token is not accepted.
    const cookies = (tokenResponse.headers['set-cookie'] ?? [])
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    if (!csrfToken) {
      res.status(200).json({
        success: false,
        message: 'Could not obtain CSRF token from SAP.',
        materialDocument: '',
      } satisfies UploadResponse);
      return;
    }

    // Step 2: POST the grouped payload (deep insert with _Item).
    const sapResponse = await axios.post(SAP_API_URL, req.body, {
      auth,
      headers: {
        'x-csrf-token': csrfToken,
        Cookie: cookies,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      timeout: 55000,
    });

    res.status(200).json({
      success: true,
      message: 'Uploaded successfully',
      materialDocument: extractMaterialDocument(sapResponse.data),
    } satisfies UploadResponse);
  } catch (error) {
    // Handled failures are returned with HTTP 200 and success=false so the
    // frontend can record the SAP message per group and keep going.
    res.status(200).json({
      success: false,
      message: extractSapError(error),
      materialDocument: '',
    } satisfies UploadResponse);
  }
}
