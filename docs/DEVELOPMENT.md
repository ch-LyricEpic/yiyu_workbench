# 一隅开发文档

本文面向要维护或扩展一隅的开发者，重点说明技术栈、项目结构、数据约定，以及如何自己写一个组件。当前版本为 **0.3.1**。

一隅是一个本地优先的个人工作台：React 前端负责界面与本地数据，Electron 只负责桌面窗口和需要系统权限的能力。没有后端、账号、遥测或云同步。

## 1. 技术栈

| 层 | 技术 | 用途 |
| --- | --- | --- |
| UI | React 18.3 | 函数组件、Hooks |
| 语言 | TypeScript 5.7 | 全项目类型检查 |
| 构建 | Vite 6 | 开发服务器、生产构建、`import.meta.glob` |
| 路由 | React Router 6 | `HashRouter`，兼容 `file://` 桌面加载 |
| 样式 | 原生 CSS + 设计令牌 | 无 Tailwind、CSS-in-JS 或 CSS Modules |
| 图标 | lucide-react | 线性图标 |
| 本地数据 | `localStorage` + `useStoredState` | 无状态库，跨页面同步 |
| 桌面壳 | Electron 33 | 窗口、系统浏览器、本地路径、B 站登录窗口 |
| 进程通信 | `contextBridge` + `ipcRenderer` / `ipcMain` | 渲染进程不直接使用 Node |
| 打包 | electron-builder 25 | Windows x64 NSIS 安装包、便携版 |
| 二维码 | `qrcode` | 局域网传输页面 |
| PWA | Service Worker | 网页版离线增强 |

开发环境建议使用 **Node.js 20 LTS + npm**。仓库使用 npm 的 `package-lock.json`，不要混用其他包管理器生成锁文件。

## 2. 启动与构建

```bash
npm install

# 浏览器开发，默认 http://127.0.0.1:5173
npm run dev

# 只做类型检查
npm run typecheck

# 生产构建，输出 dist/
npm run build

# 构建前端并启动 Electron
npm run desktop:dev

# 只生成未压缩的桌面目录 release/win-unpacked/
npm run desktop:pack

# 构建前端并生成安装包 + 便携版
npm run desktop:dist

# 只生成便携版
npm run desktop:portable
```

`npm run build` 会先执行 `tsc --noEmit`，再执行 Vite 构建。`dist/` 是前端产物，`release/` 是桌面打包产物；两者都不提交。

桌面版加载的是 `release/win-unpacked/resources/dist/index.html`，不是 Vite 开发服务器。修改渲染层代码后，要重新执行 `desktop:dist` 或 `desktop:pack` 才能在桌面包里看到变化。

## 3. 目录结构

```text
src/
├─ main.tsx                 React 入口、全局 CSS、seed、PWA 注册
├─ App.tsx                  HashRouter 与路由表
├─ components/              可复用 UI、弹窗、编辑器、外壳
├─ pages/                   有路由的完整页面
├─ core/
│  ├─ types.ts              全局类型、Settings、DesktopBridge
│  ├─ storage.ts            localStorage 订阅、核心键、备份
│  ├─ desktop.ts            对 window.yiyuDesktop 的前端封装
│  ├─ toast.tsx             全局 toast
│  ├─ date.ts / weeks.ts    日期与教学周
│  ├─ image.ts              背景图处理
│  └─ urp.ts                URP 课表 HTML 解析
├─ data/seed.ts             首次启动的示例数据与默认设置
├─ styles/
│  ├─ tokens.css            颜色、圆角、阴影、动效、布局变量
│  ├─ base.css              基础元素与通用类
│  ├─ shell.css             侧栏、顶栏、应用外壳
│  ├─ dashboard.css         总览页与首页组件网格
│  ├─ pages.css             应用库、课表、待办、稍后看、设置等
│  ├─ widgets.css           首页组件内部样式
│  └─ wallpaper.css         背景图定位与遮罩
└─ widgets/
   ├─ registry.ts           自动发现、排序、宽度解析
   ├─ schedule.ts           课表组件数据辅助
   └─ <widget-id>/widget.tsx

electron/
├─ main.cjs                 主进程、IPC、窗口、B 站登录、局域网服务
├─ preload.cjs              contextBridge 暴露的最小桌面 API
├─ lan-upload-service.cjs   局域网传输 HTTP 服务
├─ lan-upload.html          手机端上传页
└─ package.json             Electron 版本与 electron-builder 配置
```

