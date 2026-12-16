# Security Specification — Access Logs & Admin RBAC

## 1. Data Invariants
1. **Immutable Access Logs (`/access_logs/{logId}`)**: Any visitor session may create a strictly schema-validated access log entry on page visit (`createdAt == request.time`), but logs can never be updated by anyone, and can only be read (`get`/`list`) or deleted by a verified Administrator (`isAdmin()`).
2. **Identity Non-Spoofing**: An unauthenticated visitor must supply `visitorUid == ""` and `visitorEmail == ""`. An authenticated user may only record their own `request.auth.uid` and verified email (or `""`).
3. **Strict Temporal Integrity**: `createdAt` on `/access_logs/{logId}` must equal `request.time` (Firestore server timestamp); client-supplied backdated/future `createdAt` values are rejected.
4. **PII Isolation**: `/access_logs/{logId}` (IP addresses, User-Agents, emails) and `/users/{userId}` (emails) are never readable by unauthenticated callers or non-admin peers.
5. **No Self-Privilege Escalation**: Non-admin users cannot create, update, or delete `/admins/{userId}`, nor set `role` to `'admin'` in `/users/{userId}`.
6. **Payload & ID Bounds**: All document path IDs match `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars), and every string property enforces strict `.size()` bounds matching `firebase-blueprint.json`.

## 2. Dirty Dozen Adversarial Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated `list` on `/access_logs`**: Anonymous user calls `getDocs(collection(db, 'access_logs'))` -> `PERMISSION_DENIED`.
2. **Non-Admin Authenticated `list` on `/access_logs`**: Signed-in regular user (`user@example.com`) queries `/access_logs` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Signed-in user with `email: 'sanghp9669@gmail.com'` and `email_verified: false` queries `/access_logs` -> `PERMISSION_DENIED`.
4. **Shadow/Ghost Field on `/access_logs`**: Visitor creates `/access_logs/{id}` with extra field `isAdminOverride: true` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
5. **Client-Forged Timestamp on `/access_logs`**: Visitor creates `/access_logs/{id}` with `createdAt: '2020-01-01T00:00:00Z'` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`createdAt == request.time`).
6. **UID Spoofing by Unauthenticated Visitor**: Anonymous caller creates `/access_logs/{id}` with `visitorUid: 'victim-uid'` or `visitorEmail: 'sanghp9669@gmail.com'` -> `PERMISSION_DENIED`.
7. **Log Tampering (`update` on `/access_logs`)**: Even an admin attempts `updateDoc` on an existing `/access_logs/{id}` -> `PERMISSION_DENIED` (`allow update: if false`).
8. **Log Deletion by Non-Admin**: Signed-in non-admin attempts `deleteDoc` on `/access_logs/{id}` -> `PERMISSION_DENIED`.
9. **1MB Payload / Oversized IP Poisoning**: Caller attempts `setDoc` on `/access_logs/{id}` with `ip` of 500 chars or `userAgent` of 5,000 chars -> `PERMISSION_DENIED`.
10. **Path ID Poisoning**: Caller attempts `setDoc` on `/access_logs/bad$id..slash` -> `PERMISSION_DENIED` (`isValidId`).
11. **Self-Admin Escalation**: Signed-in non-admin attempts `setDoc` on `/admins/{ownUid}` -> `PERMISSION_DENIED`.
12. **PII Read Across Users**: Signed-in user A attempts `getDoc` on `/users/userB` -> `PERMISSION_DENIED`.
