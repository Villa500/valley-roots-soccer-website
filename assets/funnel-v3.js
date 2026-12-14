'use strict';
const $=s=>document.querySelector(s), all=s=>document.querySelectorAll(s);
const motion=matchMedia('(prefers-reduced-motion: reduce)'),orange='#E86A33',chalk='#F7F6F3',tau=Math.PI*2;
if(location.protocol==='file:') all('a[href^="/"]').forEach(a=>a.href='https://valleyrootssoccer.com'+a.getAttribute('href'));
const menu=$('.menu');
function openNav(show){$('header').classList.toggle('open',show);menu.setAttribute('aria-expanded',show)}
menu.onclick=()=>openNav(menu.getAttribute('aria-expanded')==='false');
$('#nav').onclick=()=>openNav(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')openNav(false)});
all('.btn').forEach(a=>a.insertAdjacentHTML('afterbegin','<span class="fluid"><i style="--x:6%;--y:-60%"></i><i style="--x:19%;--y:-45%"></i><i style="--x:63%;--y:60%"></i><i style="--x:74%;--y:43%"></i></span><span class="wave"></span>'));
all('#billing button').forEach((b,i)=>b.onclick=()=>{
 all('#billing button').forEach(o=>o.setAttribute('aria-pressed',o===b));
 all('.rate').forEach(r=>[...r.querySelectorAll('div')].forEach((d,j)=>d.hidden=i!==j));
});
if(/^https?:$/.test(location.protocol)&&/^(www\.)?valleyrootssoccer\.com$/.test(location.hostname)){
 window.VRS_META_PIXEL_ID='1825856212045275';
 window.dataLayer=window.dataLayer||[];
 function gtag(){dataLayer.push(arguments)}
 gtag('js',new Date());gtag('config','G-F3X46JNZ7H');
 const ga=document.createElement('script');ga.async=true;ga.src='https://www.googletagmanager.com/gtag/js?id=G-F3X46JNZ7H';document.head.appendChild(ga);
 document.addEventListener('click',e=>{
  const a=e.target.closest('a.btn,a.camp,a[href^="tel:"]');if(!a)return;
  if(a.protocol==='sms:'||a.protocol==='mailto:')return;
  const safePath=a.protocol==='tel:'?'tel':(a.origin===location.origin?a.pathname:a.origin+a.pathname);
  gtag('event','click',{event_category:a.protocol==='tel:'?'contact':'cta',event_label:a.textContent.trim().slice(0,60),link_url:safePath});
 });
}
(function (window, document) {
  'use strict';

  var storageKey = 'vrs_utm';
  var attribution = {};

  function remember(key, value) {
    if ((/^utm_/.test(key) || key === 'fbclid') && typeof value === 'string' && value.trim()) {
      attribution[key] = value;
    }
  }

  try {
    var stored = JSON.parse(window.sessionStorage.getItem(storageKey) || '{}') || {};
    Object.keys(stored).forEach(function (key) { remember(key, stored[key]); });
  } catch (error) {}

  try {
    new URLSearchParams(window.location.search).forEach(function (value, key) {
      remember(key, value);
    });
  } catch (error) {}

  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(attribution));
  } catch (error) {}

  window.VRS_UTM = attribution;
  window.VRS_appendUtm = function (url) {
    if (typeof url !== 'string') return '';
    try {
      var tagged = new URL(url, window.location.href);
      if (tagged.protocol !== 'https:' && tagged.protocol !== 'http:') return url;
      var changed = false;
      Object.keys(attribution).forEach(function (key) {
        if (!tagged.searchParams.has(key)) {
          tagged.searchParams.set(key, attribution[key]);
          changed = true;
        }
      });
      return changed ? tagged.href : url;
    } catch (error) {
      return url;
    }
  };

  function tag(link) {
    if (!link) return;
    var href = link.getAttribute('href');
    var tagged = window.VRS_appendUtm(href);
    if (tagged !== href) link.setAttribute('href', tagged);
  }

  function tagAll() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="cal.com"],a[href*="buy.stripe.com"]'), tag);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tagAll);
  } else {
    tagAll();
  }

  document.addEventListener('click', function (event) {
    if (event.target && event.target.closest) tag(event.target.closest('a[href*="cal.com"],a[href*="buy.stripe.com"]'));
  }, true);

  var pixelId = typeof window.VRS_META_PIXEL_ID === 'string' ? window.VRS_META_PIXEL_ID.trim() : '';
  if (!pixelId) return;

  if (!window.fbq) {
    var fbq = window.fbq = function () {
      if (fbq.callMethod) {
        fbq.callMethod.apply(fbq, arguments);
      } else {
        fbq.queue.push(arguments);
      }
    };
    if (!window._fbq) window._fbq = fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];

    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }

  window.fbq('init', pixelId);
  window.fbq('track', 'PageView');
})(window, document);

