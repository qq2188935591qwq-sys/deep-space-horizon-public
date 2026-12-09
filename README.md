# Deep Space: Horizon

Three.js 太空飞行模拟（教育版）：在 VAB 里拼火箭 → 选发射场/时间 → 发射入轨 →
转移窗口规划 → 着陆。支持触屏操作。

## 运行

**方式一：静态服务（最简单）**

```bash
python3 -m http.server 8080
# 打开 http://127.0.0.1:8080/
```

**方式二：Node 服务（three.js 从本地 `node_modules` 提供，不依赖 CDN）**

```bash
npm install
npm start
# 打开 http://127.0.0.1:3000/
```

> 页面优先加载 `/three.min.js`，失败时自动回退到 cdnjs 的 three.js r128。
> 静态服务模式下会走 CDN 回退，首次打开需要联网。

## 结构

- `index.html` — 主程序（HTML + CSS + JS）
- `assets/tex/` — 本地行星贴图（NASA / Solar System Scope，4K–8K，约 41 MB）
- `assets/audio/` — 本地音乐与音效（约 30 MB）
- `server.js` — 可选 Express 静态服务（`/three.min.js` 映射到 node_modules）
- `tests/controls.test.mjs` — 18 项测试

**注意：`index.html` 已不是单文件**，离开 `assets/` 目录贴图/音频会缺失。

## Android APK

```bash
bash android/build-apk.sh
# 产物：build/deep-space-horizon-1.0.11.apk
```

纯原生 WebView 壳，不依赖 Gradle/AndroidX；`assets/www/` 由 `node tools/build-android.mjs` 同步。
签名密钥在 `android/keystore/`（不提交），APK 输出在 `build/`（不提交）。

## 测试

```bash
node --test tests/controls.test.mjs
```

## 来源

2026-11-25 由 `Deep Space_ Horizon (1).html` 导入，之后加入本地素材、Node 服务和测试。
