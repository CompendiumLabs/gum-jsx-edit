import { available, Evaluator, make_request, render_element } from '@gum-jsx/core'
import type { Size, TextRenderMode } from '@gum-jsx/core'
import * as math from '@gum-jsx/math'
import * as maps from '@gum-jsx/maps'
import * as net from '@gum-jsx/net'
import { loadTextFonts } from './fonts'

const DEFAULT_CANVAS: Size = Object.freeze({ width: 640, height: 480 })
const evaluator = new Evaluator({ scope: { ...math, ...maps, ...net } })
const fonts = math.createMathFonts()
let fontsReady: Promise<void> | undefined

function loadFonts(): Promise<void> {
  // Share concurrent loads, but allow a later render to retry a failed fetch.
  return fontsReady ??= fonts.load().catch(error => { fontsReady = undefined; throw error })
}

type RenderOptions = {
  idPrefix?: string
  name?: string
  background?: string
  canvas?: Size
  textMode?: TextRenderMode
}

// Sources that return a plain value show it as text: strings verbatim, the rest as JSON.
export type RenderResult =
  | { kind: 'svg'; svg: string }
  | { kind: 'value'; text: string }

function formatValue(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2) ?? String(value)
}

export async function renderGum(source: string, {
  idPrefix = 'gum-edit',
  name = 'editor.jsx',
  background,
  canvas = DEFAULT_CANVAS,
  textMode = 'live',
}: RenderOptions = {}): Promise<RenderResult> {
  await loadFonts()

  const value = evaluator.evaluate(source, { name })
  const result = render_element(value, {
    request: make_request({ width: available(canvas.width), height: available(canvas.height) }),
    defaults: { theme: 'light' },
    id_prefix: idPrefix,
    background,
    fonts,
    text_mode: textMode,
  })
  if (result.kind === 'value') return { kind: 'value', text: formatValue(result.value) }
  const pages = result.kind === 'document' ? result.pages : [result]
  await Promise.all(pages.map(page => loadTextFonts(fonts, page.fragment)))
  return { kind: 'svg', svg: pages.map(page => page.svg).join('\n') }
}
