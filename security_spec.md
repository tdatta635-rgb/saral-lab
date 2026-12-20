# Saral Lab — Security Specification (Phase 0)

## 1. Data Invariants
1. **Verified Identity**: No client may read or write any collection unless `request.auth != null && request.auth.token.email_verified == true`.
2. **Role Separation (RBAC)**:
   - **Bootstrapped Admin**: `tdatta635@gmail.com` (verified email) is always recognized as Admin.
   - **Staff Admin**: `/staff/{uid}` has `role == 'admin'` and `active == true`.
   - **Staff Technician**: `/staff/{uid}` has `role == 'technician'` and `active == true`.
   - **Pending / Unassigned**: Authenticated users without an active `admin` or `technician` role (and no matching admin pre-invite) cannot read `orders`, `tests`, `outsourceLabs`, `settings`, or other staff profiles.
3. **Self-Signup Privilege Escalation Prevention**: A user creating their own `/staff/{uid}` doc can ONLY set `role == 'pending'` and `active == false` unless their verified email is the bootstrapped admin OR matches an existing `/staffInvites/{emailKey}` doc written by an Admin whose `role` matches identically.
4. **Immutable Ownership & Timestamps**: `createdAt` must equal `request.time` on create and remain unchanged on update. `updatedAt` must equal `request.time` on update. `createdBy` / `uid` must match `request.auth.uid` on create and stay immutable.
5. **Financial & Discount Policy**: On `orders`, `subtotal >= 0`, `discountAmount >= 0`, `discountAmount <= subtotal`, `totalAmount == subtotal - discountAmount`, `paidAmount >= 0`, `paidAmount <= totalAmount`, `balanceDue == totalAmount - paidAmount`.
6. **Strict Schema & Bounds**: Every string field enforces `.size()` limits; every list (`parameters`, `tests`) enforces `.size()` limits (`<= 25` / `<= 30`); every document ID enforces `^[a-zA-Z0-9_\-]+$`; `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly` on update.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Admin Spoof**: `auth.token = { email: 'tdatta635@gmail.com', email_verified: false }` trying to read `/orders` → **DENIED**
2. **Self-Assigned Admin Escalation**: Pending user creates `/staff/{uid}` with `{ role: 'admin', active: true }` (no invite) → **DENIED**
3. **Shadow Role Upgrade**: Technician updates own `/staff/{uid}` with `{ role: 'admin' }` → **DENIED**
4. **Pending User PII Scraping**: Pending user calls `list` on `/orders` → **DENIED**
5. **Shadow Ghost Field Injection**: Admin creates `/tests/cbc` with extra ghost field `isVerified: true` → **DENIED**
6. **ID Poisoning**: Technician creates `/orders/` with 200-char ID or invalid chars `bad/id$!` → **DENIED**
7. **Technician Rate Tampering**: Technician attempts `update` on `/tests/cbc` changing `rate` from `350` to `10` → **DENIED**
8. **Technician Settings Tampering**: Technician attempts `update` on `/settings/lab` raising `maxTechnicianDiscountPct` to `100` → **DENIED**
9. **Technician Order Deletion**: Technician attempts `delete` on `/orders/ord_1` → **DENIED**
10. **Tampered Bill Math**: Technician creates `/orders/ord_2` with `subtotal: 500, discountAmount: 0, totalAmount: 100` → **DENIED**
11. **Client Timestamp Forgery**: Admin creates `/outsourceLabs/lab_1` with hardcoded past `createdAt` (`!= request.time`) → **DENIED**
12. **Unbounded Array / Value Poisoning**: Admin updates `/orders/ord_1` with `tests` size `50` or `patientName` as integer `12345` → **DENIED**

## 3. Red Team Audit Summary
- **Identity Spoofing**: Closed via `request.auth.uid == data.uid` (staff) and `request.auth.uid == data.createdBy` (orders, invites) and `email_verified == true`.
- **Shadow Updates**: Closed via `hasAll` + `hasOnly` on `create` and `affectedKeys().hasOnly(...)` on every `update` branch.
- **Query Trust**: Closed — `allow list` explicitly evaluates `isActiveStaff()` or `isAdmin()`, never blanket `isSignedIn()`.
- **PII Isolation**: Closed — patient `orders` restricted strictly to `isActiveStaff()`; `staff` profiles restricted to owner or `isAdmin()`.
- **Value Poisoning**: Closed — every `allow update` begins with `isValid[Entity](incoming())`.
