import { HttpClient } from '../http';

export abstract class Resource {
  constructor(protected readonly http: HttpClient) {}
}

export type Dict = Record<string, unknown>;

export interface ListQuery {
  page?: number;
  pageSize?: number;
}

/** A file to upload: bytes (a Buffer or Uint8Array) or a Blob, with the name and type to send it under. */
export interface UploadFile {
  content: Blob | Uint8Array;
  filename: string;
  /** For example `image/png`. */
  mimeType?: string;
}

export function formWithFile(file: UploadFile, fields: Record<string, string | undefined> = {}): FormData {
  const form = new FormData();
  const blob = file.content instanceof Blob ? file.content : new Blob([file.content as BlobPart], { type: file.mimeType });
  form.append('file', blob, file.filename);
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) form.append(key, value);
  return form;
}
