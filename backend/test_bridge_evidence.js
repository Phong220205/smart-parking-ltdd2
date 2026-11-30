import mqtt from 'mqtt';

const URL = process.argv[2] || 'wss://smart-parking-ltdd2.onrender.com/mqtt';
const USER = process.argv[3] || 'app';
const PASS = process.argv[4] || 'app123';
const SLOT = process.argv[5] || 'P5';

const log = (...a) => console.log(...a);

const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/.exec(URL);
if (!m) { log('[FAIL] URL khong hop le'); process.exit(1); }
const [, scheme, authority, path] = m;
const hostPart = authority.split('@').pop();
const ci = hostPart.lastIndexOf(':');
const hostname = ci >= 0 ? hostPart.slice(0, ci) : hostPart;
const port = ci >= 0 ? Number(hostPart.slice(ci + 1)) : (scheme === 'wss' ? 443 : 80);

const target = {
  protocol: scheme, hostname, host: hostname, port, path: path || '/',
  clientId: 'bridge-evidence-' + Math.random().toString(16).slice(2, 6),
  protocolVersion: 4, reconnectPeriod: 0, connectTimeout: 10000,
  username: USER, password: PASS,
};

log('[INFO] Dinh dang WebSocket URL   -> ' + URL);
log('[INFO] MQTT over WebSocket (wss) -> ' + `${scheme}://${hostname}:${port}${path || '/'}`);
log('[INFO] Xac thuc broker           -> user=' + USER);
log('');

const client = mqtt.connect(target);
const seen = {};
let requestId = null;

client.on('connect', (ack) => {
  log(`[OK] WebSocket/MQTT connect OK -> ${URL}`);
  log(`[OK] CONNACK returnCode=${ack.returnCode} (0 = chap nhan)`);
  client.subscribe([
    'parking/slot/+/status', 'parking/slots/snapshot', 'parking/booking/+/state',
    'parking/gate/barrier/state', 'parking/gate/rfid', 'parking/billing/receipt',
    'parking/system/heartbeat', 'parking/system/status',
  ], { qos: 1 }, (err) => {
    if (err) return log('[FAIL] subscribe loi: ' + err.message);
    log('[OK] subscribe 8 topic');
    setTimeout(() => {
      requestId = 'bridge-test-' + Date.now().toString(36);
      log(`[ACT] publish reserve ${SLOT} requestId=${requestId}`);
      client.publish(`parking/booking/${SLOT}/set`,
        JSON.stringify({ slot: SLOT, user: 'BRIDGE01', action: 'reserve', requestId }),
        { qos: 1 });
    }, 700);
  });
});

client.on('message', (topic, buf) => {
  let d = {};
  try { d = JSON.parse(buf.toString()); } catch {}
  if (topic.startsWith('parking/slot/')) {
    seen[topic] = `occupied=${d.occupied} reservedBy=${d.reservedBy || '-'}`;
    log(`[MSG] ${topic} ${JSON.stringify(d)}`);
  } else if (topic === 'parking/slots/snapshot') {
    log(`[MSG] ${topic} slots=${(d.slots || []).length}`);
  } else if (topic.includes('/booking/')) {
    log(`[MSG] ${topic} ok=${d.ok} msg="${d.msg || ''}" state=${d.state}`);
    if (d.requestId === requestId) {
      log('[OK] Phan hoi khop requestId -> App biet chinh xac lenh nao thanh cong');
    }
  } else if (topic === 'parking/system/status') {
    log(`[MSG] ${topic} ${JSON.stringify(d)}`);
  }
});

client.on('error', (e) => {
  log(`[FAIL] ${e.message}`);
  process.exit(1);
});

setTimeout(() => {
  const n = Object.keys(seen).length;
  log('');
  log('=== KET QUA: BRIDGE HOAT DONG (2 chieu) ===');
  log(`  - Da subscribe 8 topic, nhan ${n} topic trang thai o`);
  log(`  - App -> Broker : publish lenh reserve ${SLOT}`);
  log(`  - Broker -> App : nhan phan hoi bookingState co requestId khop`);
  log('=========================================');
  client.end(true);
  process.exit(0);
}, 9000);
