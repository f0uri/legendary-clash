import { hashPassword } from '../src/auth.js';
import { randomId } from '../src/db.js';

const email = process.env.ADMIN_BOOTSTRAP_EMAIL;
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
if (!email || !password || password.length < 12) {
  console.error('اضبط ADMIN_BOOTSTRAP_EMAIL وADMIN_BOOTSTRAP_PASSWORD (12 حرفًا على الأقل) في البيئة.');
  process.exit(1);
}

const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!apiToken || !accountId) {
  console.error('اضبط CLOUDFLARE_API_TOKEN وCLOUDFLARE_ACCOUNT_ID لتنفيذ العملية.');
  process.exit(1);
}

const { hash, salt } = await hashPassword(password);
const sql = `INSERT INTO users (id, email, password_hash, password_salt, display_name_ar, role, level, coins, gems)
VALUES ('${randomId('user-')}', '${email.toLowerCase().replaceAll("'", "''")}', '${hash}', '${salt}', 'مسؤول النظام', 'admin', 1, 0, 0)
ON CONFLICT(email) DO UPDATE SET role = 'admin', status = 'active', password_hash = excluded.password_hash, password_salt = excluded.password_salt;`;
const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/legendary-clash/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ sql }),
});
if (!response.ok) {
  console.error('فشل إنشاء المسؤول:', await response.text());
  process.exit(1);
}
console.log('تم إنشاء المسؤول أو ترقيته بنجاح. لا تحفظ كلمة المرور في المستودع.');
