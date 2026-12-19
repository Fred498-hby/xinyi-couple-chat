import { describe, expect, it } from 'vitest';
import { MAX_CHARS, parseConversation, payloadToRawText, validateConversationPayload } from '../src/lib/parser';
import { SAMPLE_BY_ID, sampleToPayload } from '../src/data/samples';

describe('parseConversation', () => {
  it('parses named inline messages and keeps order', () => {
    const result = parseConversation(
      ['小满：你今天还回来吃饭吗？', '阿屿：刚开完会，晚点回', '小满：我没事，你忙吧。'].join('\n'),
      { me: '小满', partner: '阿屿' },
    );
    expect(result.ok).toBe(true);
    expect(result.format).toBe('inline');
    expect(result.errors).toEqual([]);
    expect(result.messages).toHaveLength(3);
    expect(result.messages.map((message) => message.speaker)).toEqual(['me', 'partner', 'me']);
    expect(result.messages[2].text).toBe('我没事，你忙吧。');
  });

  it('maps 我 / TA and A / B aliases', () => {
    const result = parseConversation('我：怎么了\nTA：没事\nA：真的吗\nB：嗯', { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(true);
    expect(result.messages.map((message) => message.speaker)).toEqual(['me', 'partner', 'me', 'partner']);
  });

  it('supports WeChat-style nickname + timestamp headers and multiline messages', () => {
    const raw = [
      '小满 2026-12-19 20:01:20',
      '你今天还回来吃饭吗？',
      '阿屿 2026-12-19 20:04:02',
      '刚开完会，可能得晚点',
      '你们先吃吧',
      '小满 2026-12-19 20:05:10',
      '我没事，你忙吧。',
    ].join('\n');
    const result = parseConversation(raw, { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(true);
    expect(result.format).toBe('wechat');
    expect(result.messages).toHaveLength(3);
    expect(result.messages[1].text).toBe('刚开完会，可能得晚点\n你们先吃吧');
  });

  it('supports timestamp-first WeChat export headers', () => {
    const raw = ['2026-12-19 20:01:20 小满', '怎么了', '2026-12-19 20:02:12 阿屿', '没事'].join('\n');
    const result = parseConversation(raw, { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(true);
    expect(result.messages).toHaveLength(2);
  });

  it('reports a missing speaker prefix on the first line', () => {
    const result = parseConversation('今天下班晚一点\n阿屿：好', { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('没有识别到说话人');
  });

  it('rejects repeated unknown labels instead of silently merging them', () => {
    const raw = ['小明：你好', '小红：你好', '小明：在吗', '小红：在'].join('\n');
    const result = parseConversation(raw, { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.message.includes('认不出说话人'))).toBe(true);
  });

  it('requires at least two messages', () => {
    const result = parseConversation('我：只有一句话', { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('至少需要 2 条消息');
  });

  it('warns when only one side has spoken', () => {
    const result = parseConversation('我：在吗\n我：怎么不回我', { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(true);
    expect(result.warnings[0]).toContain('只识别到一个人的发言');
  });

  it('rejects too-long input', () => {
    const result = parseConversation(`我：${'呀'.repeat(MAX_CHARS)}`, { me: '小满', partner: '阿屿' });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.message.includes('超过'))).toBe(true);
  });

  it('round-trips every built-in sample', () => {
    for (const sample of Object.values(SAMPLE_BY_ID)) {
      const payload = sampleToPayload(sample);
      expect(validateConversationPayload(payload)).toBe(true);
      const reparsed = parseConversation(payloadToRawText(payload), payload.names);
      expect(reparsed.ok).toBe(true);
      expect(reparsed.messages.map((message) => ({ speaker: message.speaker, text: message.text }))).toEqual(
        payload.messages,
      );
    }
  });
});

