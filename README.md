# ASMAYS - نظام إدارة الحسابات والديون

## خطوات الرفع على Firebase Hosting

### المرة الأولى فقط:

```bash
# 1. ثبّت Node.js من nodejs.org

# 2. افتح Terminal وانتقل لمجلد المشروع
cd asmays

# 3. ثبّت المكتبات
npm install

# 4. ثبّت Firebase CLI
npm install -g firebase-tools

# 5. سجّل دخول لـ Firebase
firebase login

# 6. ابني التطبيق
npm run build

# 7. ارفعه على Firebase
firebase deploy
```

### للتحديث في المرات القادمة:
```bash
npm run build
firebase deploy
```

## الميزات:
- ✅ حسابات متعددة مع كشف حساب
- ✅ إضافة ديون ومدفوعات
- ✅ تسوية الحساب
- ✅ تقارير وطباعة
- ✅ حفظ على Firebase (يشتغل من أي جهاز)
- ✅ تصميم موبايل أولاً
