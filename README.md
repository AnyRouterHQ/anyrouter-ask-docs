# Ask your documents

> Answers from your files and shows the page it used.

A small app that reads your PDFs and text files, answers questions through
[AnyRouter](https://anyrouter.dev/?utm_source=github&utm_medium=readme&utm_campaign=anyrouter-ask-docs), and shows which page each answer came from.

```
How many leave days do new staff get?
12 days a year.
Source: handbook.md, page 2
```

## Run

Needs Node.js 22.13 or newer.

```bash
npm install
cp .env.example .env      # add your AnyRouter key
npm start                 # web page at http://localhost:3000
npm run ask -- "How many leave days do new staff get?"
```

Replace the sample `docs/handbook.md` with your own `.pdf`, `.md` or `.txt` files
(or set `DOCS_DIR`), then restart.

## How it works

1. Each PDF page is one page. A text file splits at form feeds, or into sections of about 3,000 characters, numbered as pages.
2. A small document set goes to the model whole. A larger one is ranked by keyword (BM25) and only the best six pages are sent.
3. The model must name the passages it used. An answer that names none is replaced by "I could not find that".

## Limits

- Scanned PDFs have no text to read. Run OCR on them first.
- With a large document set, search is by keyword: ask in the same language as the files.
- A cited page shows where to check. It does not prove the model read it correctly.
- The server listens on your machine only and has no login. Put it behind your own sign-in before you set `HOST=0.0.0.0`.
- Your text is sent to the model provider that AnyRouter routes to. For private files, pick a provider you trust with `ANYROUTER_MODEL` or your own key.

## Model

The default is `z-ai/glm-4.6v-flash`, a free model on AnyRouter. Set `ANYROUTER_MODEL` to use another. Free models have daily limits and may keep what you send.

## Test

```bash
npm test
```

MIT license.
