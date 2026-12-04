import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPosition,
  BannerAdSize
} from '@capacitor-community/admob';

const IS_NATIVE = Capacitor.isNativePlatform();
const TEST_IDS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917'
};

let ready = false;
let bannerVisible = false;
let interstitialReady = false;
let rewardedReady = false;
let levelsSinceInterstitial = 0;
let bannerBusy = false;

async function prepareInterstitial() {
  if (!ready || !IS_NATIVE) return;
  try {
    await AdMob.prepareInterstitial({ adId: TEST_IDS.interstitial });
    interstitialReady = true;
  } catch (e) {
    interstitialReady = false;
    console.warn('Interstitial prepare failed', e);
  }
}

async function prepareRewarded() {
  if (!ready || !IS_NATIVE) return;
  try {
    await AdMob.prepareRewardVideoAd({ adId: TEST_IDS.rewarded });
    rewardedReady = true;
  } catch (e) {
    rewardedReady = false;
    console.warn('Rewarded prepare failed', e);
  }
}

async function initAds() {
  if (!IS_NATIVE || ready) return;
  try {
    let consent = await AdMob.requestConsentInfo();
    if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
      consent = await AdMob.showConsentForm();
    }
    if (!consent.canRequestAds) {
      console.info('AdMob consent not ready; ads are not requested.');
      return;
    }
    await AdMob.initialize();
    ready = true;
    await Promise.all([prepareInterstitial(), prepareRewarded()]);
    if (document.querySelector('#menu.screen.on')) showMenuBanner();
  } catch (e) {
    console.warn('AdMob initialization failed', e);
  }
}

async function showMenuBanner() {
  if (!ready || !IS_NATIVE || bannerVisible || bannerBusy) return;
  bannerBusy = true;
  try {
    await AdMob.showBanner({
      adId: TEST_IDS.banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0
    });
    bannerVisible = true;
  } catch (e) {
    console.warn('Banner failed', e);
  } finally {
    bannerBusy = false;
  }
}

async function hideMenuBanner() {
  if (!ready || !IS_NATIVE || !bannerVisible) return;
  try {
    await AdMob.hideBanner();
  } catch (e) {
    console.warn('Banner hide failed', e);
  }
  bannerVisible = false;
}

window.admobMenuChanged = (screenId) => {
  if (screenId === 'menu') showMenuBanner();
  else hideMenuBanner();
};

window.admobWatchHint = async () => {
  if (!ready || !IS_NATIVE) return false;
  try {
    if (!rewardedReady) await prepareRewarded();
    if (!rewardedReady) return false;
    rewardedReady = false;
    const reward = await AdMob.showRewardVideoAd();
    // The promise resolves only when the SDK confirms that the reward was earned.
    await prepareRewarded();
    return !!reward;
  } catch (e) {
    console.warn('Rewarded ad not completed', e);
    prepareRewarded();
    return false;
  }
};

window.admobMaybeShowInterstitial = async (continueGame) => {
  levelsSinceInterstitial++;
  if (!ready || !IS_NATIVE || levelsSinceInterstitial < 4) {
    continueGame();
    return;
  }
  levelsSinceInterstitial = 0;
  try {
    if (!interstitialReady) await prepareInterstitial();
    if (interstitialReady) {
      interstitialReady = false;
      await AdMob.showInterstitial();
      await prepareInterstitial();
    }
  } catch (e) {
    console.warn('Interstitial not shown', e);
    prepareInterstitial();
  }
  continueGame();
};

document.addEventListener('DOMContentLoaded', () => {
  initAds();
});
