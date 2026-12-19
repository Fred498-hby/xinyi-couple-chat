import type { ConversationPayload, Names, RawMessage } from '../lib/types';

export type SampleTone = 'coral' | 'sage' | 'butter' | 'lavender';

export interface SampleConversation {
  id: string;
  title: string;
  caption: string;
  tone: SampleTone;
  names: Names;
  raw: string;
}

export const SAMPLE_NAMES: Names = { me: '小满', partner: '阿屿' };

export const SAMPLES: SampleConversation[] = [
  {
    id: 'slow-reply',
    title: '回复变慢',
    caption: '一句“你忙吧”背后，藏着没说出口的失落',
    tone: 'coral',
    names: SAMPLE_NAMES,
    raw: [
      '小满：你今天还回来吃饭吗？',
      '阿屿：刚开完会，可能得晚点，你先吃吧',
      '小满：又加班啊……我炖了汤，本来想等你一起喝的。',
      '阿屿：临时加了个需求，我也没办法',
      '小满：我没事，你忙吧。',
      '阿屿：嗯，我尽快。',
      '小满：对了，周六说好一起去看展，你还记得吗？',
      '阿屿：记得。不过周六可能也要去一趟公司，我晚点确认。',
      '小满：行吧。你开心就好。',
      '阿屿：你这话什么意思？我工作又不是去玩。',
      '小满：没什么意思。可能是我太敏感了吧，当我没说。',
      '阿屿：你每次都这样，话说到一半就不说了，我怎么接？',
      '小满：那你想让我怎么说？说我理解你，然后又一个人等到半夜吗？',
      '阿屿：我真的累了。先不说了，明天再说吧。',
      '小满：明天……你每次都说明天。',
    ].join('\n'),
  },
  {
    id: 'chores',
    title: '家务分工',
    caption: '“我只是说碗的事”，是怎么变成“你总是针对我”的',
    tone: 'sage',
    names: SAMPLE_NAMES,
    raw: [
      '小满：你今天下班能不能顺路把快递拿一下？还有垃圾也满了。',
      '阿屿：好，我回去拿。',
      '小满：还有水池里的碗，我早上出门前就泡着了。',
      '阿屿：嗯，知道了。',
      '小满：你每次都只说知道了，最后还是我做。',
      '阿屿：我昨天不是才拖了地吗？怎么到你嘴里就变成什么都不干了。',
      '小满：我没说你什么都不干，我只是说碗的事。',
      '阿屿：那你怎么不说你昨天也没倒垃圾？每次都盯着我。',
      '小满：算了，我自己做行了吧。反正说了也没用。',
      '阿屿：你看，又来了。那以后你安排，我照做还不行吗？',
      '小满：我不是要安排你，我是想我们一起住得舒服一点。',
      '阿屿：我上班也很累，你能不能别总是要求这么多？',
      '小满：原来在你眼里，我提的都是要求。',
      '阿屿：我又没这么说，你别自己加戏。',
    ].join('\n'),
  },
  {
    id: 'broken-plan',
    title: '临时爽约',
    caption: '期待了很久的见面落空，最难受的往往不是那件事本身',
    tone: 'butter',
    names: SAMPLE_NAMES,
    raw: [
      '小满：我到你楼下了，还买了你爱吃的栗子蛋糕。',
      '阿屿：啊……对不起，我这边临时要陪客户，走不开。',
      '小满：我们不是上周就说好了吗？我特意推了朋友的生日会。',
      '阿屿：真的抱歉，这个客户对项目很重要。下次我补给你。',
      '小满：下次下次，每次都这样说。蛋糕我自己吃吧。',
      '阿屿：你别这样说，我也很烦。我也不想临时被叫走。',
      '小满：那你至少早点告诉我，而不是我都到了才说。',
      '阿屿：我也是刚知道，一知道就给你发消息了。',
      '小满：嗯，我知道了。你先忙吧。',
      '阿屿：晚点结束了我去找你？',
      '小满：不用了，太晚了，我自己回去就行。',
      '阿屿：好吧，那你到家跟我说一声。',
      '小满：再说吧。',
    ].join('\n'),
  },
  {
    id: 'honest-moment',
    title: '坦诚时刻',
    caption: '原来把感受直接说出来，真的会被认真接住',
    tone: 'lavender',
    names: SAMPLE_NAMES,
    raw: [
      '小满：今天等你消息等得有点难受。我知道你在忙，但我还是会胡思乱想。',
      '阿屿：对不起，今天会议太密了，没来得及看手机。让你一个人担心了。',
      '小满：谢谢你直接说，不然我可能会自己脑补一大堆。',
      '阿屿：以后忙之前我给你发个“进会议室”，结束就来找你，好吗？',
      '小满：好。那我也尽量不闷着，有需要就直接告诉你。',
      '阿屿：嗯，你直接说，我会认真听。现在好点了吗？',
      '小满：好多了。谢谢你愿意听我说这些。',
    ].join('\n'),
  },
];

export function sampleToPayload(sample: SampleConversation): ConversationPayload {
  const messages: RawMessage[] = [];
  for (const line of sample.raw.split('\n')) {
    const match = line.match(/^([^：:]+)[：:](.*)$/);
    if (!match) continue;
    const label = match[1].trim();
    const speaker = label === sample.names.me ? 'me' : 'partner';
    messages.push({ speaker, text: match[2].trim() });
  }
  return {
    v: 1,
    names: sample.names,
    messages,
    createdAt: new Date().toISOString(),
    raw: sample.raw,
  };
}

export const SAMPLE_BY_ID = Object.fromEntries(SAMPLES.map((sample) => [sample.id, sample]));

export const LANDING_MOMENTS = [
  {
    quote: '我没事，你忙吧。',
    translation: '不是不需要你，是怕自己显得不懂事。',
    labels: ['委屈', '失落'],
    tone: 'coral',
  },
  {
    quote: '可能是我太敏感了吧。',
    translation: '我在怀疑，自己的感受值不值得被认真对待。',
    labels: ['试探', '不安'],
    tone: 'lavender',
  },
  {
    quote: '行吧，你开心就好。',
    translation: '退让不是同意，是觉得再说下去也没用。',
    labels: ['压抑', '无力'],
    tone: 'sage',
  },
] as const;

