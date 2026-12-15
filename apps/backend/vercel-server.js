const { spawn } = require("node:child_process");
const { request: httpRequest, createServer } = require("node:http");
const path = require("node:path");

const medusaCliPath = require.resolve("@medusajs/cli/cli.js");

class BackendStartupError extends Error {
  constructor(message) {
    super(message);
    this.name = "BackendStartupError";
  }
}

const port = Number(process.env.PORT || 80);
const medusaPort = Number(process.env.MEDUSA_INTERNAL_PORT || 9000);
const medusaServerRoot = path.resolve(__dirname, ".medusa", "server");
let medusaExited = false;

const medusa = spawn(process.execPath, [medusaCliPath, "start"], {
  cwd: medusaServerRoot,
  env: { ...process.env, PORT: String(medusaPort) },
  stdio: "inherit",
});

async function waitForMedusaReady() {
  const deadline = Date.now() + 60_000;
  let lastError;

  while (Date.now() < deadline) {
    if (medusaExited) {
      throw new BackendStartupError("Medusa exited before becoming ready");
    }

    const ready = await new Promise((resolve) => {
      const probe = httpRequest(
        {
          hostname: "127.0.0.1",
          port: medusaPort,
          path: "/health",
          method: "GET",
        },
        (response) => {
          response.resume();
          response.on("end", () => resolve(response.statusCode === 200));
        }
      );

      probe.setTimeout(1_000, () => {
        probe.destroy(new Error("Medusa health check timed out"));
      });
      probe.on("error", (error) => {
        lastError = error;
        resolve(false);
      });
      probe.end();
    });

    if (ready) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new BackendStartupError(
    `Medusa did not become ready within 60 seconds${lastError ? `: ${lastError.message}` : ""}`
  );
}

let medusaReady;
const server = createServer(async (incoming, outgoing) => {
  try {
    await medusaReady;
  } catch {
    outgoing.writeHead(503, { "content-type": "text/plain" });
    outgoing.end("Backend service unavailable");
    return;
  }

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

medusaReady = waitForMedusaReady();
medusaReady.catch((error) => {
  console.error("Medusa readiness check failed:", error);
});

medusa.on("error", (error) => {
  medusaExited = true;
  console.error("Unable to start Medusa:", error);
  server.close(() => {
    process.exitCode = 1;
  });
});

medusa.on("exit", (code, signal) => {
  medusaExited = true;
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

//sa
