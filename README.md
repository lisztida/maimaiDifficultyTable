# Tier Maker · 难度分级排序（纯前端）

一个类似 [Tiermaker](https://tiermaker.com/) 的「制作排序表」页面：把图片拖进对应的等级（S / A / B / C / D / F …），即可完成分级排序。

目前**只实现前端**，没有任何后端接口；图片分级结果会保存在浏览器 `localStorage` 里，刷新后不会丢失。

## 功能

- 拖拽图片：从下方「未分类图片」池拖到任意等级，或在等级之间拖动调整位置，拖回下方即可取消分级。
- 等级管理：点击等级名可改名字，点击等级名下方的小圆点可改颜色；`＋ 添加等级` 新增一行，`×` 删除该行（其中的图片回到未分类）。
- 结果导出：`导出结果` 弹窗显示文本形式的排序结果，可一键复制。
- 数据持久化：分级结果自动保存到 `localStorage`，`重置` 恢复初始状态。

## 环境要求

- [Bun](https://bun.sh/) ≥ 1.0（本项目在 **Bun 1.4.2** 上验证通过）
- （可选）Python 3 + Pillow，仅用于重新生成测试图片

项目**零 npm 依赖**，无需 `bun install`。

## 目录结构

```text
maimaiDifficultyTable/
├── index.html                 # 页面结构
├── server.ts                  # Bun 静态开发服务器（含热重载）
├── package.json               # 脚本定义
├── tsconfig.json              # 编辑器/类型提示用
├── src/
│   ├── main.ts                # 前端逻辑（拖拽、渲染、状态）
│   └── style.css              # 样式
├── scripts/
│   └── generate_images.py     # 生成测试 PNG
└── public/
    └── images/                # 测试图片（01.png ~ 14.png）
```

## 本地编译并拉起页面

### 方式一：开发模式（推荐，改动即自动刷新）

```bash
bun run dev
```

然后浏览器打开 <http://localhost:3000>。

`bun run dev` 会：

1. 用 `Bun.Transpiler` 把 `src/main.ts` 实时转译成浏览器可执行的 JS；
2. 提供 `index.html`、`style.css` 和 `public/images/` 下的静态资源；
3. 监听 `src/` 与 `index.html`，文件一变化就通过 SSE 自动刷新浏览器。

### 方式二：先编译再启动（生产式构建）

```bash
bun run build   # 用 bun build 把 src/main.ts 打包压缩到 dist/main.js
bun run start   # 再次 build 后启动服务器（优先提供 dist 产物）
```

或者一步到位：

```bash
bun run start
```

服务器默认监听 **3000** 端口，可用环境变量覆盖（PowerShell）：

```powershell
$env:PORT=8080; bun run dev
```

### 常用命令一览

| 命令 | 说明 |
| --- | --- |
| `bun run dev` | 开发服务器 + 热重载 |
| `bun run build` | 用 `bun build` 编译打包到 `dist/main.js` |
| `bun run start` | 编译并启动服务器 |
| `bun run images` | 用 Python + Pillow 重新生成测试图片 |

## 测试图片

`public/images/` 里已内置 14 张 96×96 的测试 PNG（纯色方块 + 白色数字）。如需重新生成：

```bash
pip install Pillow
bun run images
```

或直接运行 `python scripts/generate_images.py`。图片数量、尺寸、颜色在脚本顶部可调。

## 说明

- 拖拽基于浏览器原生 HTML5 Drag & Drop，建议在桌面浏览器使用。
- 分级结果只存在浏览器本地，关闭页面不丢，但清缓存会重置；如需持久化到服务器，需要后续补充后端接口。
