#!/usr/bin/env node
/*
 * 生成/读取主站与留言服务共用的内部口令（x-internal-key）。
 * 口令落盘在仓库根目录 .comments-key（已 gitignore），首次调用自动生成 48 位十六进制。
 * 用法：node tools/comments-key.js   → stdout 打印口令（无换行），失败退出码 1
 * 为什么要有这个文件：主站转发 POST/DELETE /api/comments 时必须带口令，8899 只接受带口令的写请求；
 * 两个进程的 env 必须同值，而 env 很难在两处手工保持一致，所以统一从这里取。
 */
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const KEY_PATH = path.join(__dirname, '..', '.comments-key')

function main() {
  let key = ''
  try {
    key = fs.readFileSync(KEY_PATH, 'utf8').trim()
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  if (!key) {
    key = crypto.randomBytes(24).toString('hex')
    fs.writeFileSync(KEY_PATH, key, { mode: 0o600 })
    console.error('已生成内部口令: ' + KEY_PATH)
  }
  process.stdout.write(key)
}

main()
