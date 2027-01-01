import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { join, resolve, sep } from "node:path"
import { pathToFileURL } from "node:url"
import { ask } from "./ask.mjs"
import { loadDocuments } from "./documents.mjs"
import { rateLimiter, readBody, send } from "./http.mjs"

const PUBLIC = new URL("../public/", import.meta.url)

export function createApp({ pages, folder, options }) {
  const allow = rateLimiter(20)
  const files = new Set(pages.map((page) => page.file))
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost")
      if (request.method === "GET" && url.pathname === "/") return send(response, 200, await readFile(new URL("index.html", PUBLIC)), "text/html; charset=utf-8")
      if (request.method === "GET" && url.pathname === "/page.css") return send(response, 200, await readFile(new URL("page.css", PUBLIC)), "text/css")
      if (request.method === "GET" && url.pathname === "/file") {
        const name = url.searchParams.get("name")
        const path = resolve(join(folder, String(name)))
        if (!files.has(name) || !path.startsWith(resolve(folder) + sep)) return send(response, 404, { error: "not found" })
        return send(response, 200, await readFile(path), name.endsWith(".pdf") ? "application/pdf" : "text/plain; charset=utf-8")
      }
      if (request.method === "POST" && url.pathname === "/ask") {
        // The JSON content type forces a CORS preflight, so other websites cannot spend your key.
        if (!request.headers["content-type"]?.startsWith("application/json")) return send(response, 415, { error: "send JSON" })
        if (!allow(request.socket.remoteAddress)) return send(response, 429, { error: "too many questions, try again in a minute" })
        const question = String(JSON.parse(await readBody(request)).question ?? "").trim().slice(0, 1000)
        if (!question) return send(response, 400, { error: "question is required" })
        return send(response, 200, await ask(pages, question, options))
      }
      send(response, 404, { error: "not found" })
    } catch (error) {
      console.error(error.message)
      send(response, error.status ?? 500, { error: error.message })
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = resolve(process.env.DOCS_DIR || "docs")
  const pages = await loadDocuments(folder)
  const question = process.argv.slice(2).join(" ")
  if (question) {
    const { answer, sources } = await ask(pages, question)
    console.log(answer)
    for (const source of sources) console.log(`Source: ${source.file}, page ${source.page}`)
  } else {
    const port = Number(process.env.PORT || 3000)
    createApp({ pages, folder }).listen(port, process.env.HOST || "127.0.0.1", () => console.log(`${pages.length} pages loaded from ${folder}\nhttp://localhost:${port}`))
  }
}
