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
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="cal.com"]'), tag);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tagAll);
  } else {
    tagAll();
  }

  document.addEventListener('click', function (event) {
    if (event.target && event.target.closest) tag(event.target.closest('a[href*="cal.com"]'));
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
