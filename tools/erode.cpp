// Terrain generator: stream-power erosion (Braun & Willett style implicit solver)
// run coarse to fine (256 -> 2048) so valleys, ridges and river networks come out of
// water actually draining to the sea, instead of plain noise.
// Usage: erode <outdir> <seed>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <queue>
#include <string>
#include <vector>
using namespace std;
typedef vector<float> F;
static const float WORLD = 40960.f;  // metres across

static uint32_t SEED = 7;
static inline uint32_t hsh(int x, int y, uint32_t s) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + s * 2246822519u + SEED * 3266489917u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16; h *= 2654435761u; h ^= h >> 15;
  return h;
}
static inline float gradv(int x, int y, float fx, float fy, uint32_t s) {
  float a = (hsh(x, y, s) & 0xffff) / 65536.f * 6.2831853f;
  return cosf(a) * fx + sinf(a) * fy;
}
static float noise(float x, float y, uint32_t s) {
  int xi = (int)floorf(x), yi = (int)floorf(y);
  float fx = x - xi, fy = y - yi;
  float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  float a = gradv(xi, yi, fx, fy, s), b = gradv(xi + 1, yi, fx - 1, fy, s);
  float c = gradv(xi, yi + 1, fx, fy - 1, s), d = gradv(xi + 1, yi + 1, fx - 1, fy - 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5f;
}
static float fbm(float x, float y, int oct, uint32_t s, float gain = 0.5f) {
  float r = 0, a = 1, n = 0;
  for (int i = 0; i < oct; i++) { r += a * noise(x, y, s + i * 17); n += a; a *= gain; x = x * 2.03f + 11.3f; y = y * 2.03f - 7.1f; }
  return r / n;
}
static float sstep(float a, float b, float x) { float t = min(1.f, max(0.f, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
static float ell(float u, float v, float cx, float cy, float rx, float ry, float rot = 0) {
  float c = cosf(rot), s = sinf(rot), x = u - cx, y = v - cy;
  float X = (c * x + s * y) / rx, Y = (-s * x + c * y) / ry;
  return (1.f - sqrtf(X * X + Y * Y)) * min(rx, ry);  // >0 inside
}
static float smax(float a, float b, float k) { float h = max(k - fabsf(a - b), 0.f) / k; return max(a, b) + h * h * k * 0.25f; }

// Signed "landness" of a point, in normalised units (positive = land)
static float landness(float u, float v) {
  float edge = 0.93f - max(fabsf(u), fabsf(v));  // always ocean at the border
  u *= 0.89f; v *= 0.89f; u -= 0.03f; v -= 0.01f;
  float wx = fbm(u * 2.3f, v * 2.3f, 5, 101) * 0.20f, wy = fbm(u * 2.3f + 40, v * 2.3f, 5, 131) * 0.20f;
  float x = u + wx, y = v + wy;
  float d = ell(x, y, -0.20f, -0.08f, 0.60f, 0.60f, 0.35f);          // main land
  d = smax(d, ell(x, y, 0.22f, 0.44f, 0.40f, 0.20f, -0.45f), 0.10f);  // southern plain peninsula
  d = smax(d, ell(x, y, 0.20f, -0.46f, 0.34f, 0.17f, 0.25f), 0.08f);  // northern arm
  d = min(d, -ell(x, y, 0.44f, 0.05f, 0.26f, 0.13f, -0.30f) + 0.0f);  // big eastern bay
  d = min(d, -ell(x, y, -0.62f, 0.10f, 0.20f, 0.035f, 0.25f));        // west fjord
  d = min(d, -ell(x, y, -0.30f, -0.66f, 0.030f, 0.20f, 0.20f));       // north fjord
  d = max(d, ell(x, y, 0.635f, -0.50f, 0.125f, 0.118f));               // volcano island
  d = max(d, ell(x, y, 0.64f, 0.10f, 0.10f, 0.055f, 0.7f));           // airstrip island
  d = max(d, ell(x, y, 0.62f, 0.33f, 0.05f, 0.035f, 0.2f));
  d = max(d, ell(x, y, 0.56f, -0.10f, 0.035f, 0.026f, 0.9f));
  d = max(d, ell(x, y, -0.66f, 0.66f, 0.11f, 0.06f, -0.6f));
  d = max(d, ell(x, y, -0.45f, 0.78f, 0.055f, 0.035f, 0.3f));
  d = max(d, ell(x, y, 0.05f, 0.84f, 0.05f, 0.03f, 0.1f));
  d += fbm(u * 9.f, v * 9.f, 4, 211) * 0.030f;
  return min(d, edge * 0.8f);
}
static float seg(float u, float v, float ax, float ay, float bx, float by) {
  float dx = bx - ax, dy = by - ay, t = ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy);
  t = min(1.f, max(0.f, t)); float px = u - ax - t * dx, py = v - ay - t * dy; return sqrtf(px * px + py * py);
}
// Uplift: where the crust gets pushed up. Mountains west/north, plains south-east.
static float upliftAt(float u, float v) {
  u *= 0.89f; v *= 0.89f; u -= 0.03f; v -= 0.01f;
  float w = fbm(u * 3.1f, v * 3.1f, 4, 301) * 0.16f, w2 = fbm(u * 3.1f + 9, v * 3.1f, 4, 331) * 0.16f;
  float x = u + w, y = v + w2;
  float m = 0;
  float d1 = min(seg(x, y, -0.62f, -0.30f, -0.25f, -0.36f), seg(x, y, -0.25f, -0.36f, 0.10f, -0.46f));
  m = max(m, 1.00f * expf(-d1 * d1 / (0.150f * 0.150f)));
  float d2 = seg(x, y, -0.48f, 0.12f, -0.22f, 0.30f);
  m = max(m, 0.62f * expf(-d2 * d2 / (0.120f * 0.120f)));
  float d3 = seg(x, y, -0.22f, -0.10f, -0.02f, -0.18f);
  m = max(m, 0.50f * expf(-d3 * d3 / (0.10f * 0.10f)));
  float plain = sstep(0.42f, 0.16f, seg(u, v, 0.02f, 0.30f, 0.50f, 0.34f)) ;
  float hills = (0.036f + 0.15f * max(0.f, fbm(u * 5.f, v * 5.f, 3, 401) + 0.15f)) * (1 - 0.88f * plain);
  float dv = sqrtf((u - 0.635f) * (u - 0.635f) + (v + 0.50f) * (v + 0.50f));
  float vol = 0.95f * max(0.f, 1.f - dv / 0.115f);
  return max(max(hills, m * (0.80f + 0.35f * fbm(u * 6.f, v * 6.f, 3, 431))), vol);
}

struct Grid {
  int n; float dx; F h, up, lnd, area, sc; vector<int> rcv, order;
};
static const int DX[8] = {1, -1, 0, 0, 1, 1, -1, -1}, DY[8] = {0, 0, 1, -1, 1, -1, 1, -1};
static const float DL[8] = {1, 1, 1, 1, 1.41421356f, 1.41421356f, 1.41421356f, 1.41421356f};

static void setup(Grid& g) {
  int n = g.n; g.up.resize(n * n); g.lnd.resize(n * n); g.sc.resize(n * n);
  for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
    float u = (i + 0.5f) / n * 2 - 1, v = (j + 0.5f) / n * 2 - 1;
    g.lnd[j * n + i] = landness(u, v);
    g.up[j * n + i] = upliftAt(u, v);
    g.sc[j * n + i] = max(0.35f, 0.72f + 0.55f * fbm(u * 14.f, v * 14.f, 4, 501) + 0.45f * fbm(u * 70.f, v * 70.f, 3, 511));
  }
}
// Priority flood: gives a pit-free drainage tree and a processing order.
static uint32_t RS = 12345;
static inline float rnd() { RS ^= RS << 13; RS ^= RS >> 17; RS ^= RS << 5; return (RS & 0xffffff) / 16777216.f; }
static void route(Grid& g, float jitter = 0.55f) {
  int n = g.n, N = n * n; g.rcv.assign(N, -1); g.order.clear(); g.order.reserve(N);
  F fill(N); vector<uint8_t> done(N, 0);
  typedef pair<float, int> P; priority_queue<P, vector<P>, greater<P>> q;
  for (int k = 0; k < N; k++) if (g.lnd[k] <= 0) {
    done[k] = 1; g.rcv[k] = k; fill[k] = g.h[k]; int i = k % n, j = k / n; bool coast = false;
    for (int d = 0; d < 8; d++) { int a = i + DX[d], b = j + DY[d]; if (a >= 0 && b >= 0 && a < n && b < n && g.lnd[b * n + a] > 0) coast = true; }
    if (coast) q.push(P(g.h[k], k));
  }
  while (!q.empty()) {
    P p = q.top(); q.pop(); int k = p.second; g.order.push_back(k); int i = k % n, j = k / n;
    for (int d = 0; d < 8; d++) {
      int a = i + DX[d], b = j + DY[d]; if (a < 0 || b < 0 || a >= n || b >= n) continue; int m = b * n + a;
      if (done[m]) continue; done[m] = 1; g.rcv[m] = k; fill[m] = max(g.h[m], p.first + 1e-3f * DL[d]); q.push(P(fill[m], m));
    }
  }
  // steepest descent on the filled surface looks more natural than flood parents
  for (int k : g.order) {
    if (g.lnd[k] <= 0) continue; int i = k % n, j = k / n; float best = 0; int br = g.rcv[k];
    for (int d = 0; d < 8; d++) {
      int a = i + DX[d], b = j + DY[d]; if (a < 0 || b < 0 || a >= n || b >= n) continue; int m = b * n + a;
      float s = (fill[k] - fill[m]) / (DL[d] * (1 + jitter * rnd())); if (s > best) { best = s; br = m; }
    }
    g.rcv[k] = br;
  }
}
static void erodeStep(Grid& g, float dt, float K, float U, float diff) {
  route(g); int n = g.n, N = n * n; g.area.assign(N, g.dx * g.dx);
  for (int q = (int)g.order.size() - 1; q >= 0; q--) { int k = g.order[q], r = g.rcv[k]; if (r != k && r >= 0) g.area[r] += g.area[k]; }
  for (int k : g.order) {
    if (g.lnd[k] <= 0) continue; int r = g.rcv[k]; if (r == k || r < 0) continue;
    float d = (abs(k % n - r % n) + abs(k / n - r / n) == 2) ? g.dx * 1.41421356f : g.dx;
    float f = K * dt * powf(g.area[k], 0.36f) / d;
    float h = (g.h[k] + dt * U * g.up[k] + f * g.h[r]) / (1 + f);
    float cap = g.h[r] + g.sc[k] * d; g.h[k] = min(h, cap);
  }
  if (diff > 0) {
    F t = g.h;
    for (int j = 1; j < n - 1; j++) for (int i = 1; i < n - 1; i++) {
      int k = j * n + i; if (g.lnd[k] <= 0) continue;
      float l = (t[k - 1] + t[k + 1] + t[k - n] + t[k + n]) * 0.2f + (t[k - n - 1] + t[k - n + 1] + t[k + n - 1] + t[k + n + 1]) * 0.05f - t[k];
      g.h[k] += diff * l;
    }
  }
}
static Grid refine(const Grid& a) {
  Grid b; b.n = a.n * 2; b.dx = a.dx / 2; int n = a.n, m = b.n; b.h.resize(m * m);
  for (int j = 0; j < m; j++) for (int i = 0; i < m; i++) {
    float x = (i + 0.5f) / 2 - 0.5f, y = (j + 0.5f) / 2 - 0.5f; int xi = (int)floorf(x), yi = (int)floorf(y); float fx = x - xi, fy = y - yi;
    auto at = [&](int p, int q) { p = min(n - 1, max(0, p)); q = min(n - 1, max(0, q)); return a.h[q * n + p]; };
    b.h[j * m + i] = (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
  }
  setup(b);
  for (int k = 0; k < m * m; k++) if (b.lnd[k] > 0) b.h[k] += fbm((k % m) * 0.37f, (k / m) * 0.37f, 2, 601 + m) * b.dx * 0.10f; else b.h[k] = min(b.h[k], 0.f);
  return b;
}
static void save(const string& p, const void* d, size_t bytes) { FILE* f = fopen(p.c_str(), "wb"); fwrite(d, 1, bytes, f); fclose(f); }

int main(int c, char** v) {
  string out = c > 1 ? v[1] : "."; if (c > 2) SEED = atoi(v[2]);
  Grid g; g.n = 256; g.dx = WORLD / 256; g.h.assign(256 * 256, 0.f); setup(g);
  for (int k = 0; k < g.n * g.n; k++) g.h[k] = g.lnd[k] > 0 ? 20 + 30 * fabsf(fbm((k % g.n) * 0.11f, (k / g.n) * 0.11f, 4, 701)) : 0;
  const float U = 62.f;
  for (int i = 0; i < 160; i++) erodeStep(g, 1.6f, 1.f, U, 0.03f);
  fprintf(stderr, "256 done\n"); g = refine(g);
  for (int i = 0; i < 80; i++) erodeStep(g, 0.9f, 1.f, U, 0.06f);
  fprintf(stderr, "512 done\n"); g = refine(g);
  for (int i = 0; i < 40; i++) erodeStep(g, 0.5f, 1.f, U, 0.10f);
  fprintf(stderr, "1024 done\n"); g = refine(g);
  for (int i = 0; i < 16; i++) erodeStep(g, 0.28f, 1.f, U, 0.14f);
  route(g, 0.f); int N = g.n * g.n; g.area.assign(N, g.dx * g.dx);
  for (int q = (int)g.order.size() - 1; q >= 0; q--) { int k = g.order[q], r = g.rcv[k]; if (r != k && r >= 0) g.area[r] += g.area[k]; }
  float mx = 0; for (float x : g.h) mx = max(mx, x); fprintf(stderr, "2048 done, max %.0f m\n", mx);
  save(out + "/height.f32", g.h.data(), N * 4); save(out + "/area.f32", g.area.data(), N * 4);
  save(out + "/land.f32", g.lnd.data(), N * 4); save(out + "/rcv.i32", g.rcv.data(), N * 4);
  return 0;
}
