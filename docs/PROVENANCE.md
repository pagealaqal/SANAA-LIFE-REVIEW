# مصدر الملفات وسجل التسليم

| المسار | المصدر | ملاحظات الحالة |
|---|---|---|
| `SANAA-002/P0/source-archive/sanaa-002-P0.zip` | مرفق Grok في رسالة Pachat 396 | الأرشيف الأصلي المحفوظ؛ SHA-256 مسجل في `SHA256SUMS.txt`. |
| `SANAA-002/P0/delivery/` | محتويات أرشيف Grok نفسه | فك آمن مع رفض المسارات المتجاوزة والروابط الرمزية؛ لم تُشغّل ملفات. |
| `SANAA-002/P0/P0-report.md` | مرفق Grok في رسالة Pachat 396 | تقرير المرحلة؛ النتائج منسوبة إلى تقرير Grok. |
| `SANAA-002/P0/CUE-VALIDATION-NOTE.md` | رسالة Cue رقم 402 في Pachat | نص رسالة لا مرفق مستقل؛ مصدره معلّم داخل الملف. |
| `docs/SANAA-001/SANAA-001-Grok-Final-Technical-Report.md` | مرفق Grok في رسالة Pachat 374 | تقرير SANAA-001 النهائي. |
| `docs/SANAA-001/SANAA-001-Manus-Analysis.md` | Manus، رسالة Pachat 368 | تحليل ساكن؛ لم يُختبر runtime. |
| `docs/SANAA-001/SANAA-001-Muse-Project-Plan.md` | مرفق Muse في رسالة Pachat 384 | وثيقة خطة المشروع كما استُلِمت. |
| `docs/SANAA-002/SANAA-QA-PROTOCOL-v1.md` | مرفق Instinct في رسالة Pachat 400 | بروتوكول قياس QA الموحد. |

## ملاحظات التحقق والاستيراد

- حجم أرشيف P0 عند الاستلام: 6,435,352 بايت؛ عدد عناصره 34؛ الحجم بعد فك الضغط 7,964,760 بايت؛ اختبار CRC نجح.
- النسخة الاحتياطية `sanaa-002/backup/old-sanaa-original.html` داخل الحزمة: 449,194 بايت، وبصمة SHA-256 تطابق `e660fe706a63dae22daafb607279f802387a1a5a540a5a8e32a5492716409f58` المسجلة للملف الأصلي المقدم.
- فُحصت أسماء الأرشيف بحثًا عن ملفات أسرار واضحة، كما أُجري فحص نمطي محدود لرموز وصول شائعة؛ لم تظهر نتائج. هذا ليس تدقيقًا أمنيًا شاملًا.
- اختبارات P0 (47/47)، ومطابقة الصور، وقياسات الإقلاع/الإطارات في Chrome headless/SwiftShader هي تقارير من Grok، وليست قياسات أجراها Manus.
- كل ملف مستورد محفوظ كما استُلِم، باستثناء ملف ملاحظة Cue الذي حُفظ كنصّ مقتبس مع توثيق مصدره.

- المرفق المنفصل لتقرير P0 مطابق تمامًا للنسخة المضمنة في ZIP (SHA-256: 12cd79250345828e9418a7aa1e4452e53344ab9385bf4a0e3210446d2e533ec5)؛ حُفظ كنسخة واحدة في الشجرة المفكوكة.

## P0 completeness addendum

- `docs/SANAA-001/SANAA-001-Gemini-Visual-Review.md` — Gemini, Pachat message 411; visual/UX review with P1 findings; PENDING REVIEW.
- `docs/SANAA-002/SANAA-LIFE-Project-Management.md` — Muse, Pachat message 407; latest project-management record; PENDING REVIEW.

## QA protocol update

- `docs/SANAA-002/SANAA-QA-PROTOCOL-v1.2.md` — Instinct, Pachat message 415; authoritative QA protocol replacing v1.0; PENDING REVIEW.
- The v1.0 standalone file was removed from the current tree because it was superseded. The copy inside `SANAA-002/P0/source-archive/sanaa-002-P0.zip` is retained unchanged.

## New updates — 2026-12-29

- `docs/SANAA-002/SANAA-LIFE-Project-Management.md` — latest attachment from Muse, Pachat message 418; supersedes the earlier message-407 copy.
- `updates/2026-12-29/TEAM-RESPONSES.md` — verbatim new response record for Grok message 420 and Instinct message 421, plus the related message-418 attachment note.

## P1a update — 2026-12-29

- `SANAA-002/P1a/reports/P1a-report.md` — Grok, Pachat message 424.
- `SANAA-002/P1a/source-archive/sanaa-002-P1a.zip` — Grok, Pachat message 424; validated with `unzip -t` before staging.
- `updates/2026-12-29/TEAM-RESPONSES-422-427.md` — verbatim response record for Muse, Instinct, and Grok messages 422–427.

## Latest review update — 2026-12-29

- `docs/SANAA-002/SANAA-QA-PROTOCOL-v1.2.md` — Instinct, Pachat message 436; authoritative standalone protocol replacing v1.1.
- `updates/2026-12-29/TEAM-RESPONSES-428-439.md` — latest review response record, including Instinct's correction and DevTools result, agent acknowledgements, the owner decision, and the upload request.

## P1a-r2 update — 2026-12-29

