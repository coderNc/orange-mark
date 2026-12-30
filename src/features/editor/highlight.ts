import { createHighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import light from '@shikijs/themes/github-light'
import dark from '@shikijs/themes/github-dark'
import js from '@shikijs/langs/javascript'
import ts from '@shikijs/langs/typescript'
import rust from '@shikijs/langs/rust'
import python from '@shikijs/langs/python'
import css from '@shikijs/langs/css'
import html from '@shikijs/langs/html'
import json from '@shikijs/langs/json'
import bash from '@shikijs/langs/bash'
import sql from '@shikijs/langs/sql'
import go from '@shikijs/langs/go'
import java from '@shikijs/langs/java'
import yaml from '@shikijs/langs/yaml'
const ready = createHighlighterCore({
  themes: [light, dark],
  langs: [js, ts, rust, python, css, html, json, bash, sql, go, java, yaml],
  engine: createJavaScriptRegexEngine({ forgiving: true }),
})
export async function color(code: HTMLElement, source: string, lang: string) {
  const engine = await ready
  if (!code.isConnected || !engine.getLoadedLanguages().includes(lang)) return
  const { tokens } = engine.codeToTokens(source, {
    lang,
    themes: { light: 'github-light', dark: 'github-dark' },
  })
  const result = document.createDocumentFragment()
  tokens.forEach((line, i) => {
    if (i) result.append('\n')
    for (const token of line) {
      const span = document.createElement('span')
      span.textContent = token.content
      span.style.color = token.htmlStyle?.color ?? token.color ?? ''
      span.style.setProperty('--dark-token', token.htmlStyle?.['--shiki-dark'] ?? 'inherit')
      result.append(span)
    }
  })
  code.replaceChildren(result)
}
