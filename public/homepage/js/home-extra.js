/* Homepage extras: GSAP/ScrollTrigger scroll effects, tilt, magnetic buttons, anchors */
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(pointer:fine)').matches;
  var $ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  /* preloader curtain */
  addEventListener('load', function () { setTimeout(function () { var p = document.querySelector('.preloader'); if (p) p.classList.add('done'); }, 900); });
  /* back-to-top */
  var top = document.querySelector('.home-top');
  addEventListener('scroll', function () { if (top) top.classList.toggle('show', scrollY > 600); }, { passive: true });
  /* smooth anchors */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    var id = a.getAttribute('href'), el = id === '#top' ? document.body : document.querySelector(id); if (!el) return;
    e.preventDefault();
    scrollTo({ top: id === '#top' ? 0 : el.getBoundingClientRect().top + scrollY - (document.querySelector('.main-header')?.offsetHeight || 80) - 12, behavior: 'smooth' });
    var sm = document.querySelector('.slicknav_btn.slicknav_open'); if (sm) sm.click();
  });
  /* active menu link */
  var links = $('#menu a[href^="#"]'), secs = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { var i = secs.indexOf(x.target); links.forEach(function (l, k) { l.parentNode.classList.toggle('active-link', k === i); }); } }); }, { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach(function (s) { if (s) io.observe(s); });
    var tio = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); tio.unobserve(x.target); } }); }, { threshold: .4 });
    $('.section-title').forEach(function (t) { tio.observe(t); });
  }
  if (reduce) return;
  /* GSAP scroll effects */
  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.to('.hero .hero-section', { backgroundPosition: '50% 80%', ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-content', { yPercent: 18, opacity: .2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'center top', end: 'bottom top', scrub: true } });
    $('.about-images img, .why-choose-us-images img').forEach(function (im) {
      gsap.fromTo(im, { scale: 1.18, yPercent: -6 }, { scale: 1, yPercent: 6, ease: 'none', scrollTrigger: { trigger: im, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    $('.location-image img, .property-header img').forEach(function (im) {
      gsap.from(im, { scale: 1.25, duration: 1.4, ease: 'power3.out', scrollTrigger: { trigger: im, start: 'top 88%', once: true } });
    });
    gsap.to('.pm-track', { x: '-=160', ease: 'none', scrollTrigger: { trigger: '.plot-marquee', start: 'top bottom', end: 'bottom top', scrub: .6 } });
    gsap.from('.footer-newsletter .newsletter-box', { y: 50, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.footer-newsletter', start: 'top 90%', once: true } });
  }
  /* 3D tilt + magnetic buttons (desktop only) */
  if (!fine) return;
  $('.property-item,.location-item,.hc-card,.how-it-work-item,.post-item,.property-type-item').forEach(function (c) {
    c.classList.add('tilt');
    c.addEventListener('mouseenter', function () { c.classList.add('tilting'); });
    c.addEventListener('mousemove', function (e) { var b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5; c.style.transform = 'perspective(800px) rotateY(' + x * 7 + 'deg) rotateX(' + -y * 7 + 'deg) translateY(-6px)'; });
    c.addEventListener('mouseleave', function () { c.classList.remove('tilting'); c.style.transform = ''; });
  });
  $('.btn-default,.home-fab').forEach(function (b) {
    b.classList.add('mag');
    b.addEventListener('mousemove', function (e) { var r = b.getBoundingClientRect(); b.style.transform = 'translate(' + (e.clientX - r.left - r.width / 2) * .2 + 'px,' + (e.clientY - r.top - r.height / 2) * .3 + 'px)'; });
    b.addEventListener('mouseleave', function () { b.style.transform = ''; });
  });
})();
