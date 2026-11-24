/**
 * 留言内容与昵称的敏感词过滤
 *
 * 只挡「明确脏话 / 人身侮辱」这一类，不碰政治与地域话题 ——
 * 那一类误伤率高，也不该由一张词表来判断。
 *
 * 匹配策略：
 *   1. 把文本里的空白与常见分隔符号先去掉，防「傻 逼」「傻-逼」「傻·逼」绕过
 *   2. 统一转小写，英文脏话一并匹配
 *   3. 命中任意一条即拒
 *
 * 昵称允许重复（同班两人都叫「小战士」没问题），所以这里只查词，不查唯一性。
 */
'use strict'

// 明确脏话 / 侮辱性称呼（每条都尽量写全，避免「sb」这类缩写误伤正常词）
const BANNED = [
  // 中文脏话
  '傻逼', '傻b', '傻比', '煞笔', '沙比', '傻屌', '傻叉',
  '妈的', '他妈', '她妈', '尼玛', '你妈', '你麻痹',
  '操你', '草你', '日你', '干你', '我操', '卧槽', '我草',
  '草泥马', '马勒戈壁', '妈了个逼', '他妈逼',
  '贱人', '贱货', '婊子', '骚货', '浪货', '小婊砸',
  '去死', '该死', '找死', '弄死你',
  '白痴', '弱智', '智障', '脑残', '智缺', '低能',
  '混蛋', '王八蛋', '狗东西', '狗娘养',
  // 英文
  'fuck', 'fucking', 'fuk', 'shit', 'bullshit', 'bitch', 'asshole',
  'bastard', 'damn you', 'motherfucker', 'wtf'
]

// 去掉空白与常见分隔符；顺带把全角字母转半角
function normalize(s) {
  return String(s || '')
    .replace(/[\uff01-\uff5e]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toLowerCase()
    .replace(/[\s\u00a0\u3000_\-.·•*~`'"“”‘’、,，.。!！?？:：;；|/\\()[\]{}<>《》【】]+/g, '')
}

/** 返回命中的第一个词；没命中返回空串 */
function hit(text) {
  const t = normalize(text)
  if (!t) return ''
  for (const w of BANNED) {
    if (t.indexOf(normalize(w)) >= 0) return w
  }
  return ''
}

/**
 * 校验一段用户输入。
 * @param {string} text 待检查文本
 * @param {string} label 出错时的字段名（「昵称」/「留言」）
 * @returns {{ok:true} | {ok:false, word:string, message:string}}
 */
function check(text, label) {
  const w = hit(text)
  if (!w) return { ok: true }
  return {
    ok: false,
    word: w,
    message: (label || '内容') + '包含不当词汇（' + w + '），请修改后再提交'
  }
}

module.exports = { check, hit, BANNED }
