"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicDependencySummary,
  AcademicEntityStatus,
  DynamicCollegeRecord,
} from "@ddr/contracts";
import { Archive, Building2, Edit3, RotateCcw, Save, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  AcademicTabs,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLS,
  StatusPill,
  TEXTAREA_CLS,
} from "@/components/academic/AcademicShared";
import { DependencyDeleteModal } from "@/components/academic/DependencyDeleteModal";
import { MediaUploadField } from "@/components/academic/MediaUploadField";
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";

interface CollegeFormState {
  code: string;
  name: string;
  shortName: string;
  shortDescription: string;
  overview: string;
  collegeType: string;
  affiliationText: string;
  establishedYear: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  contactNumber: string;
  email: string;
  website: string;
  principalName: string;
  logoUrl: string;
  coverImageUrl: string;
  status: AcademicEntityStatus;
  displayOrder: string;
  associatedHospitalName: string;
  associatedHospitalDescription: string;
}

function toForm(c: DynamicCollegeRecord): CollegeFormState {
  return {
    code: c.code,
    name: c.name,
    shortName: c.shortName,
    shortDescription: c.shortDescription ?? "",
    overview: c.overview ?? "",
    collegeType: c.collegeType ?? "",
    affiliationText: c.affiliationText ?? "",
    establishedYear: c.establishedYear ? String(c.establishedYear) : "",
    address: c.address ?? "",
    city: c.city ?? "",
    district: c.district ?? "",
    state: c.state ?? "",
    pincode: c.pincode ?? "",
    contactNumber: c.contactNumber ?? "",
    email: c.email ?? "",
    website: c.website ?? "",
    principalName: c.principalName ?? "",
    logoUrl: c.logoUrl ?? "",
    coverImageUrl: c.coverImageUrl ?? "",
    status: c.status,
    displayOrder: String(c.displayOrder),
    associatedHospitalName: c.associatedHospitalName ?? "",
    associatedHospitalDescription: c.associatedHospitalDescription ?? "",
  };
}

const emptyToNull = (s: string) => {
  const t = s.trim();
  return t.length > 0 ? t : null;
};

