// Only pre-verified configuration enters this resolver. No browser inputs.
const defaultURL = 'https://apps.apple.com/app/id6826456574';
const campaignKeys = ['pt', 'ct', 'mt'];

function parse(raw) {
  if (!raw) throw Error('未提供完整分享链接');
  if (!/^https:\/\/apps\.apple\.com\//.test(raw) || /[\s\\#]/.test(raw) ||
      raw.split('?').length > 2 || /%(?![a-f0-9]{2})/i.test(raw)) throw Error('链接格式异常');
  const url = new URL(raw);
  const path = raw.split('?')[0].slice('https://apps.apple.com'.length);
  if (url.origin !== 'https://apps.apple.com' || url.username || url.password ||
      !/^\/(?:[a-z]{2}\/)?app\/(?:[^/]+\/)?id6826456574\/?$/.test(path) ||
      /(?:\/\.{1,2}\/|%2f|%5c|%2e)/i.test(path)) {
    throw Error('应用 ID 或路径不符');
  }
  const seen = new Set();
  for (const [key,value] of url.searchParams) {
    const lower = key.toLowerCase();
    if (!key || !value.trim() || seen.has(lower) || (['ppid',...campaignKeys].includes(lower) && key !== lower)) {
      throw Error('参数为空、重复或大小写冲突');
    }
    seen.add(lower);
  }
  return url;
}

function resolveStore(config, topic) {
  if (config.defaultURL !== defaultURL) throw Error('Unexpected default App Store URL');
  const preferred = config.targets[topic];
  if (!preferred) throw Error('No target for ' + topic);
  let url = new URL(defaultURL), target = 'default', campaign = false;
  const warnings = [];
  if (preferred !== 'default') {
    try {
      const product = config.products[preferred];
      const candidate = parse(product?.verifiedURL);
      if (!product.expectedID || candidate.searchParams.get('ppid') !== product.expectedID) throw Error('ppid 不符');
      if (candidate.searchParams.has('pt') || candidate.searchParams.has('ct')) throw Error('产品页自带活动参数');
      const media=candidate.searchParams.get('mt');
      if (media!==null && !/^[1-9]\d*$/.test(media)) throw Error('产品页 mt 无效');
      url = candidate;
      target = preferred;
    } catch (e) {
      warnings.push(preferred + ' · ' + e.message);
    }
  }
  if (config.campaignURL) {
    try {
      const promo = parse(config.campaignURL);
      const params = promo.searchParams;
      if ([...params.keys()].some(key=>!campaignKeys.includes(key)) ||
          !/^[1-9]\d*$/.test(params.get('pt')) || params.get('pt') !== config.providerToken ||
          !config.campaignToken || params.get('ct') !== config.campaignToken ||
          (params.has('mt') && !/^[1-9]\d*$/.test(params.get('mt')))) {
        throw Error('官网活动参数缺失或不符');
      }
      if (params.has('mt') && url.searchParams.has('mt') && params.get('mt') !== url.searchParams.get('mt')) {
        throw Error('mt 与产品页冲突');
      }
      // Keep Apple's exact link for the default listing, including product fallbacks.
      if (target === 'default') {
        url = promo;
      } else {
        for (const key of campaignKeys) {
          if (params.has(key)) url.searchParams.set(key,params.get(key));
        }
      }
      campaign = true;
    } catch (e) {
      warnings.push('Campaign · ' + e.message);
    }
  } else warnings.push('Campaign · 未配置官网活动');
  return {preferred,target,campaign,href:url.href,warnings,fallback:preferred !== target || (!!config.campaignURL && !campaign)};
}
module.exports = resolveStore;
