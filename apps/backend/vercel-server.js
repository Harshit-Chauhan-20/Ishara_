const { spawn } = require("node:child_process");
const { request: httpRequest, createServer } = require("node:http");
const path = require("node:path");

const port = Number(process.env.PORT || 80);
const medusaPort = Number(process.env.MEDUSA_INTERNAL_PORT || 9000);
const repoRoot = path.resolve(__dirname, "../..");

const medusa = spawn("npm", ["run", "--workspace=@dtc/backend", "start"], {
  cwd: repoRoot,
  env: { ...process.env, PORT: String(medusaPort) },
  stdio: "inherit",
});

const server = createServer((incoming, outgoing) => {
  const incomingUrl = new URL(incoming.url || "/", "http://localhost");

  if (/^\/api\/(?:app|admin)(?:\/|$)/.test(incomingUrl.pathname)) {
    outgoing.writeHead(404, { "content-type": "text/plain" });
    outgoing.end("Not found");
    return;
  }

  const upstreamPath = incoming.url?.replace(/^\/api(?=\/|\?|$)/, "") || "/";
  const targetPath = upstreamPath.startsWith("/")
    ? upstreamPath
    : `/${upstreamPath}`;
  const upstream = httpRequest(
    {
      hostname: "127.0.0.1",
      port: medusaPort,
      path: targetPath,
      method: incoming.method,
      headers: incoming.headers,
    },
    (response) => {
      outgoing.writeHead(response.statusCode || 502, response.headers);
      response.pipe(outgoing);
    }
  );

  upstream.on("error", (error) => {
    console.error("Medusa upstream request failed:", error);
    if (!outgoing.headersSent) {
      outgoing.writeHead(502, { "content-type": "text/plain" });
    }
    outgoing.end("Backend service unavailable");
  });

  incoming.on("aborted", () => upstream.destroy());
  incoming.pipe(upstream);
});

medusa.on("error", (error) => {
  console.error("Unable to start Medusa:", error);
  server.close(() => {
    process.exitCode = 1;
  });
});

medusa.on("exit", (code, signal) => {
  if (code !== 0) {
    console.error(
      `Medusa exited with code ${code} (signal: ${signal || "none"})`
    );
  }
  server.close(() => {
    process.exitCode = code || 1;
  });
});

process.on("SIGTERM", () => {
  server.close();
  medusa.kill("SIGTERM");
});

server.listen(port, "0.0.0.0");
