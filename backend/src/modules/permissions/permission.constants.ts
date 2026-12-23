import type { PermissionKey } from '@prisma/client';

export const PERMISSION_LABELS: Record<PermissionKey, { en: string; te: string }> = {
  SUBMIT_INVITATIONS: { en: 'submit invitations', te: 'ఆహ్వానాలను సమర్పించడం' },
  UPLOAD_PDF: { en: 'upload PDF files', te: 'PDF ఫైళ్లను అప్‌లోడ్ చేయడం' },
  UPLOAD_IMAGE: { en: 'upload images', te: 'చిత్రాలను అప్‌లోడ్ చేయడం' },
  UPLOAD_WORD: { en: 'upload Word documents', te: 'Word పత్రాలను అప్‌లోడ్ చేయడం' },
  PASTE_TEXT: { en: 'paste invitation text', te: 'ఆహ్వాన వచనాన్ని అతికించడం' },
  SUBMIT_WHATSAPP: { en: 'submit via WhatsApp', te: 'WhatsApp ద్వారా సమర్పించడం' },
  SUBMIT_EMAIL: { en: 'submit via email', te: 'ఇమెయిల్ ద్వారా సమర్పించడం' },
  BULK_UPLOAD: { en: 'bulk upload invitations', te: 'ఆహ్వానాలను బల్క్ అప్‌లోడ్ చేయడం' },
  VIEW_OWN_SUBMISSIONS: { en: 'view your submissions', te: 'మీ సమర్పణలను చూడటం' },
  EDIT_SUBMISSIONS: { en: 'edit submissions', te: 'సమర్పణలను సవరించడం' },
  DOWNLOAD_REPORTS: { en: 'download reports', te: 'నివేదికలను డౌన్‌లోడ్ చేయడం' },
<<<<<<< HEAD
=======
  UPLOAD_SPREADSHEET: { en: 'upload Excel or CSV files', te: 'Excel లేదా CSV ఫైళ్లను అప్‌లోడ్ చేయడం' },
  APPROVE_SUBMISSIONS: { en: 'approve submissions', te: 'సమర్పణలను ఆమోదించడం' },
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
};
