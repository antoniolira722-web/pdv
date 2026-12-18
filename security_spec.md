# Security Specification — Ovos do Grande PDV

## 1. Data Invariants
1. **Verified Auth & RBAC**: No unauthenticated or unverified user can read or write any collection. Only the bootstrapped owner (`antoniolira722@gmail.com`) or email-verified staff listed in `/usuarios/{userId}` with matching `email` and valid `cargo` (`admin` | `caixa`) can access store data.
2. **No Plaintext Credentials**: `/usuarios` stores only `{ id, nome, email, cargo, updatedAt }`; passwords are never stored in Firestore.
3. **Immutable Sales & Stock Logs**: Sales (`/vendas`) and cash registers (`/caixas`) cannot be deleted. Stock movements (`/movs`) cannot be updated or deleted, and must reference an existing product in `/produtos`.
4. **Terminal State Locking**: Once a sale has `status == 'cancelada'`, non-admin updates are rejected. Once a cash register is `status == 'fechado'`, only an admin can reopen it.
5. **Tiered Identity Logic**: `caixa` operators can create sales, deduct product `estoque`, register customers, collect `fiado`, and open/sangria/close daily registers, whereas only `admin` users can manage `/usuarios`, create/edit/delete products, cancel sales, record manual stock entries/losses/counts, or delete customers.
6. **Strict Schema & Bounds**: All IDs match `^[a-zA-Z0-9_\-]+$`, all strings enforce max length, all arrays (`itens`, `sangrias`) enforce max length (`<= 100`) and element type checks, and no unknown/shadow fields are accepted.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/produtos/p1)` with `auth == null`.
2. **Unverified Admin Email Spoof**: `list(/usuarios)` with `auth.token.email == 'antoniolira722@gmail.com'` and `email_verified == false`.
3. **Unauthorized Signed-in User**: `list(/clientes)` by a verified Google account not present in `/usuarios`.
4. **Privilege Escalation (Self-Admin)**: `caixa` operator attempts `create(/usuarios/me)` or `update(/usuarios/me, { cargo: 'admin' })`.
5. **Shadow Field Injection**: `admin` attempts `create(/produtos/p9, { ..., isAdminOverride: true })`.
6. **ID Poisoning**: Attempt `create(/produtos/<1500-char-id>, ...)`.
7. **Caixa Price Tampering**: `caixa` attempts `update(/produtos/p1, { preco: 0.01, updatedAt: serverTimestamp() })`.
8. **Orphaned Stock Movement**: `admin` attempts `create(/movs/m1, { prod: 'nonexistent_prod', ... })`.
9. **Spoofed Sale Operator UID**: `staff` attempts `create(/vendas/v1, { ..., operadorUid: 'someone_else' })`.
10. **Terminal State Mutation**: `caixa` attempts `update(/vendas/v_cancelled, { fiadoPago: true })` on a cancelled sale.
11. **Oversized Array / Denial of Wallet**: `staff` attempts `create(/vendas/v2, { ..., itens: [101 items] })`.
12. **Hard Delete Audit Trail**: `admin` attempts `delete(/vendas/v1)` or `delete(/caixas/2026-12-18)` or `delete(/movs/m1)`.
