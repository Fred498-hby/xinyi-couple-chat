import { describe, expect, it } from 'vitest';
import { analyzeConversation } from '../src/lib/analyzer';
import { parseConversation } from '../src/lib/parser';
import { SAMPLE_BY_ID, sampleToPayload, SAMPLES } from '../src/data/samples';

function analyzeSample(id: string) {
  const payload = sampleToPayload(SAMPLE_BY_ID[id]);
  const parsed = parseConversation(payload.raw ?? '', payload.names);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  return analyzeConversation(parsed.messages, payload.names);
}

describe('sample reports', () => {
  for (const sample of SAMPLES) {
    it(`is deterministic and complete for ${sample.id}`, () => {
      const a = analyzeSample(sample.id);
      const b = analyzeSample(sample.id);
      expect(a).toEqual(b);
      expect(a.emotions.length).toBeGreaterThan(0);
      expect(a.stats.messageCount).toBe(parseConversation(sample.raw, sample.names).messages.length);
      expect(a.perspectives).toHaveLength(2);
      expect(a.rewrites.length).toBeGreaterThan(0);
      expect(a.agreements).toHaveLength(3);
      console.log(`\n[${sample.id}] ${a.weather.label}(${a.weather.tension}) — ${a.headline.replace(/\n/g, ' / ')}`);
      console.log('  emotions:', a.emotions.slice(0, 7).map((e) => `${e.label}:${e.score}`).join(', '));
      console.log('  frictions:', a.frictions.map((f) => `${f.id}:${f.severity}`).join(', '));
      console.log('  subtexts:', a.subtexts.map((s) => `${s.speaker}:${s.title}:${s.confidence.toFixed(2)}`).join(' | '));
      console.log('  rewrites:', a.rewrites.map((r) => `${r.speaker}:${r.context}`).join(' | '));
      console.log('  safety:', a.safety.map((s) => s.flag).join(', ') || 'none');
    });
  }
});

describe('key insights', () => {
  it('finds the hidden hurt and pursue-withdraw cycle in the slow-reply chat', () => {
    const report = analyzeSample('slow-reply');
    expect(report.frictions.some((f) => f.id === 'pursueWithdraw')).toBe(true);
    expect(report.subtexts.some((s) => /我没事|你忙吧/.test(s.quote))).toBe(true);
    expect(report.emotions.slice(0, 5).some((e) => ['wronged', 'disappointed', 'suppressed'].includes(e.key))).toBe(true);
    expect(report.subtexts.some((s) => s.speaker === 'partner')).toBe(true);
    expect(report.subtexts.some((s) => s.speaker === 'me')).toBe(true);
    expect(new Set(report.perspectives.map((p) => p.headline)).size).toBe(2);
  });

  it('reads the chores chat as an escalation around blame and defense', () => {
    const report = analyzeSample('chores');
    const ids = report.frictions.map((f) => f.id);
    expect(ids.some((id) => ['absolutes', 'defensiveness', 'invalidation'].includes(id))).toBe(true);
    expect(report.subtexts.some((s) => /算了|没关系/.test(s.quote))).toBe(true);
    expect(report.weather.tension).toBeGreaterThan(50);
  });

  it('names the broken-plan disappointment and the hidden withdrawal', () => {
    const report = analyzeSample('broken-plan');
    expect(report.frictions.some((f) => f.id === 'brokenPromise')).toBe(true);
    expect(report.emotions[0].label).toMatch(/失落|委屈|压抑克制|被忽视感/);
    expect(report.subtexts.some((s) => /不用了|我自己回去/.test(s.quote))).toBe(true);
    expect(report.strengths.some((s) => s.title.includes('可执行'))).toBe(false);
  });

  it('recognises the honest moment as low-conflict and keeps the warm spots', () => {
    const report = analyzeSample('honest-moment');
    expect(report.frictions).toHaveLength(0);
    expect(report.weather.tension).toBeLessThan(35);
    expect(report.subtexts).toHaveLength(0);
    expect(report.emotions.some((e) => e.warm && ['caring', 'relieved', 'hopeful'].includes(e.key))).toBe(true);
    expect(report.strengths.length).toBeGreaterThanOrEqual(2);
    expect(report.strengths.some((s) => s.title.includes('感受'))).toBe(true);
    expect(report.perspectives.find((p) => p.speaker === 'me')?.summary).toMatch(/在乎关心|安心欣慰/);
  });

  it('surfaces a safety card for explicit self-harm language without flagging idiom "笑死"', () => {
    const messages = [
      { speaker: 'me' as const, text: '我真的不想活了，感觉撑不下去了' },
      { speaker: 'partner' as const, text: '你别吓我，我现在就回来' },
      { speaker: 'me' as const, text: '笑死，刚才只是气话' },
    ];
    const report = analyzeConversation(messages, { me: '小满', partner: '阿屿' });
    expect(report.safety.some((item) => item.flag === 'selfHarm' && item.level === 'urgent')).toBe(true);
    expect(report.headline).toContain('安全');
  });

  it('does not treat a caring "别难过，我在呢" as invalidation', () => {
    const report = analyzeConversation(
      [
        { speaker: 'me' as const, text: '我今天有点难过，工作上的事被否定了。' },
        { speaker: 'partner' as const, text: '别难过，我在呢。想说说发生了什么吗？' },
        { speaker: 'me' as const, text: '谢谢你愿意听我说。' },
        { speaker: 'partner' as const, text: '抱抱你，有我在。' },
      ],
      { me: '小满', partner: '阿屿' },
    );
    expect(report.frictions.some((f) => f.id === 'invalidation')).toBe(false);
    expect(report.weather.tension).toBeLessThan(40);
  });
});
