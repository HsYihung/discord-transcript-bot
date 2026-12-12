import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  formatRecentReply,
  listRecentTranscripts,
  parseTranscript,
} from '../src/transcript/recent.js';

function transcript({ channel, startedAt, lines }) {
  return [
    '# 語音逐字稿',
    '',
    `- 頻道：${channel}`,
    `- 開始時間：${startedAt}`,
    `- 結束時間：${startedAt}`,
    '- 參與者：小明',
    '- 辨識引擎：dummy',
    '',
    '---',
    '',
    ...lines,
  ].join('\n') + '\n';
}

async function folderWith(files) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'recent-'));
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(dir, name), content, 'utf8');
  }
  return dir;
}

const THREE = {
  'transcript-20261201-090000.md': transcript({
    channel: '週會',
    startedAt: '2026-12-01 09:00:00',
    lines: ['[00:00:01] 小明：早安', '[00:00:05] 小華：（辨識失敗：timeout）'],
  }),
  'transcript-20261203-140000.md': transcript({
    channel: '讀書會',
    startedAt: '2026-12-03 14:00:00',
    lines: ['[00:00:02] 小明：開始'],
  }),
  'transcript-20261202-200000.md': transcript({
    channel: '閒聊',
    startedAt: '2026-12-02 20:00:00',
    lines: ['（本次錄音沒有偵測到任何發言）'],
  }),
};

test('存了 3 份逐字稿時全部列出、新的在前，每行有開始時間、頻道、發言段數與檔名', async () => {
  const dir = await folderWith(THREE);
  const reply = formatRecentReply(await listRecentTranscripts(dir, 5));
  assert.equal(
    reply,
    [
      '2026-12-03 14:00:00 ｜ 讀書會 ｜ 1 段 ｜ transcript-20261203-140000.md',
      '2026-12-02 20:00:00 ｜ 閒聊 ｜ 0 段 ｜ transcript-20261202-200000.md',
      '2026-12-01 09:00:00 ｜ 週會 ｜ 2 段 ｜ transcript-20261201-090000.md',
    ].join('\n'),
  );
});

test('count:2 只列最新的 2 份', async () => {
  const dir = await folderWith(THREE);
  const listed = await listRecentTranscripts(dir, 2);
  assert.deepEqual(
    listed.map((t) => t.filename),
    ['transcript-20261203-140000.md', 'transcript-20261202-200000.md'],
  );
});

test('沒有逐字稿時回「目前還沒有逐字稿」，資料夾不存在也一樣', async () => {
  const empty = await folderWith({});
  assert.equal(formatRecentReply(await listRecentTranscripts(empty, 5)), '目前還沒有逐字稿');
  const missing = path.join(empty, 'not-created');
  assert.equal(formatRecentReply(await listRecentTranscripts(missing, 5)), '目前還沒有逐字稿');
});

test('不是逐字稿或讀不懂的檔案略過，指令照常回覆', async () => {
  const dir = await folderWith({
    ...THREE,
    'session-20261203-140000.jsonl': '{"type":"session-start"}\n',
    'notes.md': transcript({ channel: '手動', startedAt: '2026-12-09 00:00:00', lines: [] }),
    'transcript-20261204-100000.md': '這不是逐字稿的格式\n',
  });
  await fs.mkdir(path.join(dir, 'transcript-20261205-100000.md'));
  const listed = await listRecentTranscripts(dir, 10);
  assert.deepEqual(
    listed.map((t) => t.filename),
    [
      'transcript-20261203-140000.md',
      'transcript-20261202-200000.md',
      'transcript-20261201-090000.md',
    ],
  );
});

test('發言段數只算檔頭之後的發言行，含辨識失敗', () => {
  const parsed = parseTranscript(
    transcript({
      channel: '頻道 A',
      startedAt: '2026-12-01 09:00:00',
      lines: ['[00:00:01] 甲：一', '[00:01:00] 乙：（辨識失敗：x）', '[01:00:00] 甲：三'],
    }),
  );
  assert.deepEqual(parsed, { channel: '頻道 A', startedAt: '2026-12-01 09:00:00', utterances: 3 });
});
