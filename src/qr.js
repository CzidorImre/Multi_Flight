// Draws a link as a QR code, so friends on the same Wi-Fi can join by pointing their camera at a screen.
import qrcode from 'qrcode-generator';
export function qrModules(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); return { n, dark: (r, c) => r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c) }; }
export function drawQr(canvas, text) { const { n, dark } = qrModules(text), edge = 4, k = 8; canvas.width = canvas.height = (n + edge * 2) * k; const x = canvas.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, canvas.width, canvas.height); x.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) x.fillRect((c + edge) * k, (r + edge) * k, k, k); }
