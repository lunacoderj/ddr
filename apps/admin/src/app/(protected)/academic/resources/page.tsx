"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  DynamicSubjectRecord,
  SubjectResourceRecord,
  SubjectResourceType,
} from "@ddr/contracts";
import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  AcademicTabs,
  BTN_DANGER,
  BTN_PRIMARY,
  INPUT_CLS,
  StatusPill,
  TEXTAREA_CLS,
} from "@/components/academic/AcademicShared";
import { MediaUploadField } from "@/components/academic/MediaUploadField";
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";

const RES_TYPES: SubjectResourceType[] = [
  "PDF",
  "Document",
  "Image",
  "Video",
  "External Link",
  "Other",
];

export default function SubjectResourcesPage() {
  const { getApiClient } = useAdminAuth();
  const [subjects, setSubjects] = useState<DynamicSubjectRecord[]>([]);
  const [resources, setResources] = useState<SubjectResourceRecord[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [resourceTitle, setResourceTitle] = useState("");
  const [resourceDescription, setResourceDescription] = useState("");
  const [resourceType, setResourceType] = useState<SubjectResourceType>("PDF");
  const [resourceUrl, setResourceUrl] = useState("");
  const [storageKey, setStorageKey] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [isPublished, setIsPublished] = useState(false);
  const [displayOrder, setDisplayOrder] = useState("0");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [sRes, rRes] = await Promise.all([
        client.listDynamicSubjects(),
        client.listSubjectResources(),
      ]);
      setSubjects(sRes.data);
      setResources(rRes.data);
      if (!subjectId && sRes.data[0]) setSubjectId(sRes.data[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load subject resources.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, subjectId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client || !subjectId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await client.createSubjectResource({
        subjectId,
        resourceTitle: resourceTitle.trim(),
        resourceDescription: resourceDescription.trim() || null,
        resourceType,
        storageKey,
        resourceUrl: resourceUrl.trim() || null,
        mimeType,
        fileSizeBytes,
        isPublished,
        displayOrder: Number(displayOrder) || 0,
      });
      setNotice("Subject resource added.");
      setResourceTitle("");
      setResourceDescription("");
      setResourceUrl("");
      setStorageKey(null);
      setMimeType(null);
      setFileSizeBytes(null);
      setIsPublished(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save resource.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const client = getApiClient();
    if (!client) return;
    try {
      await client.deleteSubjectResource(id);
      setNotice("Resource deleted.");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Delete failed.");
    }
  }

  return (
    <>
      <PageHeader
        title="Subject Resources"
        description="Attach PDFs, study documents, images, videos, or external links to subjects. Unpublished resources remain private and hidden from public APIs."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Subject Resources" },
        ]}
      />
      <AcademicTabs />

      {notice ? (
        <div className="mb-4 rounded-xl border border-success/40 bg-success-container px-4 py-3 text-xs font-semibold text-on-success-container">
          {notice}
        </div>
      ) : null}
      {error ? <div className="mb-4"><ErrorState description={error} onRetry={() => void load()} /></div> : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="soft-card mb-6 space-y-4 rounded-2xl p-6">
        <h2 className="text-sm font-bold text-on-surface">Add Subject Resource</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1">
            <span className="text-xs font-semibold">Subject *</span>
            <select required className={INPUT_CLS} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Select subject</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.courseTitle} — {s.code}: {s.title}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Resource Title *</span>
            <input required className={INPUT_CLS} value={resourceTitle} onChange={(e) => setResourceTitle(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Type</span>
            <select className={INPUT_CLS} value={resourceType} onChange={(e) => setResourceType(e.target.value as SubjectResourceType)}>
              {RES_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Display Order</span>
            <input type="number" min={0} className={INPUT_CLS} value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
          </label>
        </div>

        <MediaUploadField
          label="Resource File (PDF/Image) or External URL"
          purpose="subject_resource"
          value={resourceUrl}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          hint="PDF up to 10 MB or image up to 5 MB."
          onUploaded={(up) => {
            setStorageKey(up.storageKey);
            setMimeType(up.mimeType);
            setFileSizeBytes(up.fileSizeBytes);
          }}
          onChangeUrl={(next) => setResourceUrl(next)}
        />

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Description</span>
          <textarea className={TEXTAREA_CLS} value={resourceDescription} onChange={(e) => setResourceDescription(e.target.value)} />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
            Publish publicly (when subject &amp; course are published)
          </label>
          <button type="submit" className={BTN_PRIMARY} disabled={saving || !subjectId}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Add Resource"}
          </button>
        </div>
      </form>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : resources.length === 0 ? (
        <EmptyState title="No subject resources yet" description="Attach verified syllabus PDFs, notes, or external links above." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {resources.map((r) => (
            <article key={r.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-primary">
                      {r.subjectTitle} · {r.resourceType}
                    </p>
                    <h3 className="mt-0.5 text-sm font-bold text-on-surface">{r.resourceTitle}</h3>
                  </div>
                  <StatusPill active={r.isPublished} trueLabel="Published" falseLabel="Private" />
                </div>
                {r.resourceDescription ? (
                  <p className="mt-1.5 text-xs text-on-surface-variant">{r.resourceDescription}</p>
                ) : null}
                {r.resourceUrl ? (
                  <p className="mt-2 truncate text-[11px] text-on-surface-variant">{r.resourceUrl}</p>
                ) : null}
              </div>
              <div className="mt-3 flex justify-end">
                <button type="button" className={BTN_DANGER} onClick={() => void handleDelete(r.id)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