## 4. 运行时链路

### 网页版

```text
index.html
  → src/main.tsx
  → ensureSeeded()
  → <App />
  → <HashRouter>
  → <AppShell />
  → 页面组件
```

`main.tsx` 负责导入全局 CSS、初始化示例数据和注册 Service Worker。`AppShell` 提供侧栏、顶栏、背景、命令面板和 toast 容器；页面通过 `<Outlet />` 渲染。

使用 `HashRouter` 是因为桌面版从本地文件加载，`file://` 下没有服务端路由回退。新增页面时不要换成 `BrowserRouter`。

### Electron

```text
渲染进程 React
  → window.yiyuDesktop（preload 暴露）
  → ipcRenderer.invoke
  → ipcMain.handle（main.cjs）
```

渲染进程没有 Node 权限。需要打开系统浏览器、选择本地文件、读取系统图标、启动局域网服务或打开 B 站登录窗口时，必须通过 preload 增加一个最小 API，再由主进程实现。

## 5. 数据层

### 5.1 核心数据键

核心键集中在 `src/core/storage.ts` 的 `STORE_KEYS`：

```ts
settings: 'yiyu.settings.v1'
apps: 'yiyu.apps.v1'
courses: 'yiyu.courses.v1'
todos: 'yiyu.todos.v1'
videos: 'yiyu.videos.v1'
countdowns: 'yiyu.countdowns.v1'
```

所有业务键必须以 `yiyu.` 开头。`StoreKey` 的类型是 `` `yiyu.${string}` ``，扩展键不需要修改核心类型。

### 5.2 `useStoredState`

组件读写本地数据统一使用：

```ts
const [items, setItems] = useStoredState<MyItem[]>('yiyu.widget.reading.v1', [])
```

它会：

- 从 `localStorage` 读取 JSON，损坏时回退到 fallback；
- 通过 `useSyncExternalStore` 通知所有订阅者；
- 在同一浏览器的多个标签页之间同步；
- 支持函数式更新：`setItems((current) => ...)`。

约定：

- **不要直接写 `localStorage`**，否则其他页面不会同步刷新。
- 更新数组时返回新数组，不要原地 `push` 或 `splice`。
- `fallback` 只在第一次读取时使用；之后以本地存储为准。
- 扩展组件的键推荐命名为 `yiyu.widget.<widget-id>.v1`。
- 存储失败（隐私模式、配额满）不会让页面崩溃，但数据只保留在内存中。

### 5.3 备份

设置页的导出会包含所有 `yiyu.*` 键：

- 核心键进入 `data.settings/apps/courses/todos/videos/countdowns`；
- 其他扩展键进入 `records`；
- 导入时核心数据经过 `normalizeStored` 归一化，扩展数据原样恢复。

因此普通扩展组件不需要修改备份代码。

### 5.4 新增核心数据

只有需要完整页面、跨组件共享、导出统计的数据才值得进入核心层：

1. 在 `src/core/types.ts` 增加类型；
2. 在 `STORE_KEYS` 增加键；
3. 在 `readWorkspace`、`applyBackup`、`ensureSeeded` 接入；
4. 在 `src/data/seed.ts` 提供默认值；
5. 视情况在 `normalizeStored` 中做边界检查；
6. 更新设置页的数据统计。

小型工具优先使用扩展键，不要为核心层增加无必要的负担。

## 6. 样式系统

### 6.1 设计令牌

`src/styles/tokens.css` 是唯一的颜色和尺寸来源。优先使用：

