import { useState } from "react";
import { api } from "../../../../lib/api";

export type UploadStatus = "idle" | "uploading" | "success" | "error";

export interface UseModuleUploadReturn {
  uploadFile: (file: File, moduleTitle: string) => Promise<string | null>;
  status: UploadStatus;
  error: string | null;
  reset: () => void;
}

export function useModuleUpload(): UseModuleUploadReturn {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setStatus("idle");
    setError(null);
  };

  const uploadFile = async (
    file: File,
    moduleTitle: string
  ): Promise<string | null> => {
    setStatus("uploading");
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("moduleTitle", moduleTitle);

      // Authenticated server-side upload to Azure Blob Storage (replaces legacy Supabase Storage)
      const response = await api.post<{ url: string }>("/api/modules/upload", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      setStatus("success");
      return response.data.url;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Error desconocido al subir archivo";
      setError(message);
      setStatus("error");
      return null;
    }
  };

  return { uploadFile, status, error, reset };
}
