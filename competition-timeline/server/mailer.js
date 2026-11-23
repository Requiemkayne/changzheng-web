/**
 * 极简 SMTP 发信（零依赖，只用 node:net / node:tls）
 *
 * 为什么自己写：本项目约定零第三方依赖（不引 nodemailer）。
 * 两种接法：
 *   · SMTP_SECURE=1 → 直连 TLS（SMTPS，常见 465）
 *   · 否则          → 明文连（常见 25 / 587）；服务器宣告 STARTTLS 时暂不升级
 *                     （校内中继一般允许明文，真需要 TLS 就把 SECURE 打开换端口）
 *
 * 全部配置走环境变量；没配 SMTP_HOST 视为「邮局未启用」，
 * 调用方据此只入队不发信，不会因为缺配置让留言审核流程失败。
 *
 *   SMTP_HOST / SMTP_PORT / SMTP_SECURE / SMTP_USER / SMTP_PASS
 *   SMTP_FROM / SMTP_FROMNAME / SMTP_TIMEOUT(ms)
 */
'use strict'

const net = require('node:net')
const tls = require('node:tls')

const HOST = String(process.env.SMTP_HOST || '').trim()
const SECURE = String(process.env.SMTP_SECURE || '') === '1'
const PORT = Number(process.env.SMTP_PORT || (SECURE ? 465 : 25))
const USER = String(process.env.SMTP_USER || '').trim()
const PASS = String(process.env.SMTP_PASS || '')
const FROM = String(process.env.SMTP_FROM || USER || 'no-reply@localhost').trim()
const FROM_NAME = String(process.env.SMTP_FROMNAME || '长征网站').trim()
const TIMEOUT = Number(process.env.SMTP_TIMEOUT || 15000)

function enabled() {
  return !!HOST
}

function status() {
  return { enabled: enabled(), host: HOST, port: PORT, secure: SECURE, from: FROM }
}

/** RFC 2047 编码中文标题 */
function encodeHeader(s) {
  const str = String(s || '')
  if (!/[^\x20-\x7e]/.test(str)) return str
  return '=?UTF-8?B?' + Buffer.from(str, 'utf8').toString('base64') + '=?='
}

/** DATA 阶段：以 . 开头的行要补一个点 */
function escapeBody(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => (line.charAt(0) === '.' ? '.' + line : line))
    .join('\r\n')
}

function buildMessage({ to, subject, text }) {
  const head = [
    'From: ' + encodeHeader(FROM_NAME) + ' <' + FROM + '>',
    'To: <' + to + '>',
    'Subject: ' + encodeHeader(subject),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'Date: ' + new Date().toUTCString(),
    'Message-ID: <' + Date.now() + '.' + Math.random().toString(36).slice(2) + '@' + (HOST || 'localhost') + '>'
  ].join('\r\n')
  return head + '\r\n\r\n' + escapeBody(text) + '\r\n'
}

/** 把一个 socket 包成「发一条命令、等一个应答」的对话器 */
function makeTalker(sock) {
  let buf = ''
  const waiters = []

  sock.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    // SMTP 应答：多行时前缀是 "250-"，最后一行是 "250 "
    let idx
    while ((idx = buf.search(/\r?\n/)) >= 0) {
      const line = buf.slice(0, idx)
      buf = buf.slice(idx + (buf[idx] === '\r' ? 2 : 1))
      if (/^\d{3} /.test(line)) {
        const w = waiters.shift()
        if (w) w.resolve({ code: Number(line.slice(0, 3)), text: line.slice(4) })
      }
    }
  })

  function readReply() {
    return new Promise((resolve, reject) => {
      waiters.push({ resolve, reject })
    })
  }

  async function cmd(line, expect) {
    sock.write(line + '\r\n')
    const r = await readReply()
    if (expect && r.code !== expect) {
      throw new Error('SMTP ' + r.code + ' (期望 ' + expect + '): ' + r.text.slice(0, 120))
    }
    return r
  }

  return { cmd, readReply }
}

/**
 * 发一封纯文本邮件。
 * 永远 resolve（{ok:true} 或 {ok:false,error}），让审核流程不必为邮件失败写 try/catch。
 */
async function send({ to, subject, text }) {
  if (!enabled()) return { ok: false, error: 'SMTP_DISABLED' }
  if (!to || String(to).indexOf('@') < 0) return { ok: false, error: 'BAD_RECIPIENT' }

  let sock = null
  try {
    sock = await new Promise((resolve, reject) => {
      const s = SECURE
        ? tls.connect({ host: HOST, port: PORT, rejectUnauthorized: false })
        : net.connect({ host: HOST, port: PORT })
      const timer = setTimeout(() => { s.destroy(); reject(new Error('CONNECT_TIMEOUT')) }, TIMEOUT)
      s.once('connect', () => { clearTimeout(timer); resolve(s) })
      s.once('error', (e) => { clearTimeout(timer); reject(e) })
    })

    sock.setTimeout(TIMEOUT)
    const t = makeTalker(sock)

    await t.readReply().then((r) => {
      if (r.code !== 220) throw new Error('SMTP 问候异常: ' + r.code)
    })
    await t.cmd('EHLO changzheng', 250)
    if (USER) {
      await t.cmd('AUTH LOGIN', 334)
      await t.cmd(Buffer.from(USER, 'utf8').toString('base64'), 334)
      await t.cmd(Buffer.from(PASS, 'utf8').toString('base64'), 235)
    }
    await t.cmd('MAIL FROM:<' + FROM + '>', 250)
    await t.cmd('RCPT TO:<' + to + '>', 250)
    await t.cmd('DATA', 354)
    await t.cmd(buildMessage({ to, subject, text }) + '.', 250)
    // QUIT 不等应答：有的中继直接断开
    sock.write('QUIT\r\n')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e).slice(0, 200) }
  } finally {
    try { if (sock) sock.destroy() } catch (e) { /* 忽略 */ }
  }
}

module.exports = { send, enabled, status }
