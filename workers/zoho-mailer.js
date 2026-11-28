import { connect } from "cloudflare:sockets";

const enc = new TextEncoder();
const dec = new TextDecoder();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function safeHeader(value) {
  return String(value ?? "").replace(/[\r\n]/g, " ").trim();
}

function encodedSubject(value) {
  const bytes = enc.encode(safeHeader(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return "=?UTF-8?B?" + btoa(binary) + "?=";
}

function base64(value) {
  return btoa(unescape(encodeURIComponent(value)));
}

class SMTP {
  constructor(socket) {
    this.socket = socket;
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
    this.buffer = "";
  }
  async command(value, expected) {
    await this.writer.write(enc.encode(value + "\r\n"));
    const reply = await this.reply();
    if (!expected.includes(Number(reply.slice(0, 3)))) {
      throw new Error("SMTP " + reply.slice(0, 300));
    }
    return reply;
  }
  async reply() {
    let lines = [];
    while (true) {
      let end = this.buffer.indexOf("\r\n");
      while (end < 0) {
        const { value, done } = await this.reader.read();
        if (done) throw new Error("SMTP connection closed");
        this.buffer += dec.decode(value, { stream: true });
        end = this.buffer.indexOf("\r\n");
      }
      const line = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 2);
      lines.push(line);
      if (/^\d{3} /.test(line)) return lines.join("\n");
      if (lines.length > 30) throw new Error("Invalid SMTP response");
    }
  }
  async close() {
    try { await this.writer.close(); } catch {}
    try { await this.reader.cancel(); } catch {}
    try { this.socket.close(); } catch {}
  }
}

async function sendZoho({ from, password, to, subject, text }) {
  let socket = connect({ hostname: "smtp.zoho.com", port: 587 }, { secureTransport: "starttls" });
  let smtp = new SMTP(socket);
  try {
    let greeting = await smtp.reply();
    if (!greeting.startsWith("220")) throw new Error("SMTP greeting failed");
    await smtp.command("EHLO ig1-153.pages.dev", [250]);
    await smtp.command("STARTTLS", [220]);
    smtp.reader.releaseLock();
    smtp.writer.releaseLock();
    socket = socket.startTls();
    smtp = new SMTP(socket);
    await smtp.command("EHLO ig1-153.pages.dev", [250]);
    await smtp.command("AUTH LOGIN", [334]);
    await smtp.command(base64(from), [334]);
    await smtp.command(base64(password), [235]);
    await smtp.command("MAIL FROM:<" + from + ">", [250]);
    await smtp.command("RCPT TO:<" + to + ">", [250, 251]);
    await smtp.command("DATA", [354]);
    const body = String(text ?? "").replace(/\r?\n/g, "\r\n").split("\r\n").map(line => line.startsWith(".") ? "." + line : line).join("\r\n");
    const message = [
      "From: Ig1 <" + from + ">",
      "To: " + to,
      "Subject: " + encodedSubject(subject),
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      body,
      ".",
      "",
    ].join("\r\n");
    await smtp.writer.write(enc.encode(message));
    const accepted = await smtp.reply();
    if (!accepted.startsWith("250")) throw new Error("SMTP message rejected");
    await smtp.command("QUIT", [221]);
    return true;
  } finally {
    await smtp.close();
  }
}

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (!env.BRIDGE_TOKEN || request.headers.get("authorization") !== "Bearer " + env.BRIDGE_TOKEN) {
      return json({ error: "Unauthorized" }, 401);
    }
    let data;
    try { data = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const from = safeHeader(data.from);
    const to = safeHeader(data.to);
    const password = String(data.password ?? "");
    const subject = safeHeader(data.subject);
    const text = String(data.text ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !password || !subject || !text) {
      return json({ error: "Missing or invalid mail fields" }, 400);
    }
    if (password.length > 256 || text.length > 20000 || subject.length > 200) {
      return json({ error: "Mail payload too large" }, 413);
    }
    try {
      await sendZoho({ from, password, to, subject, text });
      return json({ ok: true });
    } catch (error) {
      return json({ ok: false, error: String(error?.message ?? "SMTP send failed").slice(0, 300) }, 502);
    }
  },
};
