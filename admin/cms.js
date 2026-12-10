(() => {
	'use strict';

	const OWNER = 'yendry-hub';
	const REPO = 'karaokeindo';
	const STORAGE_KEY = 'karaokeindo_cms_token';

	const state = {
		token: '',
		branch: 'main',
		user: null,
		articles: [],
		editingSlug: null, // null = new article, string = existing slug
		isHtmlMode: false,
		pendingUploads: new Map(), // repoPath -> { base64, dataUrl }
		pendingCoverPath: null
	};

	// DOM Elements
	const $ = (id) => document.getElementById(id);
	const loginView = $('loginView');
	const appView = $('appView');
	const listView = $('listView');
	const editorView = $('editorView');

	const loginForm = $('loginForm');
	const tokenInput = $('tokenInput');
	const rememberToken = $('rememberToken');
	const toggleTokenVis = $('toggleTokenVis');
	const loginError = $('loginError');
	const loginBtn = $('loginBtn');

	const userBadge = $('userBadge');
	const logoutBtn = $('logoutBtn');
	const newArticleBtn = $('newArticleBtn');
	const refreshBtn = $('refreshBtn');
	const searchInput = $('searchInput');
	const articlesList = $('articlesList');

	const statTotal = $('statTotal');
	const statPublished = $('statPublished');
	const statDraft = $('statDraft');

	const backToListBtn = $('backToListBtn');
	const previewBtn = $('previewBtn');
	const savePublishBtn = $('savePublishBtn');

	const artTitle = $('artTitle');
	const artSlug = $('artSlug');
	const artStatus = $('artStatus');
	const artDate = $('artDate');
	const artCategory = $('artCategory');
	const artMetaLabel = $('artMetaLabel');
	const artExcerpt = $('artExcerpt');
	const excerptCount = $('excerptCount');

	const coverPreviewImg = $('coverPreviewImg');
	const coverFileInput = $('coverFileInput');
	const pendingCoverNote = $('pendingCoverNote');
	const artCoverSelect = $('artCoverSelect');
	const artCoverAlt = $('artCoverAlt');

	const toggleHtmlBtn = $('toggleHtmlBtn');
	const wysiwygWrap = $('wysiwygWrap');
	const wysiwygToolbar = $('wysiwygToolbar');
	const richEditor = $('richEditor');
	const htmlEditor = $('htmlEditor');
	const inlineImgInput = $('inlineImgInput');
	const insertCalloutBtn = $('insertCalloutBtn');
	const insertLinkBtn = $('insertLinkBtn');
	const insertInlineImgBtn = $('insertInlineImgBtn');

	const previewModal = $('previewModal');
	const previewBody = $('previewBody');
	const closePreviewBtn = $('closePreviewBtn');
	const closePreviewBackdrop = $('closePreviewBackdrop');

	const loadingOverlay = $('loadingOverlay');
	const loadingText = $('loadingText');
	const toastEl = $('toast');

	// --- Utilities ---
	function utf8ToBase64(str) {
		const bytes = new TextEncoder().encode(str);
		let bin = '';
		const chunk = 0x8000;
		for (let i = 0; i < bytes.length; i += chunk) {
			bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
		}
		return btoa(bin);
	}

	function base64ToUtf8(b64) {
		const bin = atob(b64.replace(/\s/g, ''));
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) {
			bytes[i] = bin.charCodeAt(i);
		}
		return new TextDecoder('utf-8').decode(bytes);
	}

	function escapeHtml(str) {
		return String(str || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	}

	function slugify(text) {
		return String(text || '')
			.toLowerCase()
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 80);
	}

	function todayIso() {
		const d = new Date();
		const yyyy = d.getFullYear();
		const mm = String(d.getMonth() + 1).padStart(2, '0');
		const dd = String(d.getDate()).padStart(2, '0');
		return `${yyyy}-${mm}-${dd}`;
	}

	let toastTimer = null;
	function showToast(msg, type = 'info') {
		toastEl.textContent = msg;
		toastEl.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
		toastEl.classList.remove('hidden');
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 5000);
	}

	function setLoading(show, text = 'Menyimpan perubahan ke GitHub...') {
		loadingText.textContent = text;
		loadingOverlay.classList.toggle('hidden', !show);
	}

	// --- GitHub API ---
	async function ghFetch(endpoint, options = {}) {
		const url = endpoint.startsWith('http')
			? endpoint
			: `https://api.github.com/repos/${OWNER}/${REPO}${endpoint}`;
		const res = await fetch(url, {
			...options,
			headers: {
				'Authorization': `Bearer ${state.token}`,
				'Accept': 'application/vnd.github+json',
				'X-GitHub-Api-Version': '2022-11-28',
				...(options.headers || {})
			}
		});
		if (!res.ok) {
			let errMsg = `GitHub API Error (${res.status})`;
			try {
				const data = await res.json();
				if (data && data.message) errMsg = data.message;
			} catch (_) {}
			throw new Error(errMsg);
		}
		return res.json();
	}

	async function getFileText(path) {
		const data = await ghFetch(`/contents/${path}?ref=${encodeURIComponent(state.branch)}&_t=${Date.now()}`);
		return base64ToUtf8(data.content);
	}

	async function atomicCommit(message, filesToWrite, pathsToDelete = []) {
		const refData = await ghFetch(`/git/ref/heads/${encodeURIComponent(state.branch)}`);
		const parentCommitSha = refData.object.sha;
		const commitData = await ghFetch(`/git/commits/${parentCommitSha}`);
		const baseTreeSha = commitData.tree.sha;

		const treeEntries = [];

		for (const file of filesToWrite) {
			const blob = await ghFetch('/git/blobs', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					content: file.encoding === 'base64' ? file.content : utf8ToBase64(file.content),
					encoding: 'base64'
				})
			});
			treeEntries.push({
				path: file.path,
				mode: '100644',
				type: 'blob',
				sha: blob.sha
			});
		}

		for (const delPath of pathsToDelete) {
			treeEntries.push({
				path: delPath,
				mode: '100644',
				type: 'blob',
				sha: null
			});
		}

		const newTree = await ghFetch('/git/trees', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				base_tree: baseTreeSha,
				tree: treeEntries
			})
		});

		const newCommit = await ghFetch('/git/commits', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				message,
				tree: newTree.sha,
				parents: [parentCommitSha]
			})
		});

		await ghFetch(`/git/refs/heads/${encodeURIComponent(state.branch)}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ sha: newCommit.sha })
		});

		return newCommit.sha;
	}

	// --- Auth ---
	async function authenticate(token) {
		state.token = token.trim();
		const [user, repo] = await Promise.all([
			ghFetch('https://api.github.com/user'),
			ghFetch('')
		]);
		if (!repo.permissions || !repo.permissions.push) {
			throw new Error('Token valid, tetapi tidak memiliki izin tulis (Contents: Read and write) ke repository yendry-hub/karaokeindo.');
		}
		state.user = user;
		state.branch = repo.default_branch || 'main';
		renderUserBadge();
	}

	function renderUserBadge() {
		if (!state.user) return;
		userBadge.innerHTML = `
			<img src="${escapeHtml(state.user.avatar_url)}" alt="">
			<span>@${escapeHtml(state.user.login)}</span>
		`;
	}

	function saveToken(token, remember) {
		if (remember) {
			localStorage.setItem(STORAGE_KEY, token);
			sessionStorage.removeItem(STORAGE_KEY);
		} else {
			sessionStorage.setItem(STORAGE_KEY, token);
			localStorage.removeItem(STORAGE_KEY);
		}
	}

	function clearToken() {
		localStorage.removeItem(STORAGE_KEY);
		sessionStorage.removeItem(STORAGE_KEY);
	}

	// --- Load Articles ---
	async function loadArticles() {
		articlesList.innerHTML = '<div class="loading-box">Memuat daftar artikel dari GitHub...</div>';
		try {
			const raw = await getFileText('data/articles.json');
			state.articles = JSON.parse(raw);
		} catch (err) {
			articlesList.innerHTML = `<div class="empty-box">Gagal memuat artikel: ${escapeHtml(err.message)}</div>`;
			return;
		}
		renderArticlesList();
	}

	function getSortedArticles(articles) {
		return [...articles].sort((a, b) => (b.datePublished || '').localeCompare(a.datePublished || ''));
	}

	function renderArticlesList() {
		const q = searchInput.value.trim().toLowerCase();
		const sorted = getSortedArticles(state.articles);
		const filtered = sorted.filter((a) =>
			!q ||
			a.title.toLowerCase().includes(q) ||
			(a.category || '').toLowerCase().includes(q) ||
			a.slug.toLowerCase().includes(q)
		);

		const pubCount = state.articles.filter((a) => a.status === 'published').length;
		statTotal.textContent = state.articles.length;
		statPublished.textContent = pubCount;
		statDraft.textContent = state.articles.length - pubCount;

		if (filtered.length === 0) {
			articlesList.innerHTML = '<div class="empty-box">Belum ada artikel yang cocok. Klik "+ Tulis Artikel Baru" untuk memulai.</div>';
			return;
		}

		articlesList.innerHTML = filtered.map((art) => {
			const status = art.status || 'published';
			const isPublished = status === 'published';
			const badgeClass = status === 'published' ? 'badge-published' : status === 'scheduled' ? 'badge-scheduled' : 'badge-draft';
			const badgeText = status === 'published' ? 'Published' : status === 'scheduled' ? 'Terjadwal' : 'Draft';
			const thumb = art.coverImage ? `../${art.coverImage}` : '../images/hero-karaoke-lounge.webp';
			return `
				<div class="article-row">
					<img class="article-row-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy">
					<div class="article-row-info">
						<h3>${escapeHtml(art.title)}</h3>
						<div class="article-row-meta">
							<span class="badge ${badgeClass}">${badgeText}</span>
							<span>${escapeHtml(art.category || 'Artikel')}</span>
							<span>&bull;</span>
							<span>${escapeHtml(art.datePublished || '')}</span>
							<span>&bull;</span>
							<span><code>artikel/${escapeHtml(art.slug)}.html</code></span>
						</div>
					</div>
					<div class="article-row-actions">
						<button type="button" class="btn btn-outline btn-sm" data-edit="${escapeHtml(art.slug)}">Edit</button>
						${isPublished ? `<a href="../artikel/${escapeHtml(art.slug)}.html" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">Lihat &nearr;</a>` : ''}
						<button type="button" class="btn btn-danger btn-sm" data-delete="${escapeHtml(art.slug)}">Hapus</button>
					</div>
				</div>
			`;
		}).join('');
	}

	// --- Editor ---
	function openEditor(slug = null) {
		state.editingSlug = slug;
		state.pendingUploads.clear();
		state.pendingCoverPath = null;
		pendingCoverNote.classList.add('hidden');
		pendingCoverNote.textContent = '';

		if (slug) {
			const art = state.articles.find((a) => a.slug === slug);
			if (!art) return;
			artTitle.value = art.title || '';
			artSlug.value = art.slug || '';
			artStatus.value = art.status || 'published';
			artDate.value = art.datePublished || todayIso();
			artCategory.value = art.category || '';
			artMetaLabel.value = art.metaLabel || '';
			artExcerpt.value = art.excerpt || '';
			artCoverAlt.value = art.coverAlt || '';

			const cover = art.coverImage || 'images/hero-karaoke-lounge.webp';
			if ([...artCoverSelect.options].some((o) => o.value === cover)) {
				artCoverSelect.value = cover;
			}
			coverPreviewImg.src = `../${cover}`;
			richEditor.innerHTML = art.contentHtml || '';
			htmlEditor.value = art.contentHtml || '';
		} else {
			artTitle.value = '';
			artSlug.value = '';
			artStatus.value = 'published';
			artDate.value = todayIso();
			artCategory.value = 'Panduan Bisnis';
			artMetaLabel.value = 'Panduan Bisnis • Tips Venue';
			artExcerpt.value = '';
			artCoverAlt.value = '';
			artCoverSelect.value = 'images/hero-karaoke-lounge.webp';
			coverPreviewImg.src = '../images/hero-karaoke-lounge.webp';
			richEditor.innerHTML = '<p>Tulis paragraf pembuka artikel di sini...</p><h2>1. Subjudul Pertama</h2><p>Jelaskan poin pertama secara ringkas dan jelas.</p>';
			htmlEditor.value = richEditor.innerHTML;
		}

		setHtmlMode(false);
		updateExcerptCounter();
		listView.classList.add('hidden');
		editorView.classList.remove('hidden');
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function setHtmlMode(enableHtml) {
		if (enableHtml) {
			htmlEditor.value = richEditor.innerHTML.trim();
			wysiwygWrap.classList.add('hidden');
			htmlEditor.classList.remove('hidden');
			toggleHtmlBtn.textContent = 'Mode Visual';
		} else {
			richEditor.innerHTML = htmlEditor.value;
			htmlEditor.classList.add('hidden');
			wysiwygWrap.classList.remove('hidden');
			toggleHtmlBtn.textContent = 'Mode HTML';
		}
		state.isHtmlMode = enableHtml;
	}

	function getEditorHtml() {
		let html = state.isHtmlMode ? htmlEditor.value : richEditor.innerHTML;
		// Replace any pending inline image preview data-URLs with clean relative repo paths
		const temp = document.createElement('div');
		temp.innerHTML = html;
		temp.querySelectorAll('img[data-cms-path]').forEach((img) => {
			const repoPath = img.getAttribute('data-cms-path');
			img.setAttribute('src', `../${repoPath}`);
			img.removeAttribute('data-cms-path');
		});
		return temp.innerHTML.trim();
	}

	function updateExcerptCounter() {
		excerptCount.textContent = artExcerpt.value.length;
	}

	function readFileAsBase64AndDataUrl(file) {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => {
				const dataUrl = reader.result;
				const base64 = dataUrl.split(',')[1];
				resolve({ dataUrl, base64 });
			};
			reader.onerror = reject;
			reader.readAsDataURL(file);
		});
	}

	// --- HTML & Sitemap Builders ---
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
		return publishedArticles.map((art) => `  <url>
    <loc>https://karaokeindo.com/artikel/${escapeHtml(art.slug)}.html</loc>
    <lastmod>${escapeHtml(art.dateModified || art.datePublished || todayIso())}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`).join('\n');
	}

	function replaceBetweenMarkers(source, startMarker, endMarker, innerContent) {
		const startIdx = source.indexOf(startMarker);
		const endIdx = source.indexOf(endMarker);
		if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
			throw new Error(`Marker ${startMarker} tidak ditemukan di file target.`);
		}
		const before = source.slice(0, startIdx + startMarker.length);
		const after = source.slice(endIdx);
		return `${before}\n${innerContent}\n\t\t\t\t${after.trimStart()}`;
	}

	function replaceSitemapMarkers(source, startMarker, endMarker, innerContent) {
		const startIdx = source.indexOf(startMarker);
		const endIdx = source.indexOf(endMarker);
		if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
			throw new Error(`Marker ${startMarker} tidak ditemukan di sitemap.xml.`);
		}
		const before = source.slice(0, startIdx + startMarker.length);
		const after = source.slice(endIdx);
		return `${before}\n${innerContent}\n  ${after.trimStart()}`;
	}

	function generateArticleHtml(art, publishedArticles) {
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
					description: 'Penyedia solusi software karaoke profesional portable (tanpa ribet instalasi) dengan integrasi YouTube, sinkronisasi Google Drive, Karaoke Player Dual Monitor, Sistem Kasir Billing Room & Panel Admin untuk venue di seluruh Indonesia.',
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
					openingHoursSpecification: [{
						'@type': 'OpeningHoursSpecification',
						dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
						opens: '08:00',
						closes: '22:00'
					}]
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
					datePublished: art.datePublished || todayIso(),
					dateModified: art.dateModified || art.datePublished || todayIso(),
					author: { '@type': 'Organization', name: 'Karaokeindo.com' },
					publisher: { '@id': 'https://karaokeindo.com/#business' }
				}
			]
		};

		const sidebarItems = publishedArticles.slice(0, 8).map((item) => {
			const activeAttr = item.slug === art.slug ? ' class="active"' : '';
			return `\t\t\t\t\t\t\t<li><a href="${escapeHtml(item.slug)}.html"${activeAttr}><span>${escapeHtml(item.title)}</span><span>&rarr;</span></a></li>`;
		}).join('\n');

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

	// --- Publish / Delete ---
	async function syncSiteAndCommit(updatedArticles, commitMessage, extraFiles = [], deletePaths = []) {
		const sorted = getSortedArticles(updatedArticles);
		const published = sorted.filter((a) => a.status === 'published');

		setLoading(true, 'Mengambil template halaman terbaru...');
		const [artikelPage, indexPage, sitemapXml] = await Promise.all([
			getFileText('artikel.html'),
			getFileText('index.html'),
			getFileText('sitemap.xml')
		]);

		const newArtikelPage = replaceBetweenMarkers(
			artikelPage,
			'<!-- ARTICLES_GRID_START -->',
			'<!-- ARTICLES_GRID_END -->',
			buildArticlesGridHtml(published)
		);

		const newIndexPage = replaceBetweenMarkers(
			indexPage,
			'<!-- ARTICLES_GRID_START -->',
			'<!-- ARTICLES_GRID_END -->',
			buildArticlesGridHtml(published.slice(0, 3))
		);

		const newSitemapXml = replaceSitemapMarkers(
			sitemapXml,
			'<!-- ARTICLES_SITEMAP_START -->',
			'<!-- ARTICLES_SITEMAP_END -->',
			buildSitemapEntries(published)
		);

		const filesToWrite = [
			...extraFiles,
			{ path: 'data/articles.json', content: JSON.stringify(sorted, null, 2) + '\n', encoding: 'utf-8' },
			{ path: 'artikel.html', content: newArtikelPage, encoding: 'utf-8' },
			{ path: 'index.html', content: newIndexPage, encoding: 'utf-8' },
			{ path: 'sitemap.xml', content: newSitemapXml, encoding: 'utf-8' }
		];

		for (const art of published) {
			filesToWrite.push({
				path: `artikel/${art.slug}.html`,
				content: generateArticleHtml(art, published),
				encoding: 'utf-8'
			});
		}

		setLoading(true, 'Menyimpan & mempublish ke GitHub...');
		await atomicCommit(commitMessage, filesToWrite, deletePaths);
		state.articles = sorted;
	}

	async function handleSaveAndPublish() {
		const title = artTitle.value.trim();
		const slug = slugify(artSlug.value.trim() || title);
		const excerpt = artExcerpt.value.trim();
		const category = artCategory.value.trim() || 'Artikel';
		const metaLabel = artMetaLabel.value.trim() || `${category} • Karaokeindo.com`;
		const datePublished = artDate.value || todayIso();
		const status = artStatus.value;
		const contentHtml = getEditorHtml();

		if (!title || !slug || !excerpt || !contentHtml) {
			showToast('Mohon lengkapi Judul, Slug, Ringkasan, dan Konten artikel.', 'error');
			return;
		}

		artSlug.value = slug;
		const duplicate = state.articles.find((a) => a.slug === slug && a.slug !== state.editingSlug);
		if (duplicate) {
			showToast(`Slug "${slug}" sudah dipakai artikel lain. Gunakan slug berbeda.`, 'error');
			return;
		}

		const coverImage = state.pendingCoverPath || artCoverSelect.value;
		const coverAlt = artCoverAlt.value.trim() || title;

		const newArticle = {
			slug,
			title,
			category,
			metaLabel,
			excerpt,
			coverImage,
			coverAlt,
			coverWidth: 1200,
			coverHeight: 679,
			datePublished,
			dateModified: todayIso(),
			status,
			contentHtml
		};

		const updatedArticles = state.articles.filter((a) => a.slug !== state.editingSlug);
		updatedArticles.push(newArticle);

		const extraFiles = [];
		for (const [repoPath, fileData] of state.pendingUploads.entries()) {
			extraFiles.push({
				path: repoPath,
				content: fileData.base64,
				encoding: 'base64'
			});
		}

		const pathsToDelete = [];
		if ((state.editingSlug && state.editingSlug !== slug) || status !== 'published') {
			const oldSlug = state.editingSlug || slug;
			if (state.articles.some((a) => a.slug === oldSlug && a.status === 'published')) {
				pathsToDelete.push(`artikel/${oldSlug}.html`);
			}
		}

		try {
			await syncSiteAndCommit(
				updatedArticles,
				`CMS: ${state.editingSlug ? 'Update' : 'Publish'} artikel "${title}"`,
				extraFiles,
				pathsToDelete
			);
			state.pendingUploads.clear();
			state.pendingCoverPath = null;
			editorView.classList.add('hidden');
			listView.classList.remove('hidden');
			renderArticlesList();
			showToast('Berhasil! Perubahan tersimpan di GitHub & akan live di karaokeindo.com dalam ±30–60 detik.', 'success');
		} catch (err) {
			showToast(`Gagal mempublish: ${err.message}`, 'error');
		} finally {
			setLoading(false);
		}
	}

	async function handleDeleteArticle(slug) {
		const art = state.articles.find((a) => a.slug === slug);
		if (!art) return;
		if (!confirm(`Yakin ingin menghapus artikel "${art.title}"? File artikel/${slug}.html juga akan dihapus.`)) {
			return;
		}

		const updatedArticles = state.articles.filter((a) => a.slug !== slug);
		const pathsToDelete = art.status === 'published' ? [`artikel/${slug}.html`] : [];

		try {
			await syncSiteAndCommit(
				updatedArticles,
				`CMS: Hapus artikel "${art.title}"`,
				[],
				pathsToDelete
			);
			renderArticlesList();
			showToast('Artikel berhasil dihapus dari website.', 'success');
		} catch (err) {
			showToast(`Gagal menghapus: ${err.message}`, 'error');
		} finally {
			setLoading(false);
		}
	}

	// --- Event Listeners ---
	toggleTokenVis.addEventListener('click', () => {
		tokenInput.type = tokenInput.type === 'password' ? 'text' : 'password';
	});

	loginForm.addEventListener('submit', async (e) => {
		e.preventDefault();
		loginError.classList.add('hidden');
		const token = tokenInput.value.trim();
		if (!token) return;

		loginBtn.disabled = true;
		loginBtn.textContent = 'Memeriksa token...';
		try {
			await authenticate(token);
			saveToken(token, rememberToken.checked);
			loginView.classList.add('hidden');
			appView.classList.remove('hidden');
			await loadArticles();
		} catch (err) {
			loginError.textContent = err.message || 'Token tidak valid.';
			loginError.classList.remove('hidden');
		} finally {
			loginBtn.disabled = false;
			loginBtn.textContent = 'Masuk ke CMS';
		}
	});

	logoutBtn.addEventListener('click', () => {
		clearToken();
		state.token = '';
		state.user = null;
		tokenInput.value = '';
		appView.classList.add('hidden');
		loginView.classList.remove('hidden');
	});

	newArticleBtn.addEventListener('click', () => openEditor(null));
	refreshBtn.addEventListener('click', loadArticles);
	searchInput.addEventListener('input', renderArticlesList);

	articlesList.addEventListener('click', (e) => {
		const editBtn = e.target.closest('[data-edit]');
		if (editBtn) {
			openEditor(editBtn.getAttribute('data-edit'));
			return;
		}
		const delBtn = e.target.closest('[data-delete]');
		if (delBtn) {
			handleDeleteArticle(delBtn.getAttribute('data-delete'));
		}
	});

	backToListBtn.addEventListener('click', () => {
		editorView.classList.add('hidden');
		listView.classList.remove('hidden');
	});

	artTitle.addEventListener('input', () => {
		if (!state.editingSlug) {
			artSlug.value = slugify(artTitle.value);
		}
	});

	artExcerpt.addEventListener('input', updateExcerptCounter);

	artCoverSelect.addEventListener('change', () => {
		state.pendingCoverPath = null;
		pendingCoverNote.classList.add('hidden');
		coverPreviewImg.src = `../${artCoverSelect.value}`;
	});

	coverFileInput.addEventListener('change', async (e) => {
		const file = e.target.files[0];
		if (!file) return;
		const ext = (file.name.split('.').pop() || 'webp').toLowerCase().replace(/[^a-z0-9]/g, '');
		const baseSlug = slugify(artSlug.value || artTitle.value || 'cover');
		const repoPath = `images/artikel/${baseSlug}-${Date.now()}.${ext}`;
		const data = await readFileAsBase64AndDataUrl(file);
		state.pendingUploads.set(repoPath, data);
		state.pendingCoverPath = repoPath;
		coverPreviewImg.src = data.dataUrl;
		pendingCoverNote.textContent = `Siap diunggah saat publish: ${repoPath}`;
		pendingCoverNote.classList.remove('hidden');
		coverFileInput.value = '';
	});

	// WYSIWYG Toolbar
	wysiwygToolbar.addEventListener('click', (e) => {
		const btn = e.target.closest('button[data-cmd]');
		if (!btn) return;
		e.preventDefault();
		const cmd = btn.getAttribute('data-cmd');
		const val = btn.getAttribute('data-val');
		richEditor.focus();
		document.execCommand(cmd, false, val || null);
	});

	insertCalloutBtn.addEventListener('click', () => {
		richEditor.focus();
		const html = '<div class="callout-box"><strong>Tips Penting</strong><p>Tulis catatan atau ringkasan penting di sini.</p></div><p></p>';
		document.execCommand('insertHTML', false, html);
	});

	insertLinkBtn.addEventListener('click', () => {
		const url = prompt('Masukkan URL tujuan (contoh: https://karaokeindo.com/harga.html):');
		if (!url) return;
		richEditor.focus();
		document.execCommand('createLink', false, url);
	});

	insertInlineImgBtn.addEventListener('click', () => inlineImgInput.click());

	inlineImgInput.addEventListener('change', async (e) => {
		const file = e.target.files[0];
		if (!file) return;
		const cleanName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-');
		const repoPath = `images/artikel/${Date.now()}-${cleanName}`;
		const data = await readFileAsBase64AndDataUrl(file);
		state.pendingUploads.set(repoPath, data);
		richEditor.focus();
		const alt = prompt('Masukkan deskripsi singkat gambar (Alt Text):', file.name.replace(/\.[^.]+$/, '')) || 'Ilustrasi artikel Karaokeindo';
		document.execCommand('insertHTML', false, `<img src="${data.dataUrl}" data-cms-path="${repoPath}" alt="${escapeHtml(alt)}"><p></p>`);
		inlineImgInput.value = '';
	});

	toggleHtmlBtn.addEventListener('click', () => setHtmlMode(!state.isHtmlMode));

	previewBtn.addEventListener('click', () => {
		const title = artTitle.value.trim() || 'Judul Artikel';
		const excerpt = artExcerpt.value.trim();
		const content = state.isHtmlMode ? htmlEditor.value : richEditor.innerHTML;
		const coverSrc = coverPreviewImg.src;
		previewBody.innerHTML = `
			<p style="color:#64748b;font-size:0.9rem;margin-bottom:0.4rem;">${escapeHtml(artCategory.value || 'Artikel')} &bull; ${escapeHtml(artDate.value || todayIso())}</p>
			<h1 style="font-size:1.9rem;margin-bottom:0.5rem;">${escapeHtml(title)}</h1>
			${excerpt ? `<p style="color:#475569;font-size:1.05rem;margin-bottom:1.2rem;">${escapeHtml(excerpt)}</p>` : ''}
			<img src="${coverSrc}" alt="" style="width:100%;max-height:360px;object-fit:cover;border-radius:10px;margin-bottom:1.25rem;">
			<div>${content}</div>
		`;
		previewModal.classList.remove('hidden');
	});

	closePreviewBtn.addEventListener('click', () => previewModal.classList.add('hidden'));
	closePreviewBackdrop.addEventListener('click', () => previewModal.classList.add('hidden'));

	savePublishBtn.addEventListener('click', handleSaveAndPublish);

	// Auto-login if token exists
	(async function init() {
		const saved = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
		if (saved) {
			tokenInput.value = saved;
			try {
				await authenticate(saved);
				loginView.classList.add('hidden');
				appView.classList.remove('hidden');
				await loadArticles();
			} catch (_) {
				clearToken();
			}
		}
	})();
})();
