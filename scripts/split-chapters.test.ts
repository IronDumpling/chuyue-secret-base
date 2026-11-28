import { describe, it, expect } from 'vitest'
import { splitBody } from './split-chapters'

describe('splitBody', () => {
  it('splits at level-1 headings, numbering chapters from 01', () => {
    const { prologue, chapters } = splitBody('# 1\n\n第一章\n\n# 2\n\n第二章\n', { level: 1, labelIsTitle: false })
    expect(prologue).toBe('')
    expect(chapters).toEqual([
      { order: '01', title: '1', body: '第一章' },
      { order: '02', title: '2', body: '第二章' },
    ])
  })

  it('keeps the text before the first chapter as the prologue, dropping an empty parent heading', () => {
    const body = '# 出场人物\n\n粉先生\n\n# 剧情\n\n## 第一幕 粉先生的口供\n\n### 第一场 小黑屋\n\n台词\n\n## 第二幕 黑先生的口供\n\n台词二'
    const { prologue, chapters } = splitBody(body, { level: 2, labelIsTitle: false })
    expect(prologue).toBe('# 出场人物\n\n粉先生')
    expect(chapters[0]).toEqual({ order: '01', label: '第一幕', title: '粉先生的口供', body: '## 第一场 小黑屋\n\n台词' })
    expect(chapters[1]).toMatchObject({ label: '第二幕', title: '黑先生的口供' })
  })

  it('splits only at headings matching --match, keeping the other ones as text', () => {
    const body = '# 出场人物\n\n## 主要角色\n\n粉先生\n\n# 剧情\n\n## 第一幕 口供\n\n### 第一场\n\n台词\n\n## 第二幕 口供二\n\nb'
    const { prologue, chapters } = splitBody(body, { level: 2, match: /^第.幕/, labelIsTitle: false })
    expect(prologue).toBe('# 出场人物\n\n## 主要角色\n\n粉先生')
    expect(chapters.map(c => c.label)).toEqual(['第一幕', '第二幕'])
    expect(chapters[0].body).toBe('## 第一场\n\n台词')
  })

  it('can use the whole heading as the tab text', () => {
    const { chapters } = splitBody('# 2008年\n\na\n\n# 2016年\n\nb', { level: 1, labelIsTitle: true })
    expect(chapters.map(c => [c.label, c.title])).toEqual([
      ['2008年', '2008年'],
      ['2016年', '2016年'],
    ])
  })

  it('ignores headings inside code fences', () => {
    const { chapters } = splitBody('# A\n\n```\n# not a chapter\n```\n\n# B\n\nb', { level: 1, labelIsTitle: false })
    expect(chapters).toHaveLength(2)
    expect(chapters[0].body).toContain('# not a chapter')
  })
})
