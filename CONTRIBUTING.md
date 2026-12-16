# المساهمة

قبل فتح طلب تغيير، اقرأ `requirements.md` و`architecture.md` و`PRIVACY.md`. احصر التغيير في الغرض، وحافظ على الكتب محلية ما لم يوافق المستخدم صراحة على نقلها، ولا تضف أسرارًا أو ملفات كتب شخصية إلى المستودع.

شغّل `pnpm install --frozen-lockfile` ثم `pnpm typecheck` و`pnpm lint` و`pnpm test` و`pnpm build`. أرفق خطوات إعادة إنتاج العطل ونتائج الاختبار الفعلية. لا تدّع توافقًا شاملًا أو أداءً غير مقاس. استخدم رسائل commit وصفية، وأضف اختبارًا للسلوك عند تغيير التخزين أو مرجع الملاحظة أو الموضع.


قبل المساهمة، شغّل `pnpm typecheck` و`pnpm lint` و`pnpm test` و`pnpm build` و`pnpm audit --prod`. يكرر GitHub Actions هذه الفحوص عند الدفع إلى `main` وطلبات الدمج إليه.