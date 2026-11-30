# Rwanda in Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Role & Bootstrap Admin**: New Google users default to `role: "reader"` with `is_active: true`. Only verified bootstrap accounts (`wowhapjs@gmail.com`, `wowhapjs2@gmail.com`) or users explicitly upgraded by an Admin can hold `role: "admin"` or `role: "reporter"`.
2. **PII Isolation**: User `email` in `/users/{userId}` is readable only by the owning user or an active Admin. Public articles expose only `author_name_snapshot` and never raw emails.
3. **Reporter Ownership & State Locking**: Reporters can create articles only with `author_id == request.auth.uid`, `status == "draft"`, `priority == "normal"`, `content_version == 1`, `row_version == 1`. Reporters can edit/submit only their own articles while `status` is `draft` or `revision_required`.
4. **Admin Editorial Separation**: Admins can review, change `priority` (`normal` / `important` / `headline` on `pending_review` or `published`), request revision (with mandatory `revision_note` and reset to `normal`), approve & publish (requiring `last_reviewed_version == content_version` and `published_at == request.time`), or unpublish (`published` -> `draft`, `priority` -> `normal`, `published_at` -> `null`). Admins can NEVER modify `headline`, `subtitle`, `body`, `category_id`, or `author_id`.
5. **Public Published-Only Gate**: Unauthenticated readers can read ONLY `articles` with `status == "published"` and `media_assets` with `is_published == true`.
6. **Concurrency & Temporal Integrity**: All article updates require `row_version == resource.data.row_version + 1` and `updated_at == request.time`.
7. **Fixed Five Categories**: Categories are strictly constrained to `common`, `sports`, `life`, `culture`, `people`; Admins may update `sort_order` (1-5) only.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Role Escalation on Registration**: Reader tries creating `/users/{uid}` with `role: "admin"` -> **DENIED**.
2. **Self-Role Upgrade on Update**: Reporter tries updating `/users/{uid}` `role` from `"reporter"` to `"admin"` -> **DENIED**.
3. **Fabricated Article Priority on Create (T01)**: Reporter tries creating `/articles/{id}` with `priority: "headline"` or `status: "published"` -> **DENIED**.
4. **Cross-Author Draft Tampering (T02)**: Reporter B tries reading or updating Reporter A's `draft` article -> **DENIED**.
5. **Editing Locked Pending Article (T04)**: Reporter tries updating `body` while `status == "pending_review"` -> **DENIED**.
6. **Admin Direct Content Tampering**: Admin tries modifying `body` or `headline` during approval -> **DENIED**.
7. **Unreviewed Approval Bypass**: Admin tries setting `status: "published"` without matching `last_reviewed_version == content_version` -> **DENIED**.
8. **Revision Request Without Reason**: Admin tries setting `status: "revision_required"` with empty `revision_note` -> **DENIED**.
9. **Unauthenticated Draft Scraping**: Anonymous user queries `/articles` without `status == "published"` -> **DENIED**.
10. **Ghost Field / Shadow Update**: Authenticated user sends extra field `isVerified: true` on `/articles/{id}` -> **DENIED**.
11. **Stale Row Version Write (X07)**: Reporter/Admin sends update with `row_version` not equal to `existing.row_version + 1` -> **DENIED**.
12. **Client Timestamp Forgery & ID Poisoning**: Attacker sends `created_at` != `request.time` or 500-char document ID -> **DENIED**.