- 背景：`--bg-base`、`--bg-sidebar`、`--bg-card`、`--bg-subtle`、`--bg-inset`
- 文字：`--label-primary`、`--label-secondary`、`--label-tertiary`、`--label-caption`
- 边框：`--border-l1` 到 `--border-l4`
- 强调：`--accent`、`--accent-soft`、`--success`、`--warning`、`--danger`
- 圆角：`--radius-sm`、`--radius-md`、`--radius-lg`、`--radius-xl`
- 动效：`--duration-fast`、`--duration`、`--ease-out`
- 布局：`--sidebar-width`、`--topbar-height`、`--content-max`

不要写死白色、黑色或固定十六进制颜色。深浅色由 `[data-theme='dark']` 自动覆盖。

### 6.2 复用现有类

写新界面前先检查 `base.css`、`pages.css`、`widgets.css` 中已有的类：

| 类 | 用途 |
| --- | --- |
| `.page` | 页面最大宽度与内边距 |
| `.page-header` / `.page-title` / `.page-subtitle` | 页面标题区 |
| `.card` | 基础卡片 |
| `.btn` / `.btn-primary` / `.btn-secondary` / `.btn-ghost` / `.btn-danger` | 按钮 |
| `.icon-btn` | 图标按钮 |
| `.field` / `.field-label` / `.input` / `.textarea` / `.select` | 表单 |
| `.segmented` / `.chip` / `.switch` | 分段选择、筛选、开关 |
| `.empty-state` | 空状态 |
| `.widget-meta-row` / `.widget-footer-row` / `.widget-quiet-button` | 首页组件内部布局 |
| `.quick-add-row` | 行内快速添加 |

组件自身状态优先用 `data-*` 属性表达，而不是拼接 class：

```tsx
<button data-active={active} data-platform={platform} data-status={status}>
```

现有样式已经大量使用 `data-active`、`data-platform`、`data-status`、`data-priority`。

### 6.3 CSS 文件放哪

- 应用外壳：`shell.css`
- 总览与首页组件网格：`dashboard.css`
- 页面：`pages.css`
- 首页组件内部：`widgets.css`
- 新的独立组件可以有 `widget.css`，在 `widget.tsx` 里 `import './widget.css'`。

Vite 会随组件打包，不需要改 `main.tsx` 的全局 CSS 列表。

### 6.4 响应式

项目已有桌面优先的断点，主要集中在 `1180px`、`1080px`、`900px`、`760px`、`600px`。新组件至少检查：

- 桌面宽屏；
- 窄侧栏 / 小窗口；
- 手机宽度；
- 深色和浅色主题。

首页组件挂在 12 列网格里；普通页面内容宽度由 `.page` 控制。

## 7. 写一个普通组件

普通组件放在 `src/components/`，只通过 props 接收数据和回调，不直接读存储。

```tsx
// src/components/Metric.tsx
interface MetricProps {
  label: string
  value: string
  hint?: string
}

export function Metric({ label, value, hint }: MetricProps) {
  return (
    <div className="metric">
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {hint ? <span className="metric-hint">{hint}</span> : null}
    </div>
  )
}
```

原则：

- props 用明确的 TypeScript 接口；
- 不在组件内部偷偷写全局存储；
- 统一使用设计令牌；
- 交互状态用 `data-*`；
- 需要命令式打开链接时调用 `core/desktop.ts`，不要直接 `window.open`；
- 需要提示时用 `toast()`，不要自己实现浮层。

## 8. 写一个首页组件（Widget）

首页组件是「加一个功能只动一个文件夹」的核心扩展方式。`src/widgets/registry.ts` 会在构建时扫描：

```ts
import.meta.glob<WidgetModule>('./*/widget.tsx', { eager: true })
```

所以只需要新建：

```text
src/widgets/reading/
└─ widget.tsx
```

不需要改 `registry.ts`。注意路径固定为 `src/widgets/<id>/widget.tsx`，且必须导出名为 `definition` 的对象。

### 8.1 最小可运行示例

