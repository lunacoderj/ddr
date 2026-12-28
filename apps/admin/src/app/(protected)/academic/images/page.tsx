"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  CollegeImageCategory,
  CollegeImageRecord,
  CourseImageCategory,
  CourseImageRecord,
  DynamicCollegeRecord,
  DynamicCourseRecord,
} from "@ddr/contracts";
import { ImageIcon, Plus, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  AcademicTabs,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLS,
  TEXTAREA_CLS,
} from "@/components/academic/AcademicShared";
import { MediaUploadField } from "@/components/academic/MediaUploadField";
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";

const COLLEGE_CATS: CollegeImageCategory[] = [
  "building", "campus", "classroom", "laboratory", "library", "facilities", "hospital", "events", "other",
];
const COURSE_CATS: CourseImageCategory[] = [
  "course_overview", "classroom", "practical", "laboratory", "equipment",
  "hospital_training", "clinical_training", "internship", "student_activities", "other",
];

export default function AcademicImagesPage() {
  const { getApiClient } = useAdminAuth();
  const [scope, setScope] = useState<"college" | "course">("college");
  const [colleges, setColleges] = useState<DynamicCollegeRecord[]>([]);
  const [courses, setCourses] = useState<DynamicCourseRecord[]>([]);
  const [collegeImages, setCollegeImages] = useState<CollegeImageRecord[]>([]);
  const [courseImages, setCourseImages] = useState<CourseImageRecord[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [storageKey, setStorageKey] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [imageTitle, setImageTitle] = useState("");
  const [imageDescription, setImageDescription] = useState("");
  const [category, setCategory] = useState("campus");
  const [altText, setAltText] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [displayOrder, setDisplayOrder] = useState("0");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [colsRes, crsRes, ciRes, criRes] = await Promise.all([
        client.listDynamicColleges(false),
        client.listDynamicCourses({ includeArchived: false }),
        client.listCollegeImages(),
        client.listCourseImages(),
      ]);
      setColleges(colsRes.data);
      setCourses(crsRes.data);
      setCollegeImages(ciRes.data);
      setCourseImages(criRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load galleries.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client || !selectedId || !imageUrl.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (scope === "college") {
        await client.createCollegeImage({
          collegeId: selectedId,
          storageKey,
          imageUrl: imageUrl.trim(),
          imageTitle: imageTitle.trim(),
          imageDescription: imageDescription.trim() || null,
          imageCategory: category as CollegeImageCategory,
          altText: altText.trim() || null,
          mimeType,
          fileSizeBytes,
          displayOrder: Number(displayOrder) || 0,
          isFeatured,
        });
      } else {
        await client.createCourseImage({
          courseId: selectedId,
          storageKey,
          imageUrl: imageUrl.trim(),
          imageTitle: imageTitle.trim(),
          imageDescription: imageDescription.trim() || null,
          imageCategory: category as CourseImageCategory,
          altText: altText.trim() || null,
          mimeType,
          fileSizeBytes,
          displayOrder: Number(displayOrder) || 0,
          isFeatured,
        });
      }
      setNotice("Image added to gallery.");
      setImageUrl("");
      setStorageKey(null);
      setImageTitle("");
      setImageDescription("");
      setAltText("");
      setIsFeatured(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save image.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const client = getApiClient();
    if (!client) return;
    try {
      if (scope === "college") await client.deleteCollegeImage(id);
      else await client.deleteCourseImage(id);
      setNotice("Image removed.");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Delete failed.");
    }
  }

  const activeList = scope === "college"
    ? collegeImages.filter((x) => !selectedId || x.collegeId === selectedId)
    : courseImages.filter((x) => !selectedId || x.courseId === selectedId);

  return (
    <>
      <PageHeader
        title="Galleries & Media Manager"
        description="Upload JPEG, PNG, or WebP photographs for colleges and courses. Media attached to unpublished records stays private automatically."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Galleries & Media" },
        ]}
      />
      <AcademicTabs />

      <div className="mb-4 flex gap-2">
        <button
          type="button"
          className={scope === "college" ? BTN_PRIMARY : BTN_SECONDARY}
          onClick={() => {
            setScope("college");
            setSelectedId("");
            setCategory("campus");
          }}
        >
          College Galleries ({collegeImages.length})
        </button>
        <button
          type="button"
          className={scope === "course" ? BTN_PRIMARY : BTN_SECONDARY}
          onClick={() => {
            setScope("course");
            setSelectedId("");
            setCategory("course_overview");
          }}
        >
          Course &amp; Training Photos ({courseImages.length})
        </button>
      </div>

      {notice ? (
        <div className="mb-4 rounded-xl border border-success/40 bg-success-container px-4 py-3 text-xs font-semibold text-on-success-container">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <ErrorState description={error} onRetry={() => void load()} />
        </div>
      ) : null}

      <form onSubmit={(e) => void handleAdd(e)} className="soft-card mb-6 space-y-4 rounded-2xl p-6">
        <h2 className="text-sm font-bold text-on-surface">
          Add {scope === "college" ? "College" : "Course"} Photograph
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1">
            <span className="text-xs font-semibold">{scope === "college" ? "College *" : "Course *"}</span>
            <select required className={INPUT_CLS} value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
              <option value="">Select target</option>
              {scope === "college"
                ? colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)
                : courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Title *</span>
            <input required className={INPUT_CLS} value={imageTitle} onChange={(e) => setImageTitle(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Category</span>
            <select className={INPUT_CLS} value={category} onChange={(e) => setCategory(e.target.value)}>
              {(scope === "college" ? COLLEGE_CATS : COURSE_CATS).map((cat) => (
                <option key={cat} value={cat}>{cat.replace(/_/g, " ")}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Display Order</span>
            <input type="number" min={0} className={INPUT_CLS} value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
          </label>
        </div>

        <MediaUploadField
          label="Image File or URL *"
          purpose={scope === "college" ? "college_gallery" : "course_gallery"}
          value={imageUrl}
          accept="image/jpeg,image/png,image/webp"
          hint="JPEG, PNG, or WebP up to 5 MB."
          onUploaded={(up) => {
            setStorageKey(up.storageKey);
            setMimeType(up.mimeType);
            setFileSizeBytes(up.fileSizeBytes);
          }}
          onChangeUrl={(next) => setImageUrl(next)}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-semibold">Alt Text</span>
            <input className={INPUT_CLS} value={altText} onChange={(e) => setAltText(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 self-end pb-3 text-xs font-semibold">
            <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
            Featured Photograph
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Description</span>
          <textarea className={TEXTAREA_CLS} value={imageDescription} onChange={(e) => setImageDescription(e.target.value)} />
        </label>

        <div className="flex justify-end">
          <button type="submit" className={BTN_PRIMARY} disabled={saving || !selectedId || !imageUrl.trim()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Photograph"}
          </button>
        </div>
      </form>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : activeList.length === 0 ? (
        <EmptyState
          title="No photographs uploaded yet"
          description="Upload real verified photographs above. No placeholder or invented stock images are displayed."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {activeList.map((img) => (
            <article key={img.id} className="soft-card flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-on-surface-variant">
                  <span className="inline-flex items-center gap-1 capitalize">
                    <ImageIcon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    {img.imageCategory.replace(/_/g, " ")}
                  </span>
                  {img.isFeatured ? (
                    <span className="inline-flex items-center gap-1 text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      Featured
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-2 text-sm font-bold text-on-surface">{img.imageTitle}</h3>
                <p className="mt-0.5 text-[11px] text-on-surface-variant">
                  {"collegeName" in img
                    ? img.collegeName
                    : "courseTitle" in img
                      ? img.courseTitle
                      : ""}{" "}
                  · Order {img.displayOrder}
                </p>
                {img.imageDescription ? (
                  <p className="mt-1.5 text-xs text-on-surface-variant">{img.imageDescription}</p>
                ) : null}
                <p className="mt-2 truncate text-[10px] text-on-surface-variant">{img.imageUrl}</p>
              </div>
              <div className="mt-3 flex justify-end">
                <button type="button" className={BTN_DANGER} onClick={() => void handleDelete(img.id)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
