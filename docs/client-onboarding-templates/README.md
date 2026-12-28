# DDR Group of Institutions — Client Onboarding Data Templates

These **9 Excel (`.xlsx`) templates** are designed for collecting verified institutional data across the three constituent colleges:

- **Paramedical** (`paramedical`)
- **Nursing** (`nursing`)
- **Physiotherapy** (`physiotherapy`)

Every workbook contains **3 tabs**:
1. **`Data Entry` (Tab 1 — blank & ready to fill):** Exact headers, frozen header row, dropdown validations, and text formatting on mobile/date/code columns. Kept as Tab 1 so Templates `06` and `07` upload directly into the DDR Super Admin Bulk Import Wizard with **zero manual sheet moving**.
2. **`Field Guide` (Tab 2):** Column descriptions, `REQUIRED` / `Optional` flags, validation rules, and allowed values.
3. **`Synthetic Examples` (Tab 3):** Watermarked **synthetic-only** reference rows showing formatting. Never copy or import these rows.

---

## Mandatory Security Rules
- **NO plaintext passwords** — never add a `password`, `PIN`, `OTP`, `secret`, or `token` column. The import parser rejects such columns automatically (`SECURITY BLOCK`).
- **NO fake emails for Accountants** — Accountant accounts intentionally use immutable `username + password + enrolled workstation` with `email = NULL`.
- **NO real personal data in email threads or public drives** — transfer completed workbooks securely to the authorized Super Admin only.
- **Keep `.xlsx` or `.csv` format** (max 5 MB, 2,000 rows per upload). Legacy binary `.xls` files are rejected.

---

## Onboarding Order (Complete Strictly in Sequence)

| Order | Workbook | Where to Enter in Super Admin | Import Mode |
|---:|---|---|---|
| 1 | `01_ddr_colleges.xlsx` | Academic Management → Colleges | Guided UI Entry |
| 2 | `02_ddr_departments.xlsx` | Academic Management → Departments | Guided UI Entry |
| 3 | `03_ddr_courses_and_programs.xlsx` | Academic Management → Programs & Courses | Guided UI Entry |
| 4 | `04_ddr_academic_years_classes_sections.xlsx` | Academic Management → Academic Years, Classes, Sections | Guided UI Entry |
| 5 | `05_ddr_subjects.xlsx` | Academic Management → Subjects | Guided UI Entry |
| 6 | `06_ddr_students_import.xlsx` | **Bulk Import → Students** *(select matching college scope!)* | **Direct `.xlsx` Bulk Import (16/16 auto-mapped)** |
| 7 | `07_ddr_faculty_import.xlsx` | **Bulk Import → Faculty** *(select matching college scope!)* | **Direct `.xlsx` Bulk Import (9/9 auto-mapped)** |
| 8 | `08_ddr_faculty_subject_assignments.xlsx` | Faculty Management → Assignments *(Course / Class Teacher)* | Guided UI Entry |
| 9 | `09_ddr_accountants.xlsx` | Administration → Account Provisioning + Accountants → Workstations | Guided UI Entry (1 per college) |

---

## Account Activation After Onboarding
- **Students & Faculty** are imported safely with `initialStatus = pending` (no live passwords). Super Admin issues a **one-time activation credential** inside Administration → Account Provisioning; users then self-verify their email via Email OTP and choose their own password.
- **Principal** (exactly **1 active** across all 3 colleges) is provisioned directly by Super Admin with verified email.
- **Accountants** (exactly **1 active** per college) are provisioned by Super Admin with username + temporary password (must change on first login) + enrolled institutional workstation (ECDSA P-256 or server token).
