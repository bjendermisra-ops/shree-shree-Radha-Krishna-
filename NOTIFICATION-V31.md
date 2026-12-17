# Notification V31 operations

- Existing Radha Krishna Chandra FCM service account, project and admin key are unchanged. No new provider or Firebase project.
- Broadcasts are high-priority data messages, 6h validity (24h for Important). FCM acceptance is not proof of delivery. Test in the client before broad sends.
- Acknowledgements use a campaign-scoped random receipt digest, signed campaign token, and received/posted/opened flags. Counts are best effort from V31 clients; a shared campaign token does not authenticate each device. No target count or device delivery percentage is available from topic send.
- Metrics and public global notice feed use a separate private RTDB namespace `notification_delivery_v31` in the existing notification Firebase project. The gateway refuses metrics if the service account cannot read rules or a root/wildcard/namespace rule could grant clients access. Leave all existing rules unchanged. If needed, have the Firebase owner review restrictive rules and service account read/write access. The actual broadcast is still sent when metrics are unavailable.
- Campaign records older than seven days are excluded and up to ten are deleted with each successful tracked send. No background purge is installed. Review data volume before scaling; no promise of zero infrastructure cost.
- Verify with `node scripts/verify-notification-v31.cjs` (mocked OAuth/FCM/database; never sends real messages).
- The regional analytics policy endpoint defaults to limited cookieless measurement for IN. Set `TEMPLE_BASIC_ANALYTICS_COUNTRIES` only to reviewed permitted country codes; unknown geography and DNT/GPC fail closed. Full identifier-based analytics remains opt-in.
