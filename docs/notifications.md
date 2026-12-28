# In-app notifications

Lifecycle events are projected into user-owned rows. Delivery is idempotent by `(user_id, event_key, type)`, and replaying the chain cannot duplicate a notice. RLS is the authorization boundary.

## Browser notifications

Generate VAPID keys with `npx web-push generate-vapid-keys`. Configure
`WEB_PUSH_PUBLIC_KEY` in both the frontend and indexer. Set
`WEB_PUSH_PRIVATE_KEY` and `WEB_PUSH_SUBJECT` (a contact `mailto:` URL) in
the indexer only. Apply the push subscriptions migration before enabling
the settings control. A browser opts in from Settings → Notifications.
Push delivery uses the same per-type preferences as in-app alerts and
places generic text on the lock screen.
