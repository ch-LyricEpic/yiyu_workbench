import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

export type ThemeMode = 'light' | 'dark' | 'system'
export type BackgroundScope = 'full' | 'content'
export type AppKind = 'web' | 'app'
export type AppDisplayMode = 'detail' | 'icons'
export type Tone = 'blue' | 'violet' | 'teal' | 'amber' | 'rose' | 'green' | 'neutral'
export type Priority = 'low' | 'normal' | 'high'
export type VideoStatus = 'later' | 'watching' | 'done'
export type VideoPlatform = 'bilibili' | 'youtube' | 'other'

/** 一节课的起止时间，数组顺序就是节次。 */
export interface Period {
  start: string
  end: string
}

export interface AppLink {
  id: string
  name: string
  description: string
  target: string
  kind: AppKind
  category: string
  icon: string
  /** 应用图标图片（data URL 或远程 favicon 地址）；为空时使用 icon 字符。 */
  iconImage?: string
  tone: Tone
  pinned: boolean
  createdAt: string
}

export interface AppFolder {
  id: string
  name: string
  /** 文件夹内应用 id，顺序沿用首页固定应用顺序。 */
  appIds: string[]
}

export interface Course {
  id: string
  name: string
  teacher: string
  location: string
  day: number
  start: number
  end: number
  tone: Tone
  note: string
  /** 上课周次（1 起）。为空表示每周都上；由 URP 导入或手动编辑。 */
  weeks?: number[]
}

export interface Todo {
  id: string
  title: string
  note: string
  done: boolean
  priority: Priority
  due: string
  createdAt: string
  completedAt: string
}

export interface Video {
  id: string
  title: string
  url: string
  platform: VideoPlatform
  duration: string
  status: VideoStatus
  note: string
  /** 压缩后的本地封面 data URL；没有封面时显示平台占位图。 */
  cover?: string
  createdAt: string
}

export interface Countdown {
  id: string
  title: string
  /** 目标日期，YYYY-MM-DD。 */
  date: string
  note: string
  createdAt: string
}

export interface Settings {
  displayName: string
  signature: string
  workspaceName: string
  theme: ThemeMode
  /** 全局界面缩放百分比，90–150。 */
  uiScale: number
  widgetOrder: string[]
  hiddenWidgets: string[]
  /** 每个首页组件占用的栅格宽度；未设置时使用组件默认值。 */
  widgetSpans: Record<string, number>
  showWeekends: boolean
  backgroundImage: string
  backgroundOpacity: number
  /** 背景图显示范围：全屏，或只在侧栏右侧、顶栏下方的内容区。 */
  backgroundScope: BackgroundScope
  /** 背景图焦点位置，0–100（百分比）。 */
  backgroundPositionX: number
  backgroundPositionY: number
  /** 背景图缩放比例，100–200（百分比）；100 为铺满屏幕且不额外放大。 */
  backgroundScale: number
  /** 背景图模糊强度，0–24px。 */
  backgroundBlur: number
  /** 局域网传输保存目录；为空时启动服务前弹窗选择。 */
  lanUploadDirectory: string
  /** 第 1 教学周的周一（YYYY-MM-DD）。为空时不按周过滤。 */
  semesterStart: string
  /** 首页常用应用的顺序（应用 id）；未列出的固定应用排在后面。 */
  pinnedOrder: string[]
  /** 首页常用应用的展示方式：详细卡片或仅图标。 */
  appDisplayMode: AppDisplayMode
  /** 首页常用应用文件夹；同一应用只会出现在一个文件夹里。 */
  appFolders: AppFolder[]
  /** 每天的节次与起止时间，数组顺序即节次。 */
  periods: Period[]
}

export interface WorkspaceData {
  settings: Settings
  apps: AppLink[]
  courses: Course[]
  todos: Todo[]
  videos: Video[]
  countdowns: Countdown[]
}

export interface WidgetProps {
  onNavigate: (to: string) => void
}

export interface WidgetDefinition {
  id: string
  title: string
  description: string
  icon: LucideIcon
  defaultSpan: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12
  /** 允许的最小 / 最大栅格宽度；用于限制设置页的宽度选项。 */
  minSpan?: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12
  maxSpan?: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12
  component: ComponentType<WidgetProps>
}

export interface BackupFile {
  app: 'yiyu-workbench'
  version: 1
  exportedAt: string
  data: WorkspaceData
  /** 扩展组件可以把自己的键值对放在这里，导入导出会自动带上。 */
  records?: Record<string, unknown>
}

export interface LanUploadEvent {
  type: 'uploaded'
  name: string
  size: number
  at: string
}

export interface LanUploadStatus {
  running: boolean
  directory?: string
  url?: string
  ip?: string
  port?: number
  startedAt?: string
  lastUpload?: LanUploadEvent | null
}

export interface BilibiliWatchLaterItem {
  bvid: string
  title: string
  url: string
  duration: string
  owner: string
  /** 主进程压缩后的本地封面 data URL。 */
  cover?: string
}

export interface DesktopBridge {
  isDesktop: true
  platform: string
  version: string
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>
  openPath: (path: string) => Promise<{ ok: boolean; error?: string }>
  pickApplication: () => Promise<string | null>
  /** 解析网页里的 favicon，并以内嵌 data URL 返回。 */
  fetchIcon?: (url: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>
  /** 提取本地文件 / 快捷方式的系统图标。 */
  getFileIcon?: (path: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>
  /** 设置桌面窗口的全局缩放比例（1 = 100%）。 */
  setZoom?: (factor: number) => Promise<{ ok: boolean; error?: string }>
  chooseLanUploadDirectory?: () => Promise<{
    ok: boolean
    canceled?: boolean
    directory?: string
    error?: string
  }>
  startLanUpload?: (options: { directory?: string }) => Promise<{
    ok: boolean
    canceled?: boolean
    directory?: string
    status?: LanUploadStatus
    error?: string
  }>
  stopLanUpload?: () => Promise<{ ok: boolean; status?: LanUploadStatus; error?: string }>
  getLanUploadStatus?: () => Promise<{ ok: boolean; status?: LanUploadStatus; error?: string }>
  onLanUploadEvent?: (callback: (event: LanUploadEvent) => void) => () => void
  fetchBilibiliWatchLater?: (cookie: string) => Promise<{
    ok: boolean
    items?: BilibiliWatchLaterItem[]
    total?: number
    error?: string
  }>
  loginBilibiliWatchLater?: () => Promise<{
    ok: boolean
    canceled?: boolean
    items?: BilibiliWatchLaterItem[]
    total?: number
    error?: string
  }>
}

declare global {
  interface Window {
    yiyuDesktop?: DesktopBridge
    yiyuToast?: (message: string) => void
  }
}