```tsx
// src/widgets/reading/widget.tsx
import { useState } from 'react'
import { BookOpen, Plus } from 'lucide-react'
import { useStoredState } from '../../core/storage'
import { uid } from '../../core/utils'
import type { WidgetDefinition, WidgetProps } from '../../core/types'

interface ReadingItem {
  id: string
  title: string
  done: boolean
}

const KEY = 'yiyu.widget.reading.v1' as const

function ReadingWidget({ onNavigate }: WidgetProps) {
  const [items, setItems] = useStoredState<ReadingItem[]>(KEY, [])
  const [draft, setDraft] = useState('')

  const add = () => {
    const title = draft.trim()
    if (!title) return
    setItems((current) => [
      { id: uid('reading'), title, done: false },
      ...current,
    ])
    setDraft('')
  }

  const pending = items.filter((item) => !item.done)

  return (
    <>
      <div className="widget-meta-row">
        <span>{pending.length} 本在读</span>
        <span>{items.length} 本记录</span>
      </div>

      <div className="quick-add-row">
        <Plus size={13} strokeWidth={2} />
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') add()
          }}
          placeholder="添加一本想读的书…"
          aria-label="添加在读的书"
        />
      </div>

      {pending.length === 0 ? (
        <div className="widget-empty">
          <BookOpen size={22} strokeWidth={1.6} />
          <div>还没有在读的书。先放一本进来。</div>
        </div>
      ) : (
        <ul className="todo-widget-list">
          {pending.slice(0, 4).map((item) => (
            <li className="todo-widget-row" key={item.id}>
              <span className="todo-widget-title">{item.title}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="widget-footer-row">
        <button
          type="button"
          className="widget-quiet-button"
          onClick={() => onNavigate('/settings')}
        >
          管理
        </button>
      </div>
    </>
  )
}

export const definition: WidgetDefinition = {
  id: 'reading',
  title: '在读',
  description: '这周想读完的书',
  icon: BookOpen,
  defaultSpan: 4,
  minSpan: 4,
  maxSpan: 12,
  component: ReadingWidget,
}
```

保存后 Vite 会自动发现它，出现在：

- 总览页的首页组件网格；
- 设置 → 首页组件，可拖动排序、设置宽度、显示/隐藏。

### 8.2 `definition` 字段

| 字段 | 说明 |
| --- | --- |
| `id` | 稳定唯一 ID。会进入 `settings.widgetOrder` 和 `settings.hiddenWidgets`，发布后不要改 |
| `title` | 设置页显示名，也是 `aria-label` 基础 |
| `description` | 设置页说明 |
| `icon` | 任意 lucide 图标组件 |
| `defaultSpan` | 默认栅格宽度，推荐 4 / 6 / 12 |
| `minSpan` | 可选。设置页允许的最小宽度 |
| `maxSpan` | 可选。设置页允许的最大宽度 |
| `component` | 组件本身，接收 `WidgetProps` |

### 8.3 组件外壳与宽度

`DashboardPage` 用 `WidgetFrame` 包住每个组件：

- 标题、图标、标题右侧的「查看全部」由 `WidgetFrame` 提供；
- `WidgetFrame` 读取 `resolveWidgetSpan(settings, widget)` 得到实际宽度；
- 你的组件只需要返回 `widget-body` 内部内容，不要再包一层卡片或标题；
- 需要跳转时使用 `onNavigate('/path')`。

宽度规则：

- 网格是 12 列；
- 设置页只提供 `1/3`（4 列）、`1/2`（6 列）、`整行`（12 列）；
- 每行最多三个组件；
- 默认 `defaultSpan: 4`；
- 需要至少半行时设置 `minSpan: 6`；
- 需要独占整行时同时设置 `minSpan: 12`、`maxSpan: 12`（倒数日组件就是这么做的）。

### 8.4 数据与生命周期

