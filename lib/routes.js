export const serviceURL='https://ainews-riemann-service.coros-4365.chatgpt.site';
export const projectURL='https://riemann-chow-product.github.io/ainews/';
export const repository='https://github.com/riemann-chow-product/ainews';
export const routes={
  'codex-reset':['Codex 额度重置监控','Codex quota resets'],
  'antigravity-reset':['Antigravity 额度重置监控','Antigravity quota resets'],
  'claude-reset':['Claude 额度重置监控','Claude quota resets'],
  'grok-bot-reset':['Grok Bot 额度重置监控','Grok Bot quota resets'],
  'minimax-reset':['MiniMax 额度重置监控','MiniMax quota resets'],
  foryou:['为我推荐','For you'],brief:['今日必读','Daily essentials'],featured:['精选','Featured'],all:['全部 AI 动态','All AI news'],hot:['AI 热点榜','Trending in AI'],
  daily:['AI 日报','AI Daily'],weekly:['AI 周报','AI Weekly'],monthly:['AI 月报','AI Monthly'],
  topics:['主题','Topics'],topic:['主题时间线','Timeline'],starred:['收藏','Bookmarks'],
  stories:['AI 事件档案','Story archive'],story:['热点详情','Story'],items:['动态详情','News detail'],
  leaderboard:['大模型排行榜','Model leaderboard'],'free-tokens':['Token 羊毛','Free credits'],
  prompts:['Prompt 合集','Prompt library'], prompt:['提示词','Prompt'],
  more:['我的','Account'],agent:['Agent 接入','Integrations'],about:['关于 AINEWS','About AINEWS'],
  changelog:['更新日志','Changelog'],feedback:['反馈','Feedback'],
  privacy:['隐私说明','Privacy'],terms:['使用条款','Terms'],sources:['信息来源','Sources'],
  status:['平台状态','Platform status'],
  advisor:['模型推荐','Model finder'],
  monitors:['重置总览','Quota overview'],
  search:['搜索','Search']
};
export const nav=[
  ['featured','flash','精选','Featured'],['all','list','全部 AI 动态','All AI news','全部','All'],
  ['hot','fire','热点榜','Trending','热点','Hot'],['daily','daily','AI 日报','AI digests','日报','Daily'],
  ['topics','topics','主题','Topics'],['starred','bookmark','收藏','Saved'],
  ['leaderboard','ranking','模型榜','Models'],['codex-reset','reset','重置监控','Quota resets','重置','Resets'],
  ['free-tokens','gift','Token 羊毛','Free credits'],['prompts','prompt','Prompt 合集','Prompts'],
  ['agent','plug','Agent 接入','Integrations'],['about','heart','关于','About'],
  ['changelog','spark','更新日志','Changelog'],['feedback','message','反馈','Feedback'],
  ['more','user','我的','Account','我的','Me'],
  ['brief','book','今日必读','Essentials'],['foryou','heart','为我推荐','For you'],
  ['monitors','stats','重置总览','Quota overview'],
  ['advisor','spark','模型推荐','Model finder'],
  ['status','pulse','平台状态','Platform status']
];
export const homePages=['codex-reset','featured','foryou','brief','all','daily','leaderboard','monitors','advisor','status'];
export const navPage=route=>route.endsWith('-reset')?'codex-reset':
  ({topic:'topics',weekly:'daily',monthly:'daily',story:'hot',stories:'hot',items:'all',search:'all',prompt:'prompts',privacy:'about',terms:'about',sources:'about'})[route]||route;
