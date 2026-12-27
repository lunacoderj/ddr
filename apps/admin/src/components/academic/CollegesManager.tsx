"use client";

import { ApiClientError } from "@ddr/api-client";
import type { AcademicCollegeRecord } from "@ddr/contracts";
import { Pencil } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DataTable, MobileDataList } from "@/components/DataTable";
import { Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { useAdminAuth } from "@/lib/admin-auth-context";
import {
  AcademicTabs,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLS,
  StatusPill,
  TEXTAREA_CLS,
} from "./AcademicShared";

export function CollegesManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();
  const [rows, setRows] = useState<AcademicCollegeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AcademicCollegeRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [affiliationText, setAffiliationText] = useState("");
  const [overview, setOverview] = useState("");
  const [establishedYear, setEstablishedYear] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminAcademicColleges();
      setRows(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load colleges.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void load();
  }, [load]);

  function openEdit(col: AcademicCollegeRecord) {
    setEditing(col);
    setName(col.name);
    setShortName(col.shortName);
    setAffiliationText(col.affiliationText ?? "");
    setOverview(col.overview ?? "");
    setEstablishedYear(col.establishedYear ? String(col.establishedYear) : "");
    setIsPublished(col.isPublished);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client || !editing) return;
    setSaving(true);
    try {
      await client.adminUpdateCollege(editing.slug, {
        name: name.trim(),
        shortName: shortName.trim(),
        affiliationText: affiliationText.trim() || null,
        overview: overview.trim() || null,
        establishedYear: establishedYear.trim() ? Number(establishedYear) : null,
        isPublished,
      });
      showToast(`Updated ${editing.shortName} metadata.`, "success");
      setEditing(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to update college.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Colleges"
        description="Manage verified metadata and publication status for DDR's three constituent institutions. Duplicate creation and hard deletion are intentionally disabled."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Colleges" },
        ]}
      />
      <AcademicTabs />

      {loading ? (
        <LoadingState label="Loading institutions..." />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Constituent colleges"
            emptyTitle="No colleges found"
            emptyDescription="Run the verified colleges seed to register Paramedical, Nursing, and Physiotherapy."
            columns={[
              { key: "name", header: "Institution", render: (r) => <div><p className="font-semibold">{r.name}</p><p className="font-mono-tabular text-xs text-on-surface-variant">{r.code} · {r.slug}</p></div> },
              { key: "shortName", header: "Short Name", render: (r) => r.shortName },
              { key: "counts", header: "Depts / Courses", render: (r) => <span className="font-mono-tabular">{r.departmentsCount} / {r.coursesCount}</span> },
              { key: "status", header: "Status", render: (r) => <StatusPill active={r.isPublished} /> },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (r) => (
                  <button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>
                ),
              },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            renderCard={(r) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-on-surface">{r.name}</p>
                    <p className="font-mono-tabular text-xs text-on-surface-variant">{r.code} · {r.slug}</p>
                  </div>
                  <StatusPill active={r.isPublished} />
                </div>
                <p className="text-xs text-on-surface-variant">
                  Departments: {r.departmentsCount} · Courses: {r.coursesCount}
                </p>
                <button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} w-full`}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Metadata
                </button>
              </div>
            )}
          />
        </>
      )}

      <Modal
        open={Boolean(editing)}
        title={`Edit ${editing?.shortName ?? "College"}`}
        description="Updates only existing schema fields (address, website, and logo fields are deferred pending schema approval)."
        onClose={() => setEditing(null)}
        footer={
          <>
            <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="college-edit-form" disabled={saving} className={BTN_PRIMARY}>
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </>
        }
      >
        <form id="college-edit-form" onSubmit={handleSave} className="space-y-4">
          <FormField id="col-name" label="Institution Name" required>
            <input id="col-name" className={INPUT_CLS} required value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField id="col-short" label="Short Name" required>
            <input id="col-short" className={INPUT_CLS} required value={shortName} onChange={(e) => setShortName(e.target.value)} />
          </FormField>
          <FormField id="col-year" label="Established Year">
            <input id="col-year" type="number" min={1900} max={2100} className={INPUT_CLS} value={establishedYear} onChange={(e) => setEstablishedYear(e.target.value)} placeholder="Optional" />
          </FormField>
          <FormField id="col-aff" label="Affiliation Text">
            <textarea id="col-aff" className={TEXTAREA_CLS} value={affiliationText} onChange={(e) => setAffiliationText(e.target.value)} placeholder="Only enter verified affiliation information" />
          </FormField>
          <FormField id="col-over" label="Overview">
            <textarea id="col-over" className={TEXTAREA_CLS} value={overview} onChange={(e) => setOverview(e.target.value)} placeholder="Institution overview" />
          </FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-on-surface">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} className="h-4 w-4 accent-primary" />
            Published on public website
          </label>
        </form>
      </Modal>
    </>
  );
}
