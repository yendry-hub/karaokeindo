import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function getTodayWib() {
	// Format YYYY-MM-DD in Asia/Jakarta (WIB, UTC+7)
	const now = new Date();
	const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
	return wib.toISOString().slice(0, 10);
}

function escapeHtml(str) {
	return String(str || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function buildArticleCardHtml(art) {
	const metaText = art.metaLabel || `${art.category || 'Artikel'} • Karaokeindo.com`;
	const alt = art.coverAlt || art.title;
	const w = art.coverWidth || 1200;
	const h = art.coverHeight || 679;
	return `\t\t\t\t\t<article class="article-card">
						<a href="artikel/${escapeHtml(art.slug)}.html" class="article-thumb">
							<img src="${escapeHtml(art.coverImage)}" alt="${escapeHtml(alt)}" width="${w}" height="${h}" loading="lazy" decoding="async">
						</a>
						<div class="article-body">
							<div>
								<div class="article-meta">${escapeHtml(metaText)}</div>
								<h3><a href="artikel/${escapeHtml(art.slug)}.html" style="color: inherit;">${escapeHtml(art.title)}</a></h3>
								<p>${escapeHtml(art.excerpt)}</p>
							</div>
							<a href="artikel/${escapeHtml(art.slug)}.html" class="read-more-link">Baca Artikel &rarr;</a>
						</div>
					</article>`;
}

function buildArticlesGridHtml(articles) {
	return `\t\t\t\t<div class="articles-grid">\n${articles.map(buildArticleCardHtml).join('\n')}\n\t\t\t\t</div>`;
}

function buildSitemapEntries(publishedArticles) {
	return publishedArticles
		.map(
			(art) => `  <url>
    <loc>https://karaokeindo.com/artikel/${escapeHtml(art.slug)}.html</loc>
    <lastmod>${escapeHtml(art.dateModified || art.datePublished)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`
		)
		.join('\n');
}

function replaceBetweenMarkers(source, startMarker, endMarker, innerContent, indentBeforeEnd = '\t\t\t\t') {
	const startIdx = source.indexOf(startMarker);
	const endIdx = source.indexOf(endMarker);
	if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
		throw new Error(`Marker ${startMarker} / ${endMarker} not found.`);
	}
	const before = source.slice(0, startIdx + startMarker.length);
	const after = source.slice(endIdx);
	return `${before}\n${innerContent}\n${indentBeforeEnd}${after.trimStart()}`;
}

function generateArticleHtml(art, publishedArticles, today) {
	const canonical = `https://karaokeindo.com/artikel/${art.slug}.html`;
	const imageAbs = `https://karaokeindo.com/${art.coverImage}`;
	const titleEsc = escapeHtml(art.title);
	const descEsc = escapeHtml(art.excerpt);
	const catEsc = escapeHtml(art.category || 'Artikel');
	const altEsc = escapeHtml(art.coverAlt || art.title);
	const w = art.coverWidth || 1200;
	const h = art.coverHeight || 679;

	const jsonLd = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'LocalBusiness',
				'@id': 'https://karaokeindo.com/#business',
				name: 'Karaokeindo.com',
				alternateName: 'Karaokeindo',
				description:
					'Penyedia solusi software karaoke profesional portable (tanpa ribet instalasi) dengan integrasi YouTube, sinkronisasi Google Drive, Karaoke Player Dual Monitor, Sistem Kasir Billing Room & Panel Admin untuk venue di seluruh Indonesia.',
				url: 'https://karaokeindo.com/',
				image: 'https://karaokeindo.com/images/og-karaokeindo.jpg',
				email: 'karaokeindo99@gmail.com',
				telephone: ['+62-813-9895-2550', '+62-812-5000-0150', '+62-852-2583-0066'],
				priceRange: '$$',
				address: {
					'@type': 'PostalAddress',
					streetAddress: 'Jatiasih',
					addressLocality: 'Bekasi',
					addressRegion: 'Jawa Barat',
					addressCountry: 'ID'
				},
				areaServed: { '@type': 'Country', name: 'Indonesia' },
				openingHoursSpecification: [
					{
						'@type': 'OpeningHoursSpecification',
						dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
						opens: '08:00',
						closes: '22:00'
					}
				]
			},
			{
				'@type': 'BreadcrumbList',
				itemListElement: [
					{ '@type': 'ListItem', position: 1, name: 'Beranda', item: 'https://karaokeindo.com/' },
					{ '@type': 'ListItem', position: 2, name: 'Artikel', item: 'https://karaokeindo.com/artikel.html' },
					{ '@type': 'ListItem', position: 3, name: art.title, item: canonical }
				]
			},
			{
				'@type': 'Article',
				headline: art.title,
				description: art.excerpt,
				image: imageAbs,
				datePublished: art.datePublished || today,
				dateModified: art.dateModified || art.datePublished || today,
				author: { '@type': 'Organization', name: 'Karaokeindo.com' },
				publisher: { '@id': 'https://karaokeindo.com/#business' }
			}
		]
	};

	const sidebarItems = publishedArticles
		.slice(0, 8)
		.map((item) => {
			const activeAttr = item.slug === art.slug ? ' class="active"' : '';
			return `\t\t\t\t\t\t\t<li><a href="${escapeHtml(item.slug)}.html"${activeAttr}><span>${escapeHtml(item.title)}</span><span>&rarr;</span></a></li>`;
		})
		.join('\n');

	return `<!DOCTYPE html>
<html lang="id">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${titleEsc} | Karaokeindo.com</title>
	<meta name="description" content="${descEsc}">
	<meta name="keywords" content="software karaoke, aplikasi karaoke youtube, software karaoke portable, software karaoke google drive, program kasir karaoke, billing karaoke, software karaoke dual monitor, karaoke Indonesia, karaokeindo">
	<meta name="robots" content="index, follow">
	<link rel="canonical" href="${escapeHtml(canonical)}">
	<link rel="icon" type="image/svg+xml" href="../images/favicon.svg">

	<meta property="og:locale" content="id_ID">
	<meta property="og:type" content="article">
	<meta property="og:site_name" content="Karaokeindo.com">
	<meta property="og:title" content="${titleEsc} | Karaokeindo.com">
	<meta property="og:description" content="${descEsc}">
	<meta property="og:url" content="${escapeHtml(canonical)}">
	<meta property="og:image" content="${escapeHtml(imageAbs)}">
	<meta name="twitter:card" content="summary_large_image">
	<meta name="twitter:title" content="${titleEsc} | Karaokeindo.com">
	<meta name="twitter:description" content="${descEsc}">
	<meta name="twitter:image" content="${escapeHtml(imageAbs)}">

	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
	<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow+Semi+Condensed:wght@400;500;600;700&family=Barlow:wght@400;500;600;700&display=swap" rel="stylesheet">
	<link rel="stylesheet" href="../css/styles.css">

	<script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
	</script>
</head>
<body>
	<a class="skip-link" href="#main-content">Lewati ke konten utama</a>

	<!-- Top Utility Bar -->
	<div class="top-bar">
		<div class="container">
			<div class="top-bar-inner">
				<div class="top-bar-info">
					<span class="top-bar-item">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
						Setiap Hari, 08.00 &ndash; 22.00 WIB
					</span>
					<span class="top-bar-item">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
						Instalasi &amp; Support Seluruh Indonesia &bull; 100+ Venue di 50+ Kota
					</span>
				</div>
				<a href="tel:+6281398952550" class="top-bar-link" data-phone-track="topbar_phone">
					Hotline / WA: 0813 9895 2550
				</a>
			</div>
		</div>
	</div>

	<!-- Sticky Multi-Page Header -->
	<header class="site-header" id="siteHeader">
		<div class="container">
			<nav class="navbar" aria-label="Navigasi utama">
				<a href="../index.html" class="brand">
					<img src="../images/favicon.svg" alt="" width="38" height="38" class="brand-mark" aria-hidden="true">
					<span class="brand-text">
						<span class="brand-name">Karaokeindo.com</span>
						<span class="brand-sub">Software Karaoke &amp; Billing Profesional</span>
					</span>
				</a>

				<button class="nav-toggle" id="navToggle" type="button" aria-label="Buka menu navigasi" aria-expanded="false" aria-controls="navLinks">
					<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
						<line x1="3" y1="6" x2="21" y2="6"></line>
						<line x1="3" y1="12" x2="21" y2="12"></line>
						<line x1="3" y1="18" x2="21" y2="18"></line>
					</svg>
				</button>

				<ul class="nav-links" id="navLinks">
					<li><a href="../index.html">Beranda</a></li>
					<li><a href="../tentang-kami.html">Tentang Kami</a></li>
					<li class="nav-dropdown">
						<button type="button" class="nav-dropdown-btn" aria-expanded="false">
							Fitur
							<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
						</button>
						<ul class="nav-dropdown-menu">
							<li><a href="../fitur/karaoke-player.html">Karaoke Player &amp; YouTube Hybrid</a></li>
							<li><a href="../fitur/sistem-kasir-karaoke.html">Sistem Kasir &amp; Billing Room</a></li>
							<li><a href="../fitur/admin-manajemen.html">Panel Admin &amp; Inventori</a></li>
							<li><a href="../fitur/laporan-analitik.html">Dashboard Laporan &amp; Analitik</a></li>
							<li><a href="../fitur/touchscreen-mobile.html">Touchscreen, Equalizer &amp; Keyboard</a></li>
							<li><a href="../fitur/instalasi-support.html">Portable, Update Lagu &amp; Support</a></li>
							<li class="nav-dropdown-divider" aria-hidden="true"></li>
							<li><a href="../fitur.html" class="nav-dropdown-all">Lihat Semua Fitur &rarr;</a></li>
						</ul>
					</li>
					<li><a href="../harga.html">Harga</a></li>
					<li><a href="../klien.html">Klien</a></li>
					<li><a href="../galeri.html">Galeri</a></li>
					<li><a href="../artikel.html" class="active">Artikel</a></li>
					<li><a href="../hubungi-kami.html">Hubungi Kami</a></li>
					<li>
						<a href="https://wa.me/6281398952550?text=Hallo%20Karaokeindo.com%2C%20saya%20ingin%20konsultasi%20dan%20tanya%20mengenai%20software%20karaoke."
						   class="nav-cta"
						   target="_blank"
						   rel="noopener noreferrer"
						   data-wa-track="navbar_cta">
							WhatsApp
						</a>
					</li>
				</ul>
			</nav>
		</div>
	</header>
	<main id="main-content">
		<section class="page-hero">
			<img src="../${escapeHtml(art.coverImage)}" alt="" width="${w}" height="${h}" class="page-hero-bg" aria-hidden="true">
			<div class="page-hero-scrim" aria-hidden="true"></div>
			<div class="container">
				<ol class="breadcrumb" aria-label="Breadcrumb">
					<li><a href="../index.html">Beranda</a></li><li aria-hidden="true">/</li><li><a href="../artikel.html">Artikel</a></li><li aria-hidden="true">/</li><li aria-current="page">${catEsc}</li>
				</ol>
				<h1>${titleEsc}</h1>
				<p>${descEsc}</p>
			</div>
		</section>

		<section class="section">
			<div class="container">
				<div class="detail-layout">
					<article class="detail-main">
						<figure class="detail-cover">
							<img src="../${escapeHtml(art.coverImage)}" alt="${altEsc}" width="${w}" height="${h}">
						</figure>
						<div class="detail-prose">
${art.contentHtml}
						</div>
					</article>

					<aside class="sidebar">
						<div class="sidebar-card sidebar-card-dark">
							<h3>Konsultasi Sistem Karaoke</h3>
							<p>Ingin merencanakan instalasi baru atau upgrade software karaoke lama di venue Anda?</p>
							<a href="https://wa.me/6281398952550?text=Hallo%20Karaokeindo.com%2C%20saya%20ingin%20konsultasi%20mengenai%20software%20karaoke." class="btn btn-wa" style="width: 100%;" target="_blank" rel="noopener noreferrer" data-wa-track="article_sidebar_wa"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.97.57 3.81 1.56 5.36L2.5 22l4.8-1.26A9.96 9.96 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2zm5.79 14.12c-.24.68-1.41 1.3-1.95 1.38-.51.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.68-.63-2.96-1.28-4.89-4.27-5.04-4.47-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.09 1.33 2.39 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.67-.15.27.1 1.72.81 2.02.96.3.15.49.22.57.35.07.12.07.72-.17 1.4z"/></svg> Hubungi via WhatsApp</a>
						</div>

						<div class="sidebar-card">
							<h3>Artikel Lainnya</h3>
							<ul class="sidebar-nav">
${sidebarItems}
							</ul>
						</div>
					</aside>
				</div>
			</div>
		</section>

		<!-- Corporate CTA Banner -->
		<section class="cta-banner" aria-label="Konsultasi dan demo software karaoke">
			<img src="../images/banner-karaoke-audio.webp"
				 alt="Perangkat audio profesional, mixer digital, dan mikrofon ruang karaoke Karaokeindo"
				 width="1366"
				 height="762"
				 loading="lazy"
				 decoding="async"
				 class="cta-banner-bg">
			<div class="cta-banner-scrim" aria-hidden="true"></div>
			<div class="container">
				<div class="cta-banner-content">
					<div class="cta-banner-text">
						<span class="eyebrow eyebrow-light">Konsultasi &amp; Live Demo &bull; 0813 9895 2550</span>
						<h2>Siap Tingkatkan Operasional Bisnis Karaoke Anda?</h2>
						<p>Diskusikan jumlah room, konsep cafe atau family karaoke, dan jadwal demo langsung bersama tim Karaokeindo.com untuk solusi paling efisien.</p>
					</div>
					<div class="cta-banner-actions">
						<a href="https://wa.me/6281398952550?text=Hallo%20Karaokeindo.com%2C%20saya%20mau%20konsultasi%20dan%20minta%20demo%20software%20karaoke."
						   class="btn btn-wa"
						   target="_blank"
						   rel="noopener noreferrer"
						   data-wa-track="banner_cta">
							<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.97.57 3.81 1.56 5.36L2.5 22l4.8-1.26A9.96 9.96 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2zm5.79 14.12c-.24.68-1.41 1.3-1.95 1.38-.51.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.68-.63-2.96-1.28-4.89-4.27-5.04-4.47-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.09 1.33 2.39 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.67-.15.27.1 1.72.81 2.02.96.3.15.49.22.57.35.07.12.07.72-.17 1.4z"/></svg>
							Hubungi WA 0813 9895 2550
						</a>
					</div>
				</div>
			</div>
		</section>
	</main>
	<!-- 4-Column Corporate Footer -->
	<footer class="site-footer">
		<div class="container">
			<div class="footer-grid-4">
				<div>
					<div class="footer-brand">
						<img src="../images/favicon.svg" alt="" width="34" height="34" aria-hidden="true">
						<span class="footer-brand-name">Karaokeindo.com</span>
					</div>
					<p class="footer-desc">
						Solusi software karaoke portable (tanpa ribet instalasi) dengan pemutar lagu lokal, integrasi YouTube, sinkronisasi Google Drive, Kasir Billing Room &amp; Panel Admin untuk venue di seluruh Indonesia.
					</p>
				</div>

				<div class="footer-col">
					<h3>Modul &amp; Layanan</h3>
					<ul class="footer-links">
						<li><a href="../fitur/karaoke-player.html">Karaoke Player &amp; YouTube Hybrid</a></li>
						<li><a href="../fitur/sistem-kasir-karaoke.html">Sistem Kasir &amp; Billing Room</a></li>
						<li><a href="../fitur/admin-manajemen.html">Panel Admin &amp; Inventori</a></li>
						<li><a href="../fitur/laporan-analitik.html">Dashboard Laporan &amp; Analitik</a></li>
						<li><a href="../fitur/touchscreen-mobile.html">Touchscreen, Equalizer &amp; Keyboard</a></li>
						<li><a href="../fitur/instalasi-support.html">Portable, Update Lagu &amp; Support</a></li>
					</ul>
				</div>

				<div class="footer-col">
					<h3>Tautan Penting</h3>
					<ul class="footer-links">
						<li><a href="../tentang-kami.html">Tentang Kami</a></li>
						<li><a href="../harga.html">Paket Harga &amp; Coba Gratis</a></li>
						<li><a href="../klien.html">Klien &amp; Venue Terpercaya</a></li>
						<li><a href="../galeri.html">Galeri Tampilan Software</a></li>
						<li><a href="../artikel.html">Artikel &amp; Panduan</a></li>
						<li><a href="../hubungi-kami.html">Hubungi Kami &amp; FAQ</a></li>
						<li><a href="../syarat-ketentuan.html">Syarat &amp; Ketentuan</a></li>
						<li><a href="../kebijakan-privasi.html">Kebijakan Privasi</a></li>
					</ul>
				</div>

				<div class="footer-col">
					<h3>Lokasi &amp; Kontak</h3>
					<ul class="footer-links">
						<li>Jatiasih, Kota Bekasi, Jawa Barat, Indonesia</li>
						<li>WA Utama: <a href="tel:+6281398952550" data-phone-track="footer_wa">0813 9895 2550</a></li>
						<li>Telp / WA: <a href="tel:+6281250000150" data-phone-track="footer_phone1">0812 5000 0150</a> / <a href="tel:+6285225830066" data-phone-track="footer_phone2">0852 2583 0066</a></li>
						<li>Email: <a href="mailto:karaokeindo99@gmail.com" data-email-track="footer_email">karaokeindo99@gmail.com</a></li>
						<li>Layanan Konsultasi: 08.00 &ndash; 22.00 WIB</li>
					</ul>
				</div>
			</div>

			<div class="footer-bottom">
				<p style="margin: 0;">&copy; 2026 Karaokeindo.com. All rights reserved.</p>
				<p style="margin: 0;">Dipercaya 100+ Venue Karaoke di 50+ Kota Indonesia</p>
			</div>
		</div>
	</footer>

	<!-- Floating WhatsApp Button -->
	<div class="whatsapp-container">
		<span class="whatsapp-label">Konsultasi via WhatsApp</span>
		<a href="https://wa.me/6281398952550?text=Hallo%2C%20Saya%20mau%20tanya-tanya%20mengenai%20software%20karaokenya."
		   class="whatsapp-float"
		   id="whatsappButton"
		   target="_blank"
		   rel="noopener noreferrer"
		   aria-label="Hubungi Karaokeindo.com melalui WhatsApp"
		   data-wa-track="floating_button">
			<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
				<path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.97.57 3.81 1.56 5.36L2.5 22l4.8-1.26A9.96 9.96 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2zm5.79 14.12c-.24.68-1.41 1.3-1.95 1.38-.51.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.68-.63-2.96-1.28-4.89-4.27-5.04-4.47-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.09 1.33 2.39 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.67-.15.27.1 1.72.81 2.02.96.3.15.49.22.57.35.07.12.07.72-.17 1.4z"/>
			</svg>
		</a>
	</div>

	<script src="../js/main.js" defer></script>
</body>
</html>
`;
}

