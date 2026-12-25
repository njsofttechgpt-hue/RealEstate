/* custom-transitions.js (added file - existing template JS is untouched)
   1) scroll reveal  2) scroll progress bar  3) smooth page-leave transition */
(function () {
	'use strict';
	var d = document, root = d.documentElement;
	var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	root.classList.add('tr-js');

	/* ---- 1. Scroll reveal ---- */
	var SELECTORS = [
		['.section-title', ''],
		['.about-us-images', 'tr-left'], ['.about-us-content', 'tr-right'],
		['.why-choose-us-images', 'tr-left'], ['.why-choose-us-content', 'tr-right'],
		['.property-item', ''], ['.post-item', ''], ['.agent-item', ''],
		['.location-item', ''], ['.property-type-item', 'tr-zoom'],
		['.how-it-work-item', ''], ['.counter-item', 'tr-zoom'],
		['.gallery-item', 'tr-zoom'], ['.accordion-item', ''],
		['.testimonial-slide', ''], ['.cta-box', 'tr-zoom'],
		['.property-photo-item', 'tr-zoom'], ['.property-overview', ''],
		['.property-about', ''], ['.property-amenities', ''],
		['.contact-info-item', ''], ['.contact-us-form', 'tr-right'],
		['.google-map-iframe', 'tr-zoom'], ['.page-single-sidebar > *', ''],
		['.post-entry > *', ''], ['.footer-about, .footer-links, .footer-contact', '']
	];
	var targets = [];
	SELECTORS.forEach(function (pair) {
		d.querySelectorAll(pair[0]).forEach(function (el) {
			if (el.closest('.wow') || el.classList.contains('wow')) return;   // WOW.js already handles these
			if (el.closest('.swiper') || el.closest('.preloader')) return;     // keep sliders untouched
			if (el.classList.contains('tr-reveal')) return;
			el.classList.add('tr-reveal');
			if (pair[1]) el.classList.add(pair[1]);
			targets.push(el);
		});
	});
	// stagger siblings
	targets.forEach(function (el) {
		var idx = 0, p = el.previousElementSibling;
		while (p && idx < 3) { if (p.classList.contains('tr-reveal')) idx++; p = p.previousElementSibling; }
		el.style.setProperty('--tr-delay', (idx * 0.08) + 's');
	});
	if (reduce || !('IntersectionObserver' in window)) {
		targets.forEach(function (el) { el.classList.add('tr-in'); });
	} else {
		var io = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) {
				if (e.isIntersecting) { e.target.classList.add('tr-in'); io.unobserve(e.target); }
			});
		}, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
		targets.forEach(function (el) { io.observe(el); });
		// safety net: never leave content hidden
		setTimeout(function () { targets.forEach(function (el) { el.classList.add('tr-in'); }); }, 8000);
	}

	/* ---- 2. Scroll progress bar ---- */
	if (!reduce) {
		var bar = d.createElement('div'); bar.className = 'tr-progress'; d.body.appendChild(bar);
		var ticking = false;
		var update = function () {
			var h = root.scrollHeight - window.innerHeight;
			bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(window.scrollY / h, 1) : 0) + ')';
			ticking = false;
		};
		window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
		update();
	}

	/* ---- 3. Smooth page-leave transition ---- */
	var curtain = d.createElement('div'); curtain.className = 'tr-curtain'; d.body.appendChild(curtain);
	window.addEventListener('pageshow', function () { curtain.classList.remove('tr-on'); });
	d.addEventListener('click', function (e) {
		if (reduce || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		var a = e.target.closest && e.target.closest('a[href]');
		if (!a) return;
		var href = a.getAttribute('href');
		if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(href)) return;
		if (a.target && a.target !== '_self') return;
		if (a.hasAttribute('download') || a.classList.contains('popup-video')) return;
		var url; try { url = new URL(a.href, location.href); } catch (err) { return; }
		if (url.origin !== location.origin && location.protocol !== 'file:') return;
		if (url.pathname === location.pathname && url.hash) return;
		if (!/\.html?$|\/$/i.test(url.pathname)) return;
		e.preventDefault();
		curtain.classList.add('tr-on');
		setTimeout(function () { location.href = a.href; }, 330);
	});
})();
