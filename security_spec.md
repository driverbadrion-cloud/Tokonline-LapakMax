# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified collection or path returns `PERMISSION_DENIED`.
2. **Product Integrity**:
   - Public users may `get` and `list` products for the storefront catalog.
   - Only verified admins may `create`, `delete`, or fully `update` products.
   - Public checkout may strictly decrement `stock` (never increase it, never drop below `0`, never touch `price`/`name`/`badge`/`image`/`category`).
3. **Order PII Isolation**:
   - Public customers may `create` a new order only with valid schema, `order_id` matching `^ORD-[0-9]{6}$`, bounded `items` array (`<= 50`), and initial status `'Menunggu Pembayaran'` or `'Sudah Dibayar (Verifikasi)'`.
   - `get`, `list`, `update`, and `delete` on `/orders/{orderId}` are strictly restricted to verified admins (`request.auth.token.email_verified == true` and bootstrapped admin email or `/admins/{uid}` document).
4. **Store Settings & Secrets Split**:
   - `/store_settings/primary` stores only public storefront fields (never `admin_password`). Readable publicly; writable only by verified admins.
   - `/store_secrets/admin` stores only the SHA-256 `admin_password_hash`. Read and write strictly restricted to verified admins.
5. **Immutable Timestamps & Keys**:
   - `createdAt` must equal `request.time` on creation and never change on update.
   - `updatedAt` must equal `request.time` on every write.
   - Document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow field on Product create**: `{ name: "Tas", ..., isAdmin: true }` -> DENIED (`hasOnly`).
2. **ID poisoning on Order create**: doc ID with spaces or > 128 chars -> DENIED (`isValidId`).
3. **Status shortcut on Order create**: `{ ..., status: "Selesai" }` -> DENIED (must be initial status).
4. **Negative stock / price poisoning on Product update**: `{ stock: -5 }` -> DENIED (`stock >= 0`).
5. **Public checkout price tampering**: unauthenticated update touching `['price', 'stock']` -> DENIED (`affectedKeys().hasOnly(['stock', 'updatedAt'])`).
6. **Public checkout stock inflation**: unauthenticated update increasing `stock` from `5` to `99` -> DENIED (`incoming().stock < existing().stock`).
7. **PII scrape via Order `list`**: unauthenticated or non-admin user querying `/orders` -> DENIED (`isAdmin()`).
8. **Email spoofing**: user with `email == 'driverbadrion@gmail.com'` and `email_verified == false` -> DENIED (`email_verified == true`).
9. **Terminal state overwrite**: non-admin attempting to modify any order with `status == 'Selesai'` -> DENIED.
10. **Oversized image / Denial-of-Wallet string**: product `image` > 200,000 chars or `name` > 120 chars -> DENIED.
11. **Timestamp spoofing**: client sending arbitrary past `createdAt` -> DENIED (`== request.time`).
12. **Secret exfiltration**: non-admin reading `/store_secrets/admin` -> DENIED (`isAdmin()`).