function main() {
	const today = getTodayWib();
	const articlesPath = path.join(ROOT, 'data/articles.json');
	const articles = JSON.parse(fs.readFileSync(articlesPath, 'utf8'));

	const due = articles.filter((a) => a.status === 'scheduled' && (a.datePublished || '') <= today);
	if (due.length === 0) {
		console.log(`No scheduled articles due on or before ${today}.`);
		return;
	}

	for (const art of due) {
		art.status = 'published';
		art.dateModified = today;
		console.log(`Publishing scheduled article: ${art.slug} (${art.datePublished})`);
	}

	const sorted = [...articles].sort((a, b) => (b.datePublished || '').localeCompare(a.datePublished || ''));
	const published = sorted.filter((a) => a.status === 'published');

	fs.writeFileSync(articlesPath, JSON.stringify(sorted, null, 2) + '\n', 'utf8');

	const artikelHtmlPath = path.join(ROOT, 'artikel.html');
	const indexHtmlPath = path.join(ROOT, 'index.html');
	const sitemapPath = path.join(ROOT, 'sitemap.xml');

	const newArtikelHtml = replaceBetweenMarkers(
		fs.readFileSync(artikelHtmlPath, 'utf8'),
		'<!-- ARTICLES_GRID_START -->',
		'<!-- ARTICLES_GRID_END -->',
		buildArticlesGridHtml(published)
	);
	fs.writeFileSync(artikelHtmlPath, newArtikelHtml, 'utf8');

	const newIndexHtml = replaceBetweenMarkers(
		fs.readFileSync(indexHtmlPath, 'utf8'),
		'<!-- ARTICLES_GRID_START -->',
		'<!-- ARTICLES_GRID_END -->',
		buildArticlesGridHtml(published.slice(0, 3))
	);
	fs.writeFileSync(indexHtmlPath, newIndexHtml, 'utf8');

	const newSitemap = replaceBetweenMarkers(
		fs.readFileSync(sitemapPath, 'utf8'),
		'<!-- ARTICLES_SITEMAP_START -->',
		'<!-- ARTICLES_SITEMAP_END -->',
		buildSitemapEntries(published),
		'  '
	);
	fs.writeFileSync(sitemapPath, newSitemap, 'utf8');

	for (const art of published) {
		const outPath = path.join(ROOT, 'artikel', `${art.slug}.html`);
		fs.writeFileSync(outPath, generateArticleHtml(art, published, today), 'utf8');
	}

	console.log(`Published ${due.length} article(s). Total published: ${published.length}.`);
}

main();
