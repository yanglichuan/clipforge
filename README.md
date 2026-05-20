# ClipForge 剪贴板管理器

本项目是一个本地 Electron 剪贴板历史管理软件，支持文本和图片复制历史。

## 功能

- 自动监听系统剪贴板
- 文本历史列表
- 图片复制历史与预览
- 搜索历史内容
- 按全部 / 文本 / 图片过滤
- 一键复制历史项回系统剪贴板
- 置顶、删除、清空历史
- 本地持久化保存历史和图片缓存

## 启动

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
npm run start
```

## macOS 打包

生成可直接运行的 `.app`：

```bash
npm run pack:mac
```

生成发布用 `.dmg` 和 `.zip`：

```bash
npm run dist:mac
```

产物位置：

```text
release/mac-arm64/ClipForge.app
release/ClipForge-0.1.0-arm64.dmg
release/ClipForge-0.1.0-arm64.zip
```

当前包是本地 ad-hoc 签名，适合自用或内部测试。对外正式分发需要 Apple Developer ID 签名和 notarization，否则首次打开可能出现 macOS 安全提示。

## 数据保存

历史数据保存在 Electron 的 `userData` 目录下：

```text
<userData>/history/clipboard-history.json
<userData>/history/images/*.png
```

应用内左下角可以点击“数据目录”直接打开。

## 实现说明

主进程每 900ms 轮询系统剪贴板：

- 文本：读取 `clipboard.readText()`，按 SHA-256 去重。
- 图片：读取 `clipboard.readImage()`，转换为 PNG 文件保存，按图片二进制 SHA-256 去重。
- 复制历史项时写回系统剪贴板，并短暂暂停采集，避免重复记录。

当前版本为了稳定和可控，默认最多保留 300 条历史。可在 `src/main/index.ts` 中调整 `MAX_ITEMS`。
