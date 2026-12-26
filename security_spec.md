# Arise AI Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs strictly to `userId == request.auth.uid`.
2. Writes require an authenticated user with `request.auth.token.email_verified == true`.
3. `userId`, `createdAt`, and `conversationId` (on messages) are immutable after creation.
4. All timestamps (`createdAt`, `updatedAt`) must equal `request.time` on write.
5. Messages under `/users/{userId}/conversations/{conversationId}/messages/{messageId}` require the parent conversation document to exist and belong to `userId`.
6. No arbitrary shadow fields are allowed (`hasAll` + `hasOnly` on create, `diff().affectedKeys().hasOnly(...)` on update).
7. All document IDs match `^[a-zA-Z0-9_\-]+$` and are at most 128 characters.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/alice`.
2. Authenticated user `bob` reading `/users/alice` (PII leak attempt).
3. Creating `/users/alice` with `email_verified: false`.
4. Creating `/users/alice` with `userId: "bob"` (identity spoofing).
5. Creating `/users/alice` with an extra shadow field `isAdmin: true`.
6. Creating `/users/alice/memories/m1` with `content` exceeding 600 chars.
7. Creating `/users/alice/memories/m1` with invalid `category: "system_override"`.
8. Updating `/users/alice/memories/m1` to change `userId` or `createdAt`.
9. Updating `/users/alice/memories/m1` with a forged past `updatedAt` timestamp instead of `request.time`.
10. Creating `/users/alice/conversations/c1/messages/msg1` pointing to a nonexistent parent conversation.
11. Creating `/users/alice/conversations/c1/messages/msg1` with `sources` containing 15 items (> 10).
12. Creating `/users/alice/reminders/bad$id` with invalid characters in document ID.
