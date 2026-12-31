// Google AdMob の広告。Android アプリの時だけ動き、ウェブ版では何もしない
const UNITS = {
  // Google 公式のテスト用の広告
  test: { banner: 'ca-app-pub-3940256099942544/9214589741', inter: 'ca-app-pub-3940256099942544/1033173712', reward: 'ca-app-pub-3940256099942544/5224354917' },
  // 本番の広告。空の種類は、本番の組み立てでは出さない
  production: { banner: 'ca-app-pub-6411535997477460/1837565814', inter: 'ca-app-pub-6411535997477460/1932246220', reward: 'ca-app-pub-6411535997477460/1531900324' },
};
const RETRY = 20000, WAIT = 8000, cap = window.Capacitor, AdMob = cap?.isNativePlatform?.() ? cap.Plugins?.AdMob : null;
const testing = window.AD_MODE !== 'production', ids = UNITS[testing ? 'test' : 'production'];
let ready = false, showing = false, privacy = false, sleep = () => { }, wanted = false, made = false, seen = false, height = 0, waiter = null;
const slots = { inter: { load: o => AdMob.prepareInterstitial(o), show: () => AdMob.showInterstitial() }, reward: { load: o => AdMob.prepareRewardVideoAd(o), show: () => AdMob.showRewardVideoAd() } };
// 小さな子も遊ぶので、子ども向けの扱いにし、だれが見てもよい内容で、好みに合わせない広告だけを頼む
const opts = adId => ({ adId, isTesting: testing, npa: true });

function prepare(kind) {
  const s = slots[kind]; if (!ready || !ids[kind]) return Promise.resolve(false); if (s.loaded) return Promise.resolve(true);
  return s.pending ??= s.load(opts(ids[kind])).then(() => s.loaded = true, () => { setTimeout(() => prepare(kind), RETRY); return false; }).finally(() => { s.pending = null; });
}
function closed(v) { if (!showing) return; showing = false; sleep(document.hidden); const w = waiter; waiter = null; w?.(v); draw(); }
function show(kind) {
  showing = true; slots[kind].loaded = false; draw(); sleep(true);
  return new Promise(r => { waiter = v => { prepare(kind); r(v); }; slots[kind].show().catch(() => closed(false)); });
}
const space = () => document.documentElement.style.setProperty('--bh', `${seen && height ? height + 10 : 0}px`);
function draw() {
  if (!ready || !ids.banner) return; const v = wanted && !showing; if (v === seen) return; seen = v; space();
  if (!v) AdMob.hideBanner().catch(() => { });
  else if (made) AdMob.resumeBanner().catch(() => { });
  else { made = true; AdMob.showBanner({ ...opts(ids.banner), adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 }).catch(() => { made = seen = false; wanted = false; space(); }); }
}
async function init() {
  try { await AdMob.initialize({ initializeForTesting: testing, tagForChildDirectedTreatment: true, maxAdContentRating: 'General' }); } catch { return; }
  // 同意が要る地域でだけ、確認の画面が出る。確認そのものが失敗した時は、要らない地域とみなして続ける
  try { let c = await AdMob.requestConsentInfo(); if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm(); ready = c.canRequestAds !== false; privacy = c.privacyOptionsRequirementStatus === 'REQUIRED'; } catch { ready = true; }
  let won = false; const on = (n, f) => AdMob.addListener(n, f);
  on('bannerAdSizeChanged', i => { if (i?.height) height = i.height; space(); }); on('bannerAdFailedToLoad', () => { height = 0; space(); });
  on('interstitialAdDismissed', () => closed(true)); on('interstitialAdFailedToShow', () => closed(false));
  on('onRewardedVideoAdShowed', () => { won = false; }); on('onRewardedVideoAdReward', () => { won = true; });
  on('onRewardedVideoAdDismissed', () => closed(won)); on('onRewardedVideoAdFailedToShow', () => closed(false));
  prepare('inter'); prepare('reward'); draw();
}
export const Ads = {
  on: !!AdMob,
  get showing() { return showing; }, get privacy() { return privacy; }, get canReward() { return ready && !!ids.reward; },
  start(f) { sleep = f; if (AdMob) init(); },
  banner(v) { if (v !== wanted) { wanted = v; draw(); } },
  // 全画面の広告。読み込めていない時は、出さずに先へ進む
  full: () => ready && slots.inter.loaded && !showing ? show('inter') : Promise.resolve(),
  // 見終えると得をする広告。最後まで見た時だけ true
  async reward() { if (showing || !await Promise.race([prepare('reward'), new Promise(r => setTimeout(r, WAIT, false))])) return false; return show('reward'); },
  options: () => AdMob?.showPrivacyOptionsForm().catch(() => { }),
};
