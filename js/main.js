/**
 * Karaokeindo.com — Multi-Page Corporate Website
 * Navigation Dropdowns, Hero Slider, Gallery Filter & Lightbox,
 * Quick Quote-to-WhatsApp Estimator, Smart Map Loader & Event Tracking
 */
(function () {
  'use strict';

  var CONFIG = {
    siteId: 'karaokeindo',
    waNumber: '6285143542135',
    waDisplay: '0851-4354-2135',
    // Isi URL download langsung aplikasi (misalnya link Google Drive / file .zip) di sini:
    trialDownloadUrl: 'https://github.com/yendry-hub/Download_Releases/releases/download/v.8.2.21/YenPlayerKaraoke2027_update_8.2.21.zip'
  };

  var jakartaMonth = new Intl.DateTimeFormat('en-US', {
    month: '2-digit',
    timeZone: 'Asia/Jakarta'
  }).format(new Date());
  document.body.classList.toggle('christmas-theme', jakartaMonth === '12');

  /* Bind tombol Download Aplikasi Gratis secara otomatis jika trialDownloadUrl diisi */
  if (CONFIG.trialDownloadUrl) {
    document.querySelectorAll('[data-trial-download]').forEach(function (el) {
      el.setAttribute('href', CONFIG.trialDownloadUrl);
    });
  }

  /* --------------------------------------------------------------------------
     1. Sticky Header, Mobile Drawer & Dropdown Menu
     -------------------------------------------------------------------------- */
  var header = document.getElementById('siteHeader');
  var navToggle = document.getElementById('navToggle');
  var navLinks = document.getElementById('navLinks');

  if (navLinks && !navLinks.querySelector('a[href$="download.html"]')) {
    var inSubdirectory = /\/(fitur|artikel)\//.test(window.location.pathname);
    var downloadHref = inSubdirectory ? '../download.html' : 'download.html';
    var hargaLink = navLinks.querySelector('a[href$="harga.html"]');
    var downloadItem = document.createElement('li');
    var downloadLink = document.createElement('a');
    downloadLink.href = downloadHref;
    downloadLink.textContent = 'Download';
    if (/\/download\.html$/.test(window.location.pathname)) {
      downloadLink.className = 'active';
      downloadLink.setAttribute('aria-current', 'page');
    }
    downloadItem.appendChild(downloadLink);
    if (hargaLink && hargaLink.parentElement) {
      hargaLink.parentElement.insertAdjacentElement('afterend', downloadItem);
    } else {
      navLinks.appendChild(downloadItem);
    }
  }

  if (header) {
    window.addEventListener('scroll', function () {
      header.classList.toggle('scrolled', window.scrollY > 24);
    }, { passive: true });
  }

  if (navToggle && navLinks) {
    navToggle.addEventListener('click', function () {
      var isOpen = navLinks.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  document.querySelectorAll('.nav-dropdown').forEach(function (dropdown) {
    var btn = dropdown.querySelector('.nav-dropdown-btn');
    if (!btn) return;

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var isOpen = dropdown.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });
  });

  document.addEventListener('click', function (e) {
    document.querySelectorAll('.nav-dropdown.open').forEach(function (dropdown) {
      if (!dropdown.contains(e.target)) {
        dropdown.classList.remove('open');
        var btn = dropdown.querySelector('.nav-dropdown-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('.nav-dropdown.open').forEach(function (dropdown) {
        dropdown.classList.remove('open');
        var btn = dropdown.querySelector('.nav-dropdown-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    }
  });

  /* --------------------------------------------------------------------------
     2. Home Hero Slider
     -------------------------------------------------------------------------- */
  var heroSlider = document.getElementById('heroSlider');
  if (heroSlider) {
    var slides = Array.prototype.slice.call(heroSlider.querySelectorAll('.hero-slide'));
    var dots = Array.prototype.slice.call(heroSlider.querySelectorAll('.hero-dot'));
    var prevBtn = document.getElementById('heroPrev');
    var nextBtn = document.getElementById('heroNext');
    var currentSlide = 0;
    var slideTimer = null;

    function showSlide(index) {
      currentSlide = (index + slides.length) % slides.length;
      slides.forEach(function (s, i) {
        s.classList.toggle('active', i === currentSlide);
      });
      dots.forEach(function (d, i) {
        d.classList.toggle('active', i === currentSlide);
        d.setAttribute('aria-current', i === currentSlide ? 'true' : 'false');
      });
    }

    function startAutoSlide() {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      stopAutoSlide();
      slideTimer = setInterval(function () {
        showSlide(currentSlide + 1);
      }, 6500);
    }

    function stopAutoSlide() {
      if (slideTimer) {
        clearInterval(slideTimer);
        slideTimer = null;
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        showSlide(currentSlide - 1);
        startAutoSlide();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        showSlide(currentSlide + 1);
        startAutoSlide();
      });
    }

    dots.forEach(function (dot, idx) {
      dot.addEventListener('click', function () {
        showSlide(idx);
        startAutoSlide();
      });
    });

    heroSlider.addEventListener('mouseenter', stopAutoSlide);
    heroSlider.addEventListener('mouseleave', startAutoSlide);
    startAutoSlide();
  }

  /* --------------------------------------------------------------------------
     3. Conversion Tracking Helpers (GA4-ready & Local Stats)
     -------------------------------------------------------------------------- */
  function recordLocalEvent(key) {
    try {
      var data = JSON.parse(localStorage.getItem('karaokeindo_stats') || '{}');
      data[key] = (data[key] || 0) + 1;
      data.lastUpdated = new Date().toISOString();
      localStorage.setItem('karaokeindo_stats', JSON.stringify(data));
      return data;
    } catch (e) {
      return {};
    }
  }

  function trackWhatsAppConversion(locationTag) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'whatsapp_click', {
        event_category: 'engagement',
        event_label: locationTag,
        site_domain: CONFIG.siteId
      });
    }
    recordLocalEvent('wa_clicks');
  }

  document.querySelectorAll('[data-wa-track]').forEach(function (el) {
    el.addEventListener('click', function () {
      trackWhatsAppConversion(el.getAttribute('data-wa-track') || 'unknown');
    });
  });

  document.querySelectorAll('[data-phone-track]').forEach(function (el) {
    el.addEventListener('click', function () {
      var locationTag = el.getAttribute('data-phone-track') || 'phone';
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'phone_click', {
          event_category: 'engagement',
          event_label: locationTag,
          site_domain: CONFIG.siteId
        });
      }
      recordLocalEvent('phone_clicks');
    });
  });

  document.querySelectorAll('[data-email-track]').forEach(function (el) {
    el.addEventListener('click', function () {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'email_click', {
          event_category: 'engagement',
          event_label: 'email_contact',
          site_domain: CONFIG.siteId
        });
      }
    });
  });

  /* --------------------------------------------------------------------------
     4. Gallery Filter & Accessible Lightbox
     -------------------------------------------------------------------------- */
  var filterBtns = document.querySelectorAll('[data-gallery-filter]');
  var galleryCards = document.querySelectorAll('.gallery-card[data-category]');

  if (filterBtns.length && galleryCards.length) {
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var filter = btn.getAttribute('data-gallery-filter');
        filterBtns.forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        galleryCards.forEach(function (card) {
          var cat = card.getAttribute('data-category');
          card.hidden = !(filter === 'all' || cat === filter);
        });
      });
    });
  }

  var lightbox = document.getElementById('galleryLightbox');
  var lightboxImg = document.getElementById('lightboxImg');
  var lightboxCaption = document.getElementById('lightboxCaption');
  var lightboxPrev = document.getElementById('lightboxPrev');
  var lightboxNext = document.getElementById('lightboxNext');
  var lightboxClose = document.getElementById('lightboxClose');
  var currentGalleryIdx = 0;

  function getVisibleTriggers() {
    return Array.prototype.slice.call(document.querySelectorAll('[data-lightbox-src]')).filter(function (btn) {
      var card = btn.closest('.gallery-card');
      return !card || !card.hidden;
    });
  }

  function openLightbox(triggerBtn) {
    var list = getVisibleTriggers();
    if (!lightbox || !list.length) return;
    currentGalleryIdx = list.indexOf(triggerBtn);
    if (currentGalleryIdx < 0) currentGalleryIdx = 0;
    renderLightboxItem(list, currentGalleryIdx);
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (lightboxClose) lightboxClose.focus();
  }

  function renderLightboxItem(list, idx) {
    currentGalleryIdx = (idx + list.length) % list.length;
    var trigger = list[currentGalleryIdx];
    lightboxImg.src = trigger.getAttribute('data-lightbox-src');
    lightboxImg.alt = trigger.getAttribute('data-lightbox-alt') || '';
    lightboxCaption.textContent = trigger.getAttribute('data-lightbox-caption') || '';
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  if (lightbox) {
    document.querySelectorAll('[data-lightbox-src]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openLightbox(btn);
      });
    });
    if (lightboxPrev) {
      lightboxPrev.addEventListener('click', function () {
        renderLightboxItem(getVisibleTriggers(), currentGalleryIdx - 1);
      });
    }
    if (lightboxNext) {
      lightboxNext.addEventListener('click', function () {
        renderLightboxItem(getVisibleTriggers(), currentGalleryIdx + 1);
      });
    }
    if (lightboxClose) {
      lightboxClose.addEventListener('click', closeLightbox);
    }
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener('keydown', function (e) {
      if (!lightbox.classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') renderLightboxItem(getVisibleTriggers(), currentGalleryIdx - 1);
      if (e.key === 'ArrowRight') renderLightboxItem(getVisibleTriggers(), currentGalleryIdx + 1);
    });
  }

  /* --------------------------------------------------------------------------
     5. Quick Quote-to-WhatsApp Estimator (Hubungi Kami)
     -------------------------------------------------------------------------- */
  var quoteForm = document.getElementById('quoteEstimatorForm');
  var quotePreviewText = document.getElementById('quotePreviewText');

  function buildWhatsAppMessage() {
    if (!quoteForm) return '';
    var checkedModules = [];
    quoteForm.querySelectorAll('input[name="moduleType"]:checked').forEach(function (input) {
      checkedModules.push(input.value);
    });
    if (!checkedModules.length) checkedModules.push('Paket Lengkap Software Karaoke');

    var scaleInput = quoteForm.querySelector('input[name="roomScale"]:checked');
    var scaleVal = scaleInput ? scaleInput.value : '1–10 Room';
    var venueEl = document.getElementById('quoteVenue');
    var cityEl = document.getElementById('quoteCity');
    var noteEl = document.getElementById('quoteNotes');

    var lines = [
      'Halo Karaokeindo.com, saya ingin konsultasi & minta penawaran software karaoke:',
      '- Modul Dibutuhkan: ' + checkedModules.join(', '),
      '- Kapasitas Venue: ' + scaleVal,
      '- Jenis Usaha: ' + (venueEl ? venueEl.value : 'Family Karaoke'),
      '- Lokasi / Kota: ' + (cityEl && cityEl.value.trim() ? cityEl.value.trim() : 'Indonesia')
    ];
    if (noteEl && noteEl.value.trim()) {
      lines.push('- Catatan Tambahan: ' + noteEl.value.trim());
    }
    lines.push('Mohon informasi paket harga, demo software, dan jadwal instalasi. Terima kasih.');
    return lines.join('\n');
  }

  function refreshQuotePreview() {
    if (!quotePreviewText || !quoteForm) return;
    var checkedModules = [];
    quoteForm.querySelectorAll('input[name="moduleType"]:checked').forEach(function (input) {
      checkedModules.push(input.value);
    });
    var moduleLabel = checkedModules.length ? checkedModules.join(', ') : 'Paket Lengkap Software Karaoke';
    var scaleInput = quoteForm.querySelector('input[name="roomScale"]:checked');
    var scaleLabel = scaleInput ? scaleInput.value : '1–10 Room';
    var venueEl = document.getElementById('quoteVenue');
    var venueLabel = venueEl ? venueEl.value : 'Family Karaoke';
    var cityEl = document.getElementById('quoteCity');
    var cityLabel = cityEl && cityEl.value.trim() ? cityEl.value.trim() : 'Indonesia';

    quotePreviewText.textContent =
      'Konsultasi ' + moduleLabel + ' untuk ' + venueLabel + ' (' + scaleLabel + ') di ' + cityLabel +
      ' — pesan WhatsApp otomatis siap dikirim ke ' + CONFIG.waDisplay + '.';
  }

  if (quoteForm) {
    quoteForm.addEventListener('change', refreshQuotePreview);
    quoteForm.addEventListener('input', refreshQuotePreview);
    refreshQuotePreview();
    quoteForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var waUrl = 'https://wa.me/' + CONFIG.waNumber + '?text=' + encodeURIComponent(buildWhatsAppMessage());
      trackWhatsAppConversion('contact_estimator_form');
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    });
  }

  /* --------------------------------------------------------------------------
     6. Smart Google Maps Embed (Auto-load in Browser, Clean Card in Iframe Preview)
     -------------------------------------------------------------------------- */
  var mapFrame = document.getElementById('mapFrame');
  var loadMapBtn = document.getElementById('loadEmbeddedMapBtn');

  function mountGoogleMap() {
    if (!mapFrame) return;
    var src = mapFrame.getAttribute('data-map-src');
    var title = mapFrame.getAttribute('data-map-title') || 'Peta Lokasi';
    if (!src) return;

    var iframe = document.createElement('iframe');
    iframe.title = title;
    iframe.src = src;
    iframe.loading = 'lazy';
    iframe.referrerPolicy = 'no-referrer-when-downgrade';
    iframe.allowFullscreen = true;

    mapFrame.innerHTML = '';
    mapFrame.appendChild(iframe);
  }

  if (mapFrame) {
    var inNestedFrame = false;
    try {
      inNestedFrame = window.self !== window.top;
    } catch (e) {
      inNestedFrame = true;
    }
    if (!inNestedFrame) {
      mountGoogleMap();
    } else if (loadMapBtn) {
      loadMapBtn.addEventListener('click', mountGoogleMap);
    }
  }
})();
