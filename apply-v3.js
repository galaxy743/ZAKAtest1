// apply-v3.js — vá gate.js (key lay tu env: GTRAFFIC_KEY, LINK4M_KEY) cho phép nối chuỗi nhiều link + cấu hình chain 3 lớp
// Chạy:  node apply-v3.js .            (trong thư mục zakakey)
//        node apply-v3.js . --dry-run  (chỉ xem, không ghi)
//        node apply-v3.js /duong/dan/zakakey
//
// Chain chạy theo thứ tự: phần tử CUỐI của mảng là lớp người dùng gặp ĐẦU TIÊN.
//   ['link4m', 'gtraffic', 'gtraffic']  ->  gtraffic -> gtraffic -> link4m -> finish
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const rootArg = args.filter(a => !a.startsWith('--'))[0];
const root = rootArg ? path.resolve(rootArg) : process.cwd();

const gatePath = path.join(root, 'src', 'gate.js');
const cfgPath = path.join(root, 'config.json');

if (!fs.existsSync(gatePath) || !fs.existsSync(cfgPath)) {
  console.log('LOI: khong thay src/gate.js hoac config.json trong ' + root);
  console.log('Chay lai: cd ~/zakakey && node apply-v3.js .');
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
let wrote = 0;

function backup(p) {
  if (!fs.existsSync(p)) return;
  const b = p + '.bak-' + stamp;
  if (DRY) { console.log('  (dry-run) se backup -> ' + b); return; }
  fs.copyFileSync(p, b);
  console.log('  backup -> ' + b);
}

// ------------------------------------------------------------------
// 1) Vá providerUrl() trong gate.js: hỗ trợ p.chain
// ------------------------------------------------------------------
let s = fs.readFileSync(gatePath, 'utf8');

if (s.includes('p.chain')) {
  console.log('[1/2] gate.js: da co ho tro chain, bo qua.');
} else {
  const oldBlock =
    "  const tpl = p.url_template || '';\n" +
    "  if (!tpl) return null;\n";

  if (!s.includes(oldBlock)) {
    console.log('[1/2] LOI: khong tim thay doan "const tpl = p.url_template" trong gate.js');
    console.log('      Gui toi file src/gate.js, toi sua tay cho.');
    process.exit(1);
  }

  // Chèn nhánh chain NGAY TRƯỚC phần url_template
  const injected =
    "  // --- chain patch: noi nhieu link rut gon ---\n" +
    "  if (Array.isArray(p.chain) && p.chain.length) {\n" +
    "    let link = `${baseUrl(ctx, req)}/gate/finish/${token}`;\n" +
    "    for (const prefix of p.chain) {\n" +
    "      if (!prefix) continue;\n" +
    "      link = String(prefix) + encodeURIComponent(link);\n" +
    "    }\n" +
    "    return link;\n" +
    "  }\n" +
    "  // --- het chain patch ---\n" +
    "  const tpl = p.url_template || '';\n" +
    "  if (!tpl) return null;\n";

  s = s.replace(oldBlock, injected);
  backup(gatePath);
  if (!DRY) fs.writeFileSync(gatePath, s);
  wrote++;
  console.log('[1/2] gate.js: DA VA XONG (ho tro chain nhieu lop).');
}

// ------------------------------------------------------------------
// 2) Ghi chain 3 lớp vào config.json
//    Thứ tự mảng: lớp CUỐI = người dùng gặp đầu tiên
//    => ['link4m', 'gtraffic', 'gtraffic'] = gtraffic -> gtraffic -> link4m
// ------------------------------------------------------------------
// Key lay tu bien moi truong, KHONG ghi cung trong code.
const GT = process.env.GTRAFFIC_KEY || '';
const L4 = process.env.LINK4M_KEY || '';
if (!GT || !L4) {
  console.log('LOI: thieu bien moi truong GTRAFFIC_KEY hoac LINK4M_KEY.');
  console.log('Vi du: GTRAFFIC_KEY=xxx LINK4M_KEY=yyy node apply-v3.js .');
  process.exit(1);
}
const GT_PREFIX = 'https://gtraffic.io/st?apikey=' + encodeURIComponent(GT) + '&url=';
const L4_PREFIX = 'https://link4m.co/st?api=' + encodeURIComponent(L4) + '&url=';
const chain = [
  L4_PREFIX,   // lop 3 (cuoi)
  GT_PREFIX,   // lop 2
  GT_PREFIX    // lop 1 (gap dau tien)
];

const raw = fs.readFileSync(cfgPath, 'utf8');
let c;
try {
  c = JSON.parse(raw);
} catch (e) {
  console.log('[2/2] LOI: config.json khong phai JSON hop le: ' + e.message);
  process.exit(1);
}

c.providers = c.providers || {};
c.providers.custom = Object.assign({}, c.providers.custom, {
  enabled: true,
  chain: chain
});

backup(cfgPath);
if (!DRY) {
  const tmp = cfgPath + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(c, null, 2));
  fs.renameSync(tmp, cfgPath);
}
wrote++;
console.log('[2/2] config.json: DA GHI CHAIN ' + chain.length + ' LOP.');
console.log('      Nguoi dung se di: gtraffic -> gtraffic -> link4m -> trang key');
console.log('      config.json chua key that: KHONG commit file nay len git.');

// ------------------------------------------------------------------
console.log('');
if (DRY) {
  console.log('>>> DRY-RUN: khong ghi gi ca. Bo --dry-run de chay that.');
  process.exit(0);
}
console.log('==============================================');
console.log('XONG. Bay gio BAT BUOC lam 2 viec:');
console.log('  1) restart server:   systemctl restart zakakey   (hoac: pm2 restart zakakey)');
console.log('  2) mo <public_url>/gate/custom/start de test');
console.log('');
console.log('Huy ban va: cp src/gate.js.bak-' + stamp + ' src/gate.js  roi restart');
console.log('            cp config.json.bak-' + stamp + ' config.json roi restart');
console.log('==============================================');
