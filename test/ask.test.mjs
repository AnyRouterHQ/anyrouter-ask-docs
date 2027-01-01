import assert from "node:assert/strict"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { ask, NOT_FOUND } from "../src/ask.mjs"
import { loadDocuments, search, splitText } from "../src/documents.mjs"
import { createApp } from "../src/server.mjs"

const pages = await loadDocuments(new URL("../docs", import.meta.url).pathname)
const stub = (t, reply) => t.mock.method(globalThis, "fetch", async () => Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] }))

test("the sample handbook keeps page numbers", () => {
  assert.deepEqual(pages.map((p) => p.page), [1, 2, 3])
  assert.equal(search(pages, "annual leave days for new staff")[0].page, 2)
})

test("long text without page breaks is split into sections", () => {
  assert.ok(splitText(Array(20).fill("word ".repeat(200)).join("\n\n")).length > 1)
})

test("an answer comes with the page it used", async (t) => {
  stub(t, { found: true, answer: "12 days a year.", used: [2] })
  const result = await ask(pages, "How many leave days do new staff get?", { apiKey: "k" })
  assert.equal(result.answer, "12 days a year.")
  assert.deepEqual([result.sources[0].file, result.sources[0].page], ["handbook.md", 2])
})

test("an answer with no real source is not shown", async (t) => {
  stub(t, { found: true, answer: "30 days.", used: [99] })
  assert.deepEqual(await ask(pages, "leave?", { apiKey: "k" }), { answer: NOT_FOUND, sources: [] })
})

test("the file route only serves loaded documents", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "docs-"))
  await writeFile(join(folder, "a.txt"), "hello")
  await writeFile(join(folder, ".env"), "SECRET=1")
  const app = createApp({ pages: await loadDocuments(folder), folder })
  await new Promise((done) => app.listen(0, "127.0.0.1", done))
  t.after(() => app.close())
  const base = `http://127.0.0.1:${app.address().port}/file?name=`
  assert.equal((await fetch(`${base}a.txt`)).status, 200)
  assert.equal((await fetch(`${base}.env`)).status, 404)
  assert.equal((await fetch(`${base}..%2Fpackage.json`)).status, 404)
})
