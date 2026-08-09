import * as React from 'react';

import { toast } from 'sonner';
import { z } from 'zod';

// Editor media (images/video/audio/PDF) is streamed to the app's own GCS
// bucket via the backend `POST /blog/media` endpoint, not a third-party host.
const UPLOAD_URL = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/blog/media`;

export interface UploadedFile {
  key: string;
  name: string;
  size: number;
  type: string;
  url: string;
}

interface UseUploadFileProps {
  onUploadComplete?: (file: UploadedFile) => void;
  onUploadError?: (error: unknown) => void;
}

export function useUploadFile({
  onUploadComplete,
  onUploadError,
}: UseUploadFileProps = {}) {
  const [uploadedFile, setUploadedFile] = React.useState<UploadedFile>();
  const [uploadingFile, setUploadingFile] = React.useState<File>();
  const [progress, setProgress] = React.useState<number>(0);
  const [isUploading, setIsUploading] = React.useState(false);

  async function uploadToBucket(file: File) {
    setIsUploading(true);
    setUploadingFile(file);

    try {
      const uploaded = await uploadFile(file, (pct) => {
        setProgress(Math.min(pct, 100));
      });

      setUploadedFile(uploaded);
      onUploadComplete?.(uploaded);

      return uploaded;
    } catch (error) {
      const errorMessage = getErrorMessage(error);

      const message =
        errorMessage.length > 0
          ? errorMessage
          : 'Something went wrong, please try again later.';

      toast.error(message);

      onUploadError?.(error);

      return undefined;
    } finally {
      setProgress(0);
      setIsUploading(false);
      setUploadingFile(undefined);
    }
  }

  return {
    isUploading,
    progress,
    uploadedFile,
    uploadFile: uploadToBucket,
    uploadingFile,
  };
}

// XHR (not fetch) so we can report real upload progress to the editor's
// placeholder UI. The httpOnly access_token cookie is sent via withCredentials.
function uploadFile(
  file: File,
  onProgress: (percent: number) => void,
): Promise<UploadedFile> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', UPLOAD_URL);
    xhr.withCredentials = true;

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress((event.loaded / event.total) * 100);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as UploadedFile);
        } catch {
          reject(new Error('Unexpected response from the upload server.'));
        }
        return;
      }

      let message = `Upload failed (${xhr.status}).`;
      try {
        const body = JSON.parse(xhr.responseText) as { message?: string };
        if (body?.message) message = body.message;
      } catch {
        // keep the default message
      }
      reject(new Error(message));
    });

    xhr.addEventListener('error', () =>
      reject(new Error('Network error during upload.')),
    );
    xhr.addEventListener('abort', () =>
      reject(new Error('Upload was aborted.')),
    );

    xhr.send(formData);
  });
}

export function getErrorMessage(err: unknown) {
  const unknownError = 'Something went wrong, please try again later.';

  if (err instanceof z.ZodError) {
    const errors = err.issues.map((issue) => issue.message);

    return errors.join('\n');
  }
  if (err instanceof Error) {
    return err.message;
  }
  return unknownError;
}

export function showErrorToast(err: unknown) {
  const errorMessage = getErrorMessage(err);

  return toast.error(errorMessage);
}
