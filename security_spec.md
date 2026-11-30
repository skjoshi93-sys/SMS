# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Authentication & Email Verification**: All reads and writes to `students`, `registers`, `app_users`, `settings`, and `admins` require an authenticated Firebase user with `request.auth.token.email_verified == true`.
2. **Ownership & Access Isolation**: Only the bootstrapped school admin (`skjoshi93@gmail.com`) or the verified document owner (`resource.data.ownerEmail == request.auth.token.email`) or explicitly listed staff (`request.auth.token.email in resource.data.allowedEmails`) can read or update records. No blanket `allow read: if isSignedIn()` exists anywhere.
3. **Immutable Audit & Ownership Fields**: `createdByUid`, `ownerEmail`, and `serverCreatedAt` are immutable after document creation.
4. **Server Timestamp Integrity**: `serverCreatedAt == request.time` on create; `serverUpdatedAt == request.time` on create and update.
5. **Path ID & Payload Boundary Hardening**: Every single-doc operation validates `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Every string enforces explicit `.size()` bounds; every array enforces `.size() <= 10` and element type validation.
6. **Zero Shadow Fields**: Strict `keys().hasAll(...)` + `keys().hasOnly(...)` on create, and `diff(existing()).affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST Return PERMISSION_DENIED)
1. **Unauthenticated Read (`students/sch_1`)**: `auth = null` attempting `get` or `list`.
2. **Unverified Email Spoof (`students/sch_1`)**: `auth = { uid: "x", token: { email: "skjoshi93@gmail.com", email_verified: false } }`.
3. **Cross-Tenant PII Read (`students/sch_1`)**: Verified user `attacker@gmail.com` attempting `get` on doc owned by `skjoshi93@gmail.com`.
4. **Cross-Tenant List Scrape (`students`)**: Verified user `attacker@gmail.com` issuing unfiltered `list` on `/students`.
5. **Shadow Field Injection on Create (`students/sch_99`)**: Valid student payload plus `"isAdmin": true` ghost field.
6. **Shadow Field Injection on Update (`students/sch_1`)**: Valid update adding `"shadowRole": "superadmin"`.
7. **Owner Identity Spoofing on Create (`students/sch_99`)**: `attacker@gmail.com` setting `ownerEmail: "skjoshi93@gmail.com"` or `createdByUid: "other_uid"`.
8. **Immutable Field Tampering on Update (`students/sch_1`)**: Attempting to alter `ownerEmail`, `createdByUid`, or `serverCreatedAt`.
9. **Client Timestamp Spoofing (`students/sch_99`)**: Providing a forged client timestamp instead of `request.time` for `serverCreatedAt` / `serverUpdatedAt`.
10. **ID Poisoning / Path Traversal (`students/bad..id$`)**: Document ID failing `^[a-zA-Z0-9_\-]+$` or >128 bytes.
11. **Value Poisoning / Oversized String (`students/sch_1`)**: Updating `studentName` with a 10,000-character string or non-string boolean.
12. **Self-Assigned Admin Escalation (`admins/attacker_uid`)**: Non-admin user attempting to create `/admins/{uid}` with `{ role: "admin" }`.
