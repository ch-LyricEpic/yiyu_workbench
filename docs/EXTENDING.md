# 扩展指南

一隅的核心目标是：**加一个功能，只动一个文件夹。**

更完整的技术栈、数据约定和组件写法见 [开发文档](DEVELOPMENT.md)。

## 1. 自动发现的组件

`src/widgets/registry.ts` 会在构建时扫描：

```ts
const modules = import.meta.glob<WidgetModule>('./*/widget.tsx', { eager: true })
```

因此新增组件只需要：

```text
src/widgets/reading/
└─ widget.tsx
```

`widget.tsx` 必须导出名为 `definition` 的对象，并包含一个 React 组件。

## 2. 最小示例

```tsx
// src/widgets/reading/widget.tsx
import { useState } from 'react'
import { BookOpen, Plus } from 'lucide-react'
import { useStoredState } from '../../core/storage'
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
    if (!draft.trim()) return
    setItems((current) => [
      ...current,
      { id: crypto.randomUUID(), title: draft.trim(), done: false },
    ])
    setDraft('')
  }

  return (
    <>
      <div className="quick-add-row">
        <Plus size={13} />
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && add()}
          placeholder="本书…"
        />
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.id}>{item.title}</li>
        ))}
      </ul>
      <button type="button" className="widget-quiet-button" onClick={() => onNavigate('/settings')}>
        管理
      </button>
    </>
  )
}

export const definition: WidgetDefinition = {
  id: 'reading',
  title: '在读',
  description: '这周想读完的书',
  icon: BookOpen,
  defaultSpan: 4,
  component: ReadingWidget,
}
```

重新运行 `npm run dev`，它会自动出现在：

- 总览页的组件网格；
- 设置 → 首页组件（可显示/隐藏、拖动排序、分配 1/3、1/2 或整行宽度）；
- 命令面板暂时不会自动加入组件入口（组件在首页直接可见）。

## 3. 数据约定

### 使用 `useStoredState`，不要直接写 `localStorage`

```ts
const [data, setData] = useStoredState<MyType[]>('yiyu.widget.reading.v1', [])
```

它会：

- 给所有订阅者同步更新（总览和详情页可以共用同一份数据）；
- 跨标签页同步；
- 对缺失 / 损坏的 JSON 做兜底；
- 保持 React 渲染一致。

### 命名空间

所有业务键以 `yiyu.` 开头。扩展组件推荐使用：

```text
yiyu.widget.<widget-id>.v1
```

`UseStoredState` 的键类型是 `` `yiyu.${string}` ``，所以新键无需修改核心类型。

### 备份会自动包含扩展数据

`exportWorkspace()` 会扫描所有 `yiyu.*` 键，把不属于核心数据的键放入 `records`：

```json
{
  "app": "yiyu-workbench",
  "version": 1,
  "data": { "settings": {}, "apps": [], "courses": [], "todos": [], "videos": [] },
  "records": {
    "yiyu.widget.reading.v1": [{ "id": "…", "title": "…" }]
  }
}
```

导入时也会自动恢复。**因此扩展数据不需要改备份代码。**

## 4. 样式

优先复用：

- 设计令牌：`src/styles/tokens.css` 中的 `--label-*`、`--bg-*`、`--border-*`、`--radius-*`；
- 组件样式：`src/styles/widgets.css` 中的 `.widget-meta-row`、`.quick-add-row`、`.widget-footer-row`、`.widget-quiet-button`、`.empty-state` 等。

更大的组件可以新建 `src/widgets/reading/widget.css` 并直接在 `widget.tsx` 里：

```ts
import './widget.css'
```

Vite 会随组件一起打包。不要使用固定白色 / 黑色，使用令牌以自动支持深浅色。

## 5. 添加完整页面

如果组件需要独立页面：

1. 新建 `src/pages/ReadingPage.tsx`；
2. 在 `src/App.tsx` 添加 `<Route path="reading" element={<ReadingPage />} />`；
3. 在 `src/components/Sidebar.tsx` 增加导航项；
4. 在 `src/components/CommandPalette.tsx` 增加页面入口；
5. 组件里通过 `onNavigate('/reading')` 跳转。

这是唯一需要改动多个文件的情况，因为「页面」属于应用外壳，而「组件」属于插件层。

## 6. 新增核心数据模块

只有需要在总览之外提供完整 CRUD 的数据，才建议走核心层：

1. 在 `src/core/types.ts` 增加类型；
2. 在 `src/core/storage.ts` 的 `STORE_KEYS` 增加键，并在 `readWorkspace`、`applyBackup` 中接入；
3. 在 `src/data/seed.ts` 增加示例数据；
4. 在设置页的数据统计中增加指标（可选）。

普通小工具不需要这样做——使用扩展键即可。

## 7. 验收清单

```bash
npm run typecheck
npm run build
```

- [ ] 总览页出现新组件，宽度在移动端自动变成整行；
- [ ] 设置页可以隐藏、拖动排序和分配宽度；
- [ ] 修改数据后切到其他页面再回来，数据仍在；
- [ ] 导出备份中包含 `yiyu.widget.*` 键；
- [ ] 清空数据后组件不会崩溃；
- [ ] 深浅色下都使用令牌。