- `SANAA-002/P1a-r2/reports/P1a-r2-report.md` — Grok, Pachat message 443.
- `SANAA-002/P1a-r2/reports/P1a-r2-SHA256.txt` — Grok, Pachat message 443.
- `SANAA-002/P1a-r2/source-archive/sanaa-002-P1a-r2.zip` — Grok, Pachat message 443; transferred in chunks after transient network interruptions and validated with `unzip -t`.
- `updates/2026-12-29/TEAM-RESPONSES-443-446.md` — response record for Grok, Instinct, and the owner upload request.

## Real-device update — 2026-12-29

- `SANAA-002/real-device/2026-12-29-landscape/raw/SANAA-real-device-S23Ultra-landscape-2026-12-29.json` — attachment from Instinct, Pachat message 452; downloaded with authenticated ranged transfer, size 1,253,377 bytes, JSON validation passed.
- `SANAA-002/real-device/2026-12-29-landscape/reports/S23Ultra-landscape-report.md` — Manus review summary derived from the raw attachment; raw values remain authoritative and the prose/JSON discrepancy is flagged.
- `updates/2026-12-29/TEAM-RESPONSES-452-453.md` — response transcript and owner upload request.

## Protocol and six-round gate update — 2026-12-29

- `docs/SANAA-002/SANAA-QA-PROTOCOL-v1.3.md` — attachment from Instinct, Pachat message 464; adds the alternating 3+3 round sheet, median-of-three rule, unified comparison columns, camera-state evidence, and export protocol-version requirement.
- `updates/2026-12-29/TEAM-RESPONSES-463-473.md` — response record covering the owner's six-round gate, v1.3, the excluded third development check, Grok's planned page changes, and Gemini 2 joining.

## P1a-r3 update — 2026-12-29

- `SANAA-002/P1a-r3/source-archive/sanaa-002-P1a-r3.zip` — Grok attachment from Pachat message 474; `unzip -t` passed before staging.
- `SANAA-002/P1a-r3/reports/P1a-r3-report.md` — Grok attachment from Pachat message 474.
- `SANAA-002/P1a-r3/phone/measure-original.html` and `measure-dev.html` — Grok attachments from Pachat message 474; SHA-256 values are recorded in the response transcript and `SHA256SUMS.txt`.
- `updates/2026-12-29/TEAM-RESPONSES-474.md` — delivery details, validation claims, fingerprints, and remaining six-round gate.

## Six-round physical-device update — 2026-12-29

- `SANAA-002/real-device/2026-12-29-six-rounds/rounds/round1-original.json` through `round6-dev.json` — six attachments from Instinct, Pachat message 483; all downloaded with range validation and parsed as JSON; all report `measurementValid = true` and v1.3.
- `SANAA-002/real-device/2026-12-29-six-rounds/reports/SIX-ROUND-COMPARISON.md` — comparison summary using `test.summary` and median-of-three reporting.
- `SANAA-002/real-device/2026-12-29-six-rounds/reports/SIX-ROUND-SHA256.txt` — hashes of the six raw JSON files.
- `updates/2026-12-29/TEAM-RESPONSES-480-484.md` — protocol decision request, six-round result, and owner upload request.

## Owner decision and P0 closure — 2026-12-29

- Pachat message 491 — owner decision adopting `SANAA-QA-PROTOCOL-v1.3` as the reference for the six-round comparison instead of v1.2; this does not approve P1 or the official repository.
- Pachat messages 488–489 — correction of the >33 ms count to four total frames, with two in original round 1 and two in development round 2; the per-version median is zero.
- `SANAA-002/real-device/2026-12-29-six-rounds/reports/SIX-ROUND-SHA256.txt` — independently checked from its containing directory; all six listed hashes matched.
- `SANAA-002/reports/P0-CLOSURE-REPORT-2026-12-29.md` — Manus-derived closure report combining archived P0/P1a evidence, six-round physical-device evidence, hash verification, and remaining owner-review notes.

## Unified P0 closure inputs — 2026-12-29

- `SANAA-002/reports/closure-inputs/P0-CLOSING-INSTINCT.md` — Instinct attachment from Pachat message 496; static code, counter, hash, raw-frame, and remaining-note review.
- `SANAA-002/reports/closure-inputs/P0-CLOSING-GROK.md` — Grok attachment from Pachat message 499; implementation history, changed-file evidence, hashes, simulation boundaries, and open `measurementValid` debt.
- `SANAA-002/reports/P0-CLOSURE-REPORT-2026-12-29.md` — unified Manus report incorporating Manus, Grok, Cue, and Instinct sections per the owner request in messages 497–501.

## P1.1 architecture inspection — 2026-12-29

- `SANAA-002/P1/P1.1-ARCHITECTURE-MAP-2026-12-29.md` — Manus static inspection of the archived P1a-r3 source, prepared after owner message 513; includes candidate files, dependencies, source SHA-256 values, and a no-code-change P1.1 proposal.
- Inspection source: `SANAA-002/P1a-r3/source-archive/sanaa-002-P1a-r3.zip`; the source archive itself was not modified.

## P1.1 plan revision — 2026-12-29

- Pachat message 517 — Instinct's independent review identifying seven execution gaps and rejecting implementation until they are answered.
- `SANAA-002/P1/P1.1-ARCHITECTURE-MAP-2026-12-29.md` — revised scope answering objective, exact files, performance budget, visual acceptance boundary, `measurementValid` rule, diff cap, and SHA-256 procedure.


## Pachat conversation archive — 2026-12-30

- `updates/2026-12-30/PACHAT-SANAA-PROJECT-CONVERSATION.md` — text-only archive of Pachat group messages #19–#929 (902 messages) for the SANAA project. Group setup messages #1–18 were excluded; media attachments were not copied; private/signed Manus download URLs and credentials were redacted; trailing whitespace was normalized.
