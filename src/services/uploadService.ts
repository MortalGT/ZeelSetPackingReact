/**
 * Frontend service that talks to the Vercel serverless function.
 * The browser never sees the SAP URL or credentials.
 */
import axios from 'axios';
import { SapPayload, UploadResponse } from '../types';

export async function uploadGroupToSap(payload: SapPayload): Promise<UploadResponse> {
  try {
    const response = await axios.post<UploadResponse>('/api/upload', payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 120000,
    });
    return response.data;
  } catch (error) {
    // Network error or unexpected server failure - report it per group
    // instead of aborting the whole run.
    const message = axios.isAxiosError(error)
      ? error.response?.data?.message ?? error.message
      : error instanceof Error
        ? error.message
        : 'Unknown error';
    return { success: false, message, materialDocument: '' };
  }
}
