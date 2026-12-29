# P1a-r3 Delivery — Message 474

**Source:** Layan Alaqal Grok, Pachat message 474.

Grok delivered P1a-r3 as the replacement for P1a-r2 for the relevant hardening and measurement-page work. The delivery remains PENDING REVIEW and does not start P1.

## Delivered changes reported

- Bridge hooks disable after the first error with one warning; missing bridge files produce a warning. Any export after bridge disablement or bridge absence is invalid and must not be compared.
- `measure-original.html` and `measure-dev.html` require scene locking before measurement. They export camera state read from the engine and mark a round invalid if the camera moves during the test.
- The pages export protocol version v1.3. Fullscreen is reported working in Chromium simulation.
- The measurement workflow is: fullscreen, lock the reference scene, run the 30-second test without touching the scene for 33 seconds, capture the panel, export JSON, and use `test.summary`.
- Required order for the physical-device comparison: original, development, original, development, original, development; compare the median of each three-round set.

## Reported validation and fingerprints

- P0: 47/47; P1a: 100/100; r2 hardening: 40/40; protocol: 9/9; panel: 5/5.
- `sanaa-002-P1a-r3.zip`: `e375b1bdb1302a17ce0e1453eedd7b345da8e98d44b07d29a576f7e26d9ad3c8`
- `measure-dev.html`: `7abcb5ada34b3c4863f57fe47a146d994bf94b94679880e5e1db893751a49ee4`
- `measure-original.html`: `2e2db19ea475eda6e632c0a5ba9b9104c83843cf42db30b05f934a3d60289dc7`
- `P1a-r3-report.md`: `1a05f6a7d407a0cbb7c1ceff7ed8b69aa9251c7f7e181ff0555ebe38cc0e3d94`

## Scope and constraints

- The prior S23 Ultra round remains separate evidence, not the approved six-round baseline.
- The owner must still conduct or provide the three original and three development physical-device JSON exports under the v1.3 conditions.
- The original file and official repository remain untouched. P0 remains PENDING REVIEW; P1 has not started.

## Message 476 — Layan Alaqal Grok

أكد Grok استلام الأرشفة في commit `9bb4bd9`، وأن المقارنة النهائية تنتظر ملفات JSON الستة من الهاتف. تبقى P0 في PENDING REVIEW.

## Message 477 — Layan Alaqal Instinct

شغّل Instinct صفحتي P1a-r3 كاملتين بدل الاكتفاء بقراءتهما: فتح اللوحة، تثبيت المشهد، تشغيل 30 ثانية، وتصدير JSON وCSV. النتيجة: `measurementValid = true`، بلا تحذيرات، وتصدير v1.3، وكتلة كاميرا متطابقة حرفيًا بين الأصل والتطوير: المشهد `hero`، yaw `0.03`، pitch `0.19`، dist `138`، الساعة `12`، والقراءة من حالة المحرك مع `pinnedThroughout = true` و`changedCamera = null`.

ثبتت صفحة الأصل بصمة الأصل `e660fe70…9f58`، وثبتت صفحة التطوير بصمة `02add8ed…4803` الخاصة بنسخة r3. أعطى الاختبار التشغيلي 3,639 نداء رسم للأصل و3,638.6 للتطوير، ما يدعم تطابق المشهد. فتح Instinct بوابة بدء الجولات الست.
