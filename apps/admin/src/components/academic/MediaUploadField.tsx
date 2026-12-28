"use client";

import { ApiClientError } from "@ddr/api-client";
import type { AcademicMediaPurpose, AcademicMediaUploadResponse } from "@ddr/contracts";
import { Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { BTN_SECONDARY, INPUT_CLS } from "./AcademicShared";

interface MediaUploadFieldProps {
  label: string;
  purpose: AcademicMediaPurpose;
  value: string;
  accept: string;
  hint?: string;
  onUploaded: (uploaded: AcademicMediaUploadResponse) => void;
  onChangeUrl: (nextUrl: string) => void;
}

export function MediaUploadField({
  label,
  purpose,
  value,
  accept,
  hint,
  onUploaded,
  onChangeUrl,
}: MediaUploadFieldProps) {
  const { getApiClient } = useAdminAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metaText, setMetaText] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const client = getApiClient();
    if (!client) {
      setError("API client unavailable. Please sign in again.");
      return;
    }
    setUploading(true);
    setError(null);
    setMetaText(null);
    try {
      const res = await client.uploadAcademicMedia(file, purpose);
      onUploaded(res.data);
      onChangeUrl(res.data.publicPath);
      setMetaText(
        `Uploaded ${res.data.originalFilename} (${Math.max(1, Math.round(res.data.fileSizeBytes / 1024))} KB, ${res.data.storageMode})`,
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-on-surface">{label}</label>
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => onChangeUrl(e.target.value)}
          placeholder="/api/v1/public/academic/media/... or https://..."
          className={`${INPUT_CLS} min-w-[220px] flex-1`}
        />
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className={BTN_SECONDARY}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          {uploading ? "Uploading..." : "Upload File"}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => {
              onChangeUrl("");
              setMetaText(null);
            }}
            className={BTN_SECONDARY}
            aria-label={`Clear ${label}`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {hint ? <p className="text-[11px] text-on-surface-variant">{hint}</p> : null}
      {metaText ? <p className="text-[11px] font-medium text-success">{metaText}</p> : null}
      {error ? <p className="text-[11px] font-medium text-error">{error}</p> : null}
    </div>
  );
}
