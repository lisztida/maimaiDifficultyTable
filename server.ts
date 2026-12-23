// 极简 Bun 静态开发服务器：
//   - 提供 index.html / 各模块 CSS / public 下的静态资源
//   - /main.js 优先使用已构建的 dist/main.js，否则用 Bun.build 实时打包 src/app 下的多模块入口
//   - 开发时通过 SSE 在 src / index.html 变化后自动刷新浏览器

import { join, extname } from "node:path";
import { watch } from "node:fs";

const ROOT = import.meta.dir;
const PORT = Number(process.env.PORT ?? 3000);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
};

const CSS_ROUTES: Record<string, string> = {
  "/app.css": join("src", "app", "app.css"),
  "/tiers.css": join("src", "tiers", "tiers.css"),
  "/pool.css": join("src", "pool", "pool.css"),
};

// ---- 热重载（SSE）----

const reloadClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
let reloadTimer: ReturnType<typeof setTimeout> | undefined;

function scheduleReload(): void {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    const chunk = new TextEncoder().encode("data: reload\n\n");
    for (const controller of reloadClients) {
      try {
        controller.enqueue(chunk);
      } catch {
        reloadClients.delete(controller);
      }
    }
  }, 150);
}

function injectReload(html: string): string {
  const script =
    "<script>(()=>{const es=new EventSource('/__reload');es.onmessage=()=>location.reload();})()</script>";
  return html.replace("</body>", script + "</body>");
}

function watchSources(): void {
  for (const target of [join(ROOT, "src"), join(ROOT, "index.html")]) {
    try {
      watch(target, { recursive: true }, () => scheduleReload());
    } catch {
      // 忽略不存在的监听目标
    }
  }
}

async function serveMainJs(): Promise<Response> {
  const distFile = Bun.file(join(ROOT, "dist", "main.js"));
  if (await distFile.exists()) {
    return new Response(distFile, { headers: { "Content-Type": MIME[".js"] } });
  }
  try {
    const result = await Bun.build({
      entrypoints: [join(ROOT, "src", "app", "main.ts")],
      target: "browser",
    });
    if (!result.success) {
      const message = result.logs.map((log) => log.message).join("\n");
      return new Response(`构建失败：\n${message}`, {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    const js = await result.outputs[0].text();
    return new Response(js, { headers: { "Content-Type": MIME[".js"] } });
  } catch (err) {
    return new Response(`构建异常：${String(err)}`, {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/") pathname = "/index.html";

    if (pathname === "/__reload") {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          reloadClients.add(controller);
          controller.enqueue(new TextEncoder().encode(": connected\n\n"));
        },
        cancel(controller) {
          reloadClients.delete(controller);
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    }

    if (pathname === "/main.js") return serveMainJs();

    if (pathname === "/config.json") {
      const file = Bun.file(join(ROOT, "config.json"));
      if (await file.exists()) {
        return new Response(file, { headers: { "Content-Type": MIME[".json"] } });
      }
      return new Response("Not found", { status: 404 });
    }

    const cssPath = CSS_ROUTES[pathname];
    if (cssPath) {
      const file = Bun.file(join(ROOT, cssPath));
      if (await file.exists()) {
        return new Response(file, { headers: { "Content-Type": MIME[".css"] } });
      }
      return new Response("Not found", { status: 404 });
    }

    if (pathname === "/index.html") {
      const file = Bun.file(join(ROOT, "index.html"));
      if (!(await file.exists())) return new Response("Not found", { status: 404 });
      const html = injectReload(await file.text());
      return new Response(html, { headers: { "Content-Type": MIME[".html"] } });
    }

    if (pathname.startsWith("/images/")) {
      const file = Bun.file(join(ROOT, "public", pathname));
      if (await file.exists()) {
        const type = MIME[extname(pathname).toLowerCase()] ?? "application/octet-stream";
        return new Response(file, { headers: { "Content-Type": type } });
      }
      return new Response("Not found", { status: 404 });
    }

    return new Response("Not found", { status: 404 });
  },
});

watchSources();
console.log(`Tier Maker 页面已启动：http://localhost:${server.port}`);
