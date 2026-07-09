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

/**
 * Build a readable message from an SAP/axios error, including the HTTP
 * status and the OData error code so failures can be diagnosed from the
 * result Excel alone.
 */
function sapErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const response = (error as AxiosError<any>).response;
    const data = response?.data;
    let detail = '';
    // OData error format: { "error": { "code": "...", "message": "..." } }
    // (V2 nests message as { value: "..." }, V4 uses a plain string)
    if (data?.error) {
      const message =
        typeof data.error.message === 'string' ? data.error.message : data.error.message?.value;
      detail = [data.error.code, message].filter(Boolean).join(' - ');
    } else if (typeof data === 'string' && data.length > 0) {
      // Trim HTML/long bodies to something readable
      detail = data.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    }
    if (response) {
      return `HTTP ${response.status}${detail ? `: ${detail}` : ` ${response.statusText}`}`;
    }
    return error.message;
  }
  return error instanceof Error ? error.message : 'Unknown error';
}

/**
 * Shape of the created Header entity returned by the RAP service.
 * Only the fields needed for the result Excel are declared.
 */
interface SapHeaderResponse {
  /** "SUCCESS" when the material document was created. */
  Status?: string;
  /** Human-readable message, e.g. "Material Document 4900003309 created successfully...". */
  Mess?: string;
  /** Material document number. */
  Zmblnr?: string;
  /** Material document year. */
  Zmjahr?: string;
  SAP__Messages?: { message?: string }[];
}

function fail(res: VercelResponse, message: string): void {
  // Handled failures use HTTP 200 with success=false so the frontend can
  // record the message per group and keep going.
  res.status(200).json({ success: false, message, materialDocument: '' } satisfies UploadResponse);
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
      message:
        'Server is not configured. Set SAP_API_URL, SAP_USERNAME and SAP_PASSWORD environment variables.',
      materialDocument: '',
    } satisfies UploadResponse);
    return;
  }

  // Normalize the incoming body: Vercel parses JSON requests into an object,
  // but be defensive in case it arrives as a raw string or not at all.
  let payload: unknown = req.body;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      fail(res, 'Request body is not valid JSON.');
      return;
    }
  }
  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as any)._Item)) {
    fail(res, 'Request body is empty or missing the _Item array - nothing was sent to SAP.');
    return;
  }

  const url = SAP_API_URL.trim();
  const auth = { username: SAP_USERNAME.trim(), password: SAP_PASSWORD };

  // Step 1: fetch CSRF token + session cookies (required by SAP RAP for POST).
  let csrfToken: string;
  let cookies: string;
  try {
    const tokenResponse = await axios.get(`${url}?$top=1`, {
      auth,
      headers: {
        'x-csrf-token': 'fetch',
        Accept: 'application/json',
      },
      timeout: 30000,
    });

    csrfToken = (tokenResponse.headers['x-csrf-token'] as string | undefined) ?? '';
    // Forward the SAP session cookies, otherwise the token is not accepted.
    cookies = (tokenResponse.headers['set-cookie'] ?? [])
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    if (!csrfToken) {
      fail(res, 'CSRF token fetch: SAP did not return an x-csrf-token header.');
      return;
    }
  } catch (error) {
    console.error('CSRF token fetch failed:', error);
    fail(res, `CSRF token fetch failed: ${sapErrorMessage(error)}`);
    return;
  }

  // Step 2: POST the grouped payload (deep insert with _Item).
  // The body is stringified explicitly so the Content-Type header is always
  // present - without it SAP tries to parse the body as XML.
  // IEEE754Compatible=true is required because the payload sends Edm.Decimal
  // values (PackingRatio, Quantity) as strings like "6.000" - without this
  // flag the OData V4 deserializer expects raw JSON numbers and fails with
  // CX_SXML_PARSE_ERROR ("Error while parsing an XML stream").
  try {
    const sapResponse = await axios.post(url, JSON.stringify(payload), {
      auth,
      headers: {
        'x-csrf-token': csrfToken,
        Cookie: cookies,
        'Content-Type': 'application/json;charset=UTF-8;IEEE754Compatible=true',
        Accept: 'application/json;odata.metadata=minimal;IEEE754Compatible=true',
        'OData-Version': '4.0',
      },
      timeout: 55000,
    });

    // The RAP service wraps the material document posting, so the HTTP call
    // can succeed (201) while the business status inside the entity reports
    // a failure - trust the Status field of the returned Header entity.
    const data = (sapResponse.data ?? {}) as SapHeaderResponse;
    const status = (data.Status ?? '').trim().toUpperCase();
    const success = status === '' ? true : status === 'SUCCESS';

    const sapMessages = (data.SAP__Messages ?? [])
      .map((m) => m.message)
      .filter(Boolean)
      .join('; ');
    const message =
      data.Mess?.trim() ||
      sapMessages ||
      (success ? 'Uploaded successfully' : `SAP returned status ${data.Status}`);

    res.status(200).json({
      success,
      message,
      materialDocument: success ? (data.Zmblnr ?? '') : '',
    } satisfies UploadResponse);
  } catch (error) {
    console.error('SAP POST failed:', error);
    fail(res, `SAP POST failed: ${sapErrorMessage(error)}`);
  }
}