- 首页组件的数据用 `useStoredState`，键使用 `yiyu.widget.<id>.v1`。
- 不要依赖组件挂载顺序；多个组件可能同时订阅同一份数据。
- 首屏不要做昂贵计算；大数据用 `useMemo`。
- 需要时间刷新时用 `useNow`，不要每个组件各起一个不一致的定时器。
- 表单输入用局部 `useState`，提交后才写存储。
- 用户可见的成功/失败提示用 `toast()`。

### 8.5 专属页面

如果组件需要完整页面：

1. 新建 `src/pages/ReadingPage.tsx`，外层使用 `<div className="page">` 和 `<PageHeader />`；
2. 在 `src/App.tsx` 增加 `<Route path="reading" element={<ReadingPage />} />`；
3. 在 `src/components/Sidebar.tsx` 增加导航项；
4. 在 `src/components/CommandPalette.tsx` 的 `pages` 数组增加入口；
5. 如果希望组件右上角「查看全部」跳到该页面，在 `src/pages/DashboardPage.tsx` 的 `WIDGET_ROUTES` 增加 `reading: '/reading'`；
6. 在组件里使用 `onNavigate('/reading')`。

页面路由使用 `HashRouter` 的路径写法，不要带 `#`。

### 8.6 首页组件的样式

优先复用 `widgets.css` 的类。如果样式较多：

```text
src/widgets/reading/
├─ widget.tsx
└─ widget.css
```

```ts
import './widget.css'
```

颜色仍使用 `tokens.css` 变量；不要写固定白底，否则深色主题会失效。

## 9. 写一个弹窗表单

需要新增/编辑数据时，优先用现有的 `Modal`：

```tsx
import { useState } from 'react'
import { Modal } from './Modal'

interface ReadingEditorProps {
  open: boolean
  onClose: () => void
  onSave: (title: string) => void
}

export function ReadingEditor({ open, onClose, onSave }: ReadingEditorProps) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')

  const submit = () => {
    if (!title.trim()) {
      setError('请填写书名。')
      return
    }
    onSave(title.trim())
    setTitle('')
    setError('')
    onClose()
  }

  return (
    <Modal
      open={open}
      title="添加在读"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={submit}>
            保存
          </button>
        </>
      }
    >
      <div className="field">
        <label className="field-label" htmlFor="reading-title">
          书名
        </label>
        <input
          id="reading-title"
          className="input"
          data-autofocus
          value={title}
          onChange={(event) => {
            setTitle(event.target.value)
            if (error) setError('')
          }}
        />
      </div>
      {error ? <p className="form-error">{error}</p> : null}
    </Modal>
  )
}
```

`Modal` 已经处理：

- 渲染到 `document.body`；
- `Esc` 关闭；
- 点击遮罩关闭；
- 焦点陷阱；
- 打开时锁定页面滚动；
- `data-autofocus` 自动聚焦。

不要再包一层自己的遮罩，也不要把弹窗放在 `overflow: hidden` 的容器里。

## 10. 写一个完整页面

页面组件放在 `src/pages/`，典型结构：

```tsx
import { Plus } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'

export function ReadingPage() {
  return (
    <div className="page">
      <PageHeader
        eyebrow="Reading"
        title="在读"
        subtitle="把正在读的书放在一个安静的地方。"
        actions={
          <button type="button" className="btn btn-primary">
            <Plus size={14} strokeWidth={2} />
            添加
          </button>
        }
      />
      {/* 页面内容 */}
    </div>
  )
}
```

然后修改 `src/App.tsx` 的路由。需要出现在侧栏或快速搜索时，再改对应入口。

## 11. 扩展 Electron 能力

渲染层只能使用 `preload.cjs` 主动暴露的方法。新增一个桌面能力需要四处同步：

### 1）主进程实现

```js
// electron/main.cjs
ipcMain.handle('demo:ping', (_event, value) => {
  if (typeof value !== 'string') {
    return { ok: false, error: '参数无效。' }
  }
  return { ok: true, value }
})
```

### 2）preload 暴露

```js
// electron/preload.cjs
ping: (value) => ipcRenderer.invoke('demo:ping', value),
```

