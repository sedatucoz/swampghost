# Swamp Ghost Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Zero-PII Architecture**: No email, phone number, or address is stored in any Firestore collection. Player profiles (`/players/{playerId}`) are strictly owner-readable (`request.auth.uid == playerId`) and never listable.
2. **Verified Authenticated Writes Only**: Every write across `/players`, `/usernames`, and `/scores_*` requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Unique Username Integrity**: A player profile cannot be created or renamed without an atomic batch reserving `/usernames/{usernameLower}` (`existsAfter` check) belonging to `request.auth.uid`. Existing reservations cannot be overwritten (`update: if false`) and can only be deleted by their owner.
4. **Difficulty Isolation & Exact Multipliers**: Each of the 5 leaderboard collections (`/scores_very_easy`, `/scores_easy`, `/scores_normal`, `/scores_hard`, `/scores_master`) strictly validates that `difficulty` and `multiplier` match that collection (`1.0`, `1.25`, `1.5`, `2.0`, `3.0`).
5. **Anti-Duplicate Session Submission**: Score documents are keyed by unique `sessionId` (`docId == incoming().sessionId`). Creating a duplicate document ID fails automatically in Firestore. Once created, `score`, `levelReached`, `maxCombo`, `caughtCount`, `durationSec`, `difficulty`, `multiplier`, `sessionId`, `uid`, `serverReceipt`, and `createdAt` are 100% immutable.
6. **Username History Preservation**: Score documents allow ONLY a single action on `update`: the owner (`existing().uid == request.auth.uid`) synchronizing `username` + `updatedAt` (`affectedKeys().hasOnly(['username', 'updatedAt'])`). Score deletion is strictly forbidden (`delete: if false`).
7. **Realistic Score & Temporal Bounds**: All timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`. Scores must be non-negative integers within realistic gameplay bounds (`0 <= score <= 5000000`, `durationSec >= 1`, `score <= caughtCount * 4500 + levelReached * 1500`).
8. **Secure List Queries**: Leaderboard `allow list` rules explicitly enforce `resource.data.score >= 0` (for public Top 100 & rank count queries) or `isSignedIn() && resource.data.uid == request.auth.uid` (for owner username sync), with zero `get()`/`exists()` calls inside `list`.
9. **Independent XP, Coin, Extra Lives & Special Ghost Integrity**:
   - New `/players/{playerId}` profiles must initialize `totalXp`, `totalCoins`, `extraLives`, `totalLivesCollected`, `caughtGiant..caughtWealthy` to `0` and `walletMigrated` to `false`.
   - Action B (run commit) enforces `totalGames == existing().totalGames + 1`, monotonically non-decreasing totals/bests, tight per-run caps (`xpDelta <= 6000`, `coinDelta <= 1000`, `lifeDelta <= 10`, each special ghost delta `<= 250`), AND strict Coin consistency (`wealthyDelta * 5 <= coinDelta <= wealthyDelta * 10 + xpDelta`).
   - Action C (one-time guest wallet migration) enforces terminal lock `walletMigrated: false/absent -> true` (cannot run twice per account), tight migration caps (`xpDelta <= 10000`, `coinDelta <= 2500`, `lifeDelta <= 25`, each special ghost delta `<= 300`), and strict Coin consistency (`wealthyDelta * 5 <= coinDelta <= wealthyDelta * 10 + xpDelta`).
   - Action D (spend permanent extra life on Game Over revive) allows ONLY decrementing `extraLives` by exactly `1` (`existing().extraLives >= 1 && incoming().extraLives == existing().extraLives - 1`) with `affectedKeys().hasOnly(['extraLives', 'updatedAt'])`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Fail with PERMISSION_DENIED)

1. **Identity Spoofing on Player Profile**: Authenticated user `uidA` tries to create `/players/uidB` with `uid: "uidB"`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create `/players/uidA` or submit a score.
3. **Shadow Field Injection**: Owner updates `/players/uidA` or creates `/scores_easy/sess_001` with an extra shadow field `isAdmin: true`.
4. **Orphaned Profile Without Username Lock**: User creates `/players/uidA` with `usernameLower: "hero"` without creating `/usernames/hero` in the same batch (`existsAfter` fails).
5. **Username Hijacking**: User `uidB` tries to update or delete `/usernames/hero` owned by `uidA`.
6. **Cross-Difficulty Poisoning**: User tries to write `difficulty: "very_easy", multiplier: 1.0` into `/scores_master/sess_002`.
7. **Multiplier Tampering**: User tries to write `difficulty: "easy", multiplier: 3.0` into `/scores_easy/sess_003`.
8. **Post-Submit Score Tampering**: Owner tries to update `/scores_easy/sess_001` changing `score` from `250` to `999999`.
9. **Client Timestamp Forgery**: User submits `createdAt: Timestamp(2020-01-01)` instead of server `request.time`.
10. **Coin Inflation Without Wealthy Catch**: Owner updates `/players/uidA` increasing `totalCoins` by `+500` while `caughtWealthy` delta is `0`.
11. **Duplicate Guest Wallet Migration**: Owner attempts Action C (`walletMigrated: true`, `totalCoins: +100`) a second time after `walletMigrated` is already `true`.
12. **Profile Scraping (`list`)**: User tries to run a `list` query on `/players` or `/usernames`.
