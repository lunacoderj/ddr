# Project Rules (`ddr-group-of-institutions`)

1. **Repository Boundary:** All application code, tests, memory logs, and git commits operate strictly inside `c:\Users\user\Desktop\Projects\ddr-group-of-institutions`. Never read or modify sibling projects.
2. **Persistent Memory:** Always update `PROJECT_MEMORY/CHANGELOG.md` and relevant memory files after every change.
3. **Free-First Strategy:** Never assume paid subscriptions. Use free tiers, local adapters, or sandbox modes in development, and keep every provider environment-configured for seamless production upgrades.
4. **Data Integrity:** Never invent student records, faculty names, courses, durations, syllabi, fee amounts, placements, or institutional achievements. Use honest empty states until owner-supplied data is added.
5. **Security & Payments:** Never expose secrets in frontend bundles. Never allow `dev_simulator` OTP or `console` email in production. Never implement mock payment success.
6. **Windows PowerShell 5.1:** Do not use `&&` or `||` command chaining; use `;` and check `$LASTEXITCODE`.
7. **Phase Discipline:** Complete one phase at a time, run tests/verification, document results, and obtain owner approval before starting the next phase.
