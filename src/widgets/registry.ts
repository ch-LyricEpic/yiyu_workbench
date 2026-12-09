import type { Settings, WidgetDefinition } from '../core/types'

type WidgetModule = { definition: WidgetDefinition }

export const WIDGET_SPANS = [4, 6, 12] as const

const modules = import.meta.glob<WidgetModule>('./*/widget.tsx', { eager: true })

export const widgetDefinitions: WidgetDefinition[] = Object.entries(modules)
  .map(([path, module]) => {
    if (!module.definition) {
      throw new Error(`组件 ${path} 缺少 definition 导出`)
    }
    return module.definition
  })
  .sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))

export function getWidget(id: string): WidgetDefinition | undefined {
  return widgetDefinitions.find((widget) => widget.id === id)
}

export function getOrderedWidgets(settings: Settings): WidgetDefinition[] {
  const byId = new Map(widgetDefinitions.map((widget) => [widget.id, widget]))
  const ordered: WidgetDefinition[] = []
  for (const id of settings.widgetOrder) {
    const widget = byId.get(id)
    if (widget) {
      ordered.push(widget)
      byId.delete(id)
    }
  }
  return [...ordered, ...byId.values()]
}

/** 读取组件宽度，并将设置值收敛到该组件允许的范围内。 */
export function resolveWidgetSpan(settings: Settings, widget: WidgetDefinition): number {
  const min = widget.minSpan ?? 4
  const max = widget.maxSpan ?? 12
  const allowed = WIDGET_SPANS.filter((span) => span >= min && span <= max)
  const fallback = allowed.includes(widget.defaultSpan as (typeof WIDGET_SPANS)[number])
    ? widget.defaultSpan
    : (allowed[0] ?? 12)
  const requested = settings.widgetSpans?.[widget.id] ?? fallback
  return allowed.includes(requested as (typeof WIDGET_SPANS)[number]) ? requested : fallback
}
