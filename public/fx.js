// Solo effetti visivi: neve, apertura regalo, coriandoli. Nessuna logica di gioco.
(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---- Neve ----
    const snow = document.getElementById('snow');
    const sctx = snow.getContext('2d');
    let flakes = [];

    function sizeCanvas(c) {
        c.width = innerWidth * devicePixelRatio;
        c.height = innerHeight * devicePixelRatio;
    }

    function initSnow() {
        sizeCanvas(snow);
        const count = Math.min(140, Math.floor(innerWidth / 8));
        flakes = Array.from({ length: count }, () => ({
            x: Math.random() * snow.width,
            y: Math.random() * snow.height,
            r: (Math.random() * 2.2 + 0.6) * devicePixelRatio,
            v: (Math.random() * 0.6 + 0.3) * devicePixelRatio,
            d: Math.random() * Math.PI * 2,
            o: Math.random() * 0.6 + 0.3,
        }));
    }

    function drawSnow() {
        sctx.clearRect(0, 0, snow.width, snow.height);
        for (const f of flakes) {
            f.y += f.v;
            f.d += 0.01;
            f.x += Math.sin(f.d) * 0.4 * devicePixelRatio;
            if (f.y > snow.height) { f.y = -5; f.x = Math.random() * snow.width; }
            sctx.globalAlpha = f.o;
            sctx.fillStyle = '#fff';
            sctx.beginPath();
            sctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            sctx.fill();
        }
        if (!reduced) requestAnimationFrame(drawSnow);
    }

    addEventListener('resize', initSnow);
    initSnow();
    drawSnow();

    // ---- Coriandoli ----
    const conf = document.getElementById('confetti');
    const cctx = conf.getContext('2d');
    const colors = ['#d7263d', '#1f8a5b', '#f4c95d', '#ffe7a8', '#ffffff'];

    function burst() {
        if (reduced) return;
        sizeCanvas(conf);
        const dpr = devicePixelRatio;
        const cx = conf.width / 2, cy = conf.height * 0.4;
        const bits = Array.from({ length: 180 }, () => {
            const a = Math.random() * Math.PI * 2;
            const s = (Math.random() * 9 + 4) * dpr;
            return {
                x: cx, y: cy,
                vx: Math.cos(a) * s, vy: Math.sin(a) * s - 6 * dpr,
                w: (Math.random() * 8 + 5) * dpr, h: (Math.random() * 5 + 3) * dpr,
                rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
                c: colors[(Math.random() * colors.length) | 0],
            };
        });
        let frame = 0;
        (function tick() {
            cctx.clearRect(0, 0, conf.width, conf.height);
            for (const b of bits) {
                b.vy += 0.25 * dpr;
                b.vx *= 0.985;
                b.x += b.vx; b.y += b.vy; b.rot += b.vr;
                cctx.save();
                cctx.translate(b.x, b.y);
                cctx.rotate(b.rot);
                cctx.fillStyle = b.c;
                cctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.cos(frame * 0.1 + b.rot));
                cctx.restore();
            }
            if (++frame < 220) requestAnimationFrame(tick);
            else cctx.clearRect(0, 0, conf.width, conf.height);
        })();
    }

    // ---- Regalo ----
    const card = document.querySelector('.result-card');
    document.getElementById('giftBtn').addEventListener('click', () => {
        if (card.classList.contains('opened')) return;
        card.classList.add('opened');
        burst();
        setTimeout(() => card.classList.add('revealed'), reduced ? 0 : 650);
    });
})();