export default function DynamicCollegesPage() {
  const { getApiClient } = useAdminAuth();
  const [items, setItems] = useState<DynamicCollegeRecord[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DynamicCollegeRecord | null>(null);
  const [form, setForm] = useState<CollegeFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{
    college: DynamicCollegeRecord;
    deps: AcademicDependencySummary;
  } | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const res = await client.listDynamicColleges(includeArchived);
      setItems(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load colleges.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, includeArchived]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !form) return;
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await client.updateDynamicCollege(editing.id, {
        code: form.code.trim(),
        name: form.name.trim(),
        shortName: form.shortName.trim(),
        shortDescription: emptyToNull(form.shortDescription),
        overview: emptyToNull(form.overview),
        collegeType: emptyToNull(form.collegeType),
        affiliationText: emptyToNull(form.affiliationText),
        establishedYear: form.establishedYear.trim() ? Number(form.establishedYear) : null,
        address: emptyToNull(form.address),
        city: emptyToNull(form.city),
        district: emptyToNull(form.district),
        state: emptyToNull(form.state),
        pincode: emptyToNull(form.pincode),
        contactNumber: emptyToNull(form.contactNumber),
        email: emptyToNull(form.email),
        website: emptyToNull(form.website),
        principalName: emptyToNull(form.principalName),
        logoUrl: emptyToNull(form.logoUrl),
        coverImageUrl: emptyToNull(form.coverImageUrl),
        status: form.status,
        displayOrder: Number(form.displayOrder) || 0,
        associatedHospitalName: emptyToNull(form.associatedHospitalName),
        associatedHospitalDescription: emptyToNull(form.associatedHospitalDescription),
      });
      setNotice(`Saved ${form.name}.`);
      setEditing(null);
      setForm(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to update college.");
    } finally {
      setSaving(false);
    }
  }

  async function openArchiveDialog(college: DynamicCollegeRecord) {
    const client = getApiClient();
    if (!client) return;
    try {
      const res = await client.getDynamicCollegeDependencies(college.id);
      setArchiveTarget({ college, deps: res.data });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to inspect dependencies.");
    }
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      await client.archiveDynamicCollege(archiveTarget.college.id);
      setNotice(`Archived ${archiveTarget.college.name}.`);
      setArchiveTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to archive college.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRestore(college: DynamicCollegeRecord) {
    const client = getApiClient();
    if (!client) return;
    try {
      await client.restoreDynamicCollege(college.id);
      setNotice(`Restored ${college.name} as draft.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to restore college.");
    }
  }

  return (
    <>
      <PageHeader
        title="Colleges Management"
        description="Edit full college profiles, contacts, branding images, publish status, display order, and optional associated hospital metadata from the centralized database."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Colleges" },
        ]}
        actions={
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            Show Archived
          </label>
        }
      />
      <AcademicTabs />

      {notice ? (
        <div className="mb-4 rounded-xl border border-success/40 bg-success-container px-4 py-3 text-xs font-semibold text-on-success-container">
          {notice}
        </div>
      ) : null}
      {error && !editing ? (
        <div className="mb-4">
          <ErrorState description={error} onRetry={() => void load()} />
        </div>
      ) : null}

      {editing && form ? (
        <form onSubmit={(e) => void handleSave(e)} className="soft-card mb-6 space-y-5 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-on-surface">Edit College: {editing.name}</h2>
              <p className="text-xs text-on-surface-variant">
                Slug <code>{editing.slug}</code> is locked to preserve RBAC &amp; database relations.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(null);
              }}
              className={BTN_SECONDARY}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </button>
          </div>

          {error ? (
            <p className="rounded-xl bg-error-container px-3.5 py-2.5 text-xs font-medium text-on-error-container">
              {error}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1">
              <span className="text-xs font-semibold">College Name *</span>
              <input className={INPUT_CLS} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Short Name *</span>
              <input className={INPUT_CLS} required value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">College Code *</span>
              <input className={INPUT_CLS} required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">College Type</span>
              <input className={INPUT_CLS} value={form.collegeType} onChange={(e) => setForm({ ...form, collegeType: e.target.value })} placeholder="e.g. Nursing, Paramedical" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Established Year</span>
              <input className={INPUT_CLS} type="number" min={1900} max={2100} value={form.establishedYear} onChange={(e) => setForm({ ...form, establishedYear: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Principal Name</span>
              <input className={INPUT_CLS} value={form.principalName} onChange={(e) => setForm({ ...form, principalName: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Status</span>
              <select className={INPUT_CLS} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AcademicEntityStatus })}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Display Order</span>
              <input className={INPUT_CLS} type="number" min={0} value={form.displayOrder} onChange={(e) => setForm({ ...form, displayOrder: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Contact Number</span>
              <input className={INPUT_CLS} value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Email</span>
              <input className={INPUT_CLS} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Website URL</span>
              <input className={INPUT_CLS} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://..." />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">City</span>
              <input className={INPUT_CLS} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">District</span>
              <input className={INPUT_CLS} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">State</span>
              <input className={INPUT_CLS} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Pincode</span>
              <input className={INPUT_CLS} value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold">Address</span>
            <textarea className={TEXTAREA_CLS} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Short Description</span>
            <textarea className={TEXTAREA_CLS} value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Full Overview</span>
            <textarea className={TEXTAREA_CLS} value={form.overview} onChange={(e) => setForm({ ...form, overview: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">Affiliation / Approval Text (only verified info)</span>
            <textarea className={TEXTAREA_CLS} value={form.affiliationText} onChange={(e) => setForm({ ...form, affiliationText: e.target.value })} />
          </label>

          <div className="grid gap-4 lg:grid-cols-2">
            <MediaUploadField
              label="Logo Image"
              purpose="college_logo"
              value={form.logoUrl}
              accept="image/jpeg,image/png,image/webp"
              hint="JPEG, PNG, or WebP up to 5 MB."
              onUploaded={() => {}}
              onChangeUrl={(next) => setForm({ ...form, logoUrl: next })}
            />
            <MediaUploadField
              label="Cover Image"
              purpose="college_cover"
              value={form.coverImageUrl}
              accept="image/jpeg,image/png,image/webp"
              hint="JPEG, PNG, or WebP up to 5 MB."
              onUploaded={() => {}}
              onChangeUrl={(next) => setForm({ ...form, coverImageUrl: next })}
            />
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 space-y-3">
            <p className="text-xs font-bold text-on-surface">
              Optional Associated Hospital / Clinical Attachment
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs font-semibold">Hospital Name</span>
                <input
                  className={INPUT_CLS}
                  value={form.associatedHospitalName}
                  onChange={(e) => setForm({ ...form, associatedHospitalName: e.target.value })}
                  placeholder="e.g. DDR Hospital"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold">Hospital Description</span>
                <textarea
                  className={TEXTAREA_CLS}
                  value={form.associatedHospitalDescription}
                  onChange={(e) => setForm({ ...form, associatedHospitalDescription: e.target.value })}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={BTN_SECONDARY}
              onClick={() => {
                setEditing(null);
                setForm(null);
              }}
            >
              Cancel
            </button>
            <button type="submit" className={BTN_PRIMARY} disabled={saving}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Saving..." : "Save College"}
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <SkeletonGrid count={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No colleges found"
          description="No matching college records exist in the database."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {items.map((col) => (
            <article key={col.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="flex items-center gap-1.5">
                    <StatusPill
                      active={col.status === "published" && !col.deletedAtIso}
                      trueLabel="Published"
                      falseLabel={col.deletedAtIso ? "Archived" : col.status}
                    />
                  </div>
                </div>
                <h2 className="mt-3 text-base font-bold text-on-surface">{col.name}</h2>
                <p className="text-xs text-on-surface-variant">
                  Code: {col.code} · Slug: <code>{col.slug}</code> · Order: {col.displayOrder}
                </p>
                {col.associatedHospitalName ? (
                  <p className="mt-2 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-[11px] font-medium text-on-surface">
                    Associated Hospital: {col.associatedHospitalName}
                  </p>
                ) : null}
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-surface-container-low p-2">
                    <p className="font-bold text-on-surface">{col.coursesCount}</p>
                    <p className="text-[11px] text-on-surface-variant">Courses</p>
                  </div>
                  <div className="rounded-xl bg-surface-container-low p-2">
                    <p className="font-bold text-on-surface">{col.imagesCount}</p>
                    <p className="text-[11px] text-on-surface-variant">Images</p>
                  </div>
                  <div className="rounded-xl bg-surface-container-low p-2">
                    <p className="font-bold text-on-surface">{col.departmentsCount}</p>
                    <p className="text-[11px] text-on-surface-variant">Depts</p>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={BTN_SECONDARY}
                  onClick={() => {
                    setEditing(col);
                    setForm(toForm(col));
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Profile
                </button>
                {col.deletedAtIso ? (
                  <button type="button" className={BTN_SECONDARY} onClick={() => void handleRestore(col)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Restore
                  </button>
                ) : (
                  <button type="button" className={BTN_SECONDARY} onClick={() => void openArchiveDialog(col)}>
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {archiveTarget ? (
        <DependencyDeleteModal
          title={`Archive ${archiveTarget.college.name}?`}
          entityLabel="Colleges preserve relational integrity with auth, fees, and attendance; archiving hides them from public view without deleting linked records."
          dependencies={archiveTarget.deps}
          loading={saving}
          canArchive
          onConfirmArchive={() => void confirmArchive()}
          onClose={() => setArchiveTarget(null)}
        />
      ) : null}
    </>
  );
}
