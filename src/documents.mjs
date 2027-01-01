// Read a folder of files into pages, and find the pages that answer a question.
import { readFile, readdir } from "node:fs/promises"
import { extname, join, relative } from "node:path"

const TEXT_PAGE_CHARS = 3000

/** PDF pages are real pages. Text files split on form feeds, or into numbered sections of about 3,000 characters. */
export function splitText(text) {
  if (text.includes("\f")) return text.split("\f")
  const pages = []
  let page = ""
  for (const block of text.split(/\n(?=#{1,6} )|\n\s*\n/)) {
    if (page && page.length + block.length > TEXT_PAGE_CHARS) {
      pages.push(page)
      page = ""
    }
    page += `${page ? "\n\n" : ""}${block}`
  }
  if (page) pages.push(page)
  return pages
}

async function pdfPages(path) {
  const { extractText, getDocumentProxy } = await import("unpdf")
  const pdf = await getDocumentProxy(new Uint8Array(await readFile(path)))
  return (await extractText(pdf, { mergePages: false })).text
}

export async function loadDocuments(folder) {
  const pages = []
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  for (const entry of entries) {
    const type = extname(entry.name).toLowerCase()
    if (!entry.isFile() || ![".pdf", ".md", ".txt"].includes(type)) continue
    const path = join(entry.parentPath, entry.name)
    const file = relative(folder, path)
    const texts = type === ".pdf" ? await pdfPages(path) : splitText(await readFile(path, "utf8"))
    texts.forEach((text, i) => {
      if (text.trim()) pages.push({ file, page: i + 1, text: text.trim() })
    })
    if (!texts.some((text) => text.trim())) console.warn(`${file}: no text found (a scanned PDF needs OCR first)`)
  }
  return pages
}

export const words = (text) => String(text).normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** BM25 keyword ranking. No embeddings, so indexing costs nothing. */
export function search(pages, question, limit = 6) {
  const docs = pages.map((page) => words(page.text))
  const average = docs.reduce((sum, doc) => sum + doc.length, 0) / (docs.length || 1)
  const terms = [...new Set(words(question))]
  const frequency = new Map(terms.map((term) => [term, docs.filter((doc) => doc.includes(term)).length]))
  return pages
    .map((page, i) => {
      let score = 0
      for (const term of terms) {
        const count = docs[i].filter((word) => word === term).length
        if (!count) continue
        const idf = Math.log(1 + (docs.length - frequency.get(term) + 0.5) / (frequency.get(term) + 0.5))
        score += (idf * count * 2.2) / (count + 1.2 * (0.25 + (0.75 * docs[i].length) / average))
      }
      return { ...page, score }
    })
    .filter((page) => page.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}