### 3）类型声明

```ts
// src/core/types.ts
ping?: (value: string) => Promise<{ ok: boolean; value?: string; error?: string }>
```

### 4）前端封装

```ts
// src/core/desktop.ts
export async function ping(value: string): Promise<string | null> {
  const bridge = window.yiyuDesktop
  if (!bridge?.ping) return null
  const result = await bridge.ping(value)
  return result.ok ? (result.value ?? null) : null
}
```

约定：

- 所有方法都是**可选**的，网页版没有 `window.yiyuDesktop`；
- 调用前先判断 `bridge?.method`；
- 主进程必须校验 URL 协议、绝对路径、参数类型和大小；
- 不要从渲染进程传任意文件路径去执行；
- 不要把 Node API 直接暴露到页面；
- 新 API 的方法名、返回值结构同时更新 `DesktopBridge`。

## 12. 质量检查清单

提交前至少执行：

```bash
npm run typecheck
npm run build
```

再人工检查：

- [ ] 深色 / 浅色主题都正常；
- [ ] 小窗口和手机宽度不横向溢出；
- [ ] 空数据、损坏数据、首次启动都不崩溃；
- [ ] 刷新后数据还在；
- [ ] 导出备份包含新键；
- [ ] 首页组件能在设置里显示、隐藏、拖动排序和改宽度；
- [ ] 弹窗可以用 `Esc`、遮罩、关闭按钮关闭；
- [ ] 键盘可以操作主要按钮和输入框；
- [ ] 没有写死颜色、没有直接 `localStorage`、没有直接 Node API。

目前没有单元测试或 ESLint，`tsc` + `vite build` 是主要自动化门禁。涉及桌面主进程改动时，还要执行：

```bash
node --check electron/main.cjs
node --check electron/preload.cjs
```

并重新打包验证。

## 13. 发布流程

当前版本号同时存在于：

- 根目录 `package.json`
- `electron/package.json`
- 两个 `package-lock.json`
- `src/pages/SettingsPage.tsx` 的版本说明

发布新版本时：

1. 同步上述版本号；
2. 更新 README / 文档中的版本说明（如有）；
3. 执行 `npm run typecheck`；
4. 执行 `npm run build`；
5. 执行 `npm run desktop:dist`；
6. 校验 `release/` 中的文件名、文件版本、文件描述和 SHA-256；
7. 把安装包、便携版和 `SHA256SUMS.txt` 一起交付。

当前 Windows 构建没有配置代码签名，SmartScreen 可能提示未知发布者。

## 14. 常见问题

**组件不出现在首页**

确认文件路径是 `src/widgets/<id>/widget.tsx`，并且有 `export const definition: WidgetDefinition = ...`。`import.meta.glob` 只扫描这一层，不能放到更深目录。

**设置里没有宽度选项**

检查 `minSpan` / `maxSpan` 是否把所有可选宽度排除了。设置页只提供 4 / 6 / 12，超出范围的 `defaultSpan` 会回退。

**改了组件但桌面版没变化**

桌面版加载打包后的 `resources/dist`，需要重新执行 `npm run desktop:dist` 或 `pack`。

**跨页面数据不同步**

不要直接写 `localStorage`。统一使用 `useStoredState` 和同一个键。

**桌面 API 在浏览器里报错**

所有 `window.yiyuDesktop` 方法都是可选的，先判断是否存在，网页版要有降级路径。

**样式只在一个主题下正常**

把颜色换成 `tokens.css` 里的变量，不要使用固定的 `#fff` / `#000`。

## 15. 相关文档

- [扩展指南](EXTENDING.md)：首页组件的最小扩展流程
- [设计说明](DESIGN.md)：视觉令牌与布局原则
- [桌面分发](DESKTOP.md)：Electron 打包、数据位置和安全约定
- [URP 导入](URP-IMPORT.md)：教务系统 HTML 解析
- [Electron README](../electron/README.md)：桌面壳与 IPC 列表
